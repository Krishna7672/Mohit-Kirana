import { db, DEFAULT_SETTINGS } from '../db';
import { getCustomerPortalSupabaseClient, isOnline } from '../db/supabaseSync';
import { safeStorage } from './storage';
import type { Customer, Invoice, InvoiceItem, StoreSettings, UdharEntry } from '../types';

export const CUSTOMER_PORTAL_SESSION_KEY = 'mohit_kirana_customer_portal_session';
const PORTAL_LOCKOUT_KEY = 'mohit_kirana_customer_portal_lockout';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 120 * 1000; // 2 minutes
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

export function getPublicPortalBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const { protocol, hostname, origin } = window.location;
    if (
      (protocol === 'https:' || protocol === 'http:') &&
      hostname &&
      hostname !== 'localhost' &&
      hostname !== '127.0.0.1'
    ) {
      return origin;
    }
  }
  return 'https://mohitkirana.vercel.app';
}

export function isWalkInOrGenericName(name?: string | null): boolean {
  const clean = (name || '').trim().toLowerCase();
  return !clean || clean === 'walk-in customer' || clean === 'walk-in' || clean === 'cash' || clean === 'customer';
}

/**
 * Generates deterministic customer portal username:
 * e.g. "Lokesh" or "Lokesh Verma" -> "lokeshmkb"
 */
export function generateCustomerPortalUsername(name?: string | null): string {
  if (isWalkInOrGenericName(name)) return '';
  const trimmed = (name || '').trim().toLowerCase();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const firstClean = (words[0] || '').replace(/[^a-z0-9]/g, '');
  const fullClean = trimmed.replace(/[^a-z0-9]/g, '');

  const base = firstClean.length >= 2 ? firstClean : fullClean;
  if (!base) {
    // Non-ASCII customer name fallback still works deterministically via "custmkb"
    return 'custmkb';
  }
  return `${base}mkb`;
}

/**
 * Accepted username variations for login matching:
 * e.g., both "lokeshmkb" (first name + mkb) and "lokeshvermamkb" (full name + mkb)
 */
export function getAcceptedPortalUsernames(name?: string | null): string[] {
  if (isWalkInOrGenericName(name)) return [];
  const trimmed = (name || '').trim().toLowerCase();
  const words = trimmed.split(/\s+/).filter(Boolean);
  const firstClean = (words[0] || '').replace(/[^a-z0-9]/g, '');
  const fullClean = trimmed.replace(/[^a-z0-9]/g, '');

  const candidates = new Set<string>();
  const primary = generateCustomerPortalUsername(name);
  if (primary) candidates.add(primary);
  if (firstClean) candidates.add(`${firstClean}mkb`);
  if (fullClean) candidates.add(`${fullClean}mkb`);
  return Array.from(candidates);
}

/**
 * Extracts last 4 digits of customer mobile number as portal PIN.
 * Requires at least 4 numeric digits so empty/short phones cannot log in.
 */
export function getCustomerPortalPin(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 4) return '';
  return digits.slice(-4);
}

export function getCustomerPortalUrl(name?: string | null, phone?: string | null): string {
  const username = generateCustomerPortalUsername(name);
  const pin = getCustomerPortalPin(phone);
  if (!username || !pin) return '';
  return `${getPublicPortalBaseUrl()}/#/c/${username}`;
}

export function getShortCustomerPortalDisplayUrl(name?: string | null, phone?: string | null): string {
  const full = getCustomerPortalUrl(name, phone);
  if (!full) return '';
  return full.replace(/^https?:\/\//i, '');
}

export function buildCustomerUpiPayUrl(params: {
  upiId: string;
  shopName: string;
  amount: number;
  username: string;
}): string {
  const cleanAmt = Math.max(1, Math.round(params.amount * 100) / 100);
  const cleanPa = params.upiId.trim();
  const pn = encodeURIComponent((params.shopName || 'Mohit Kirana').trim());
  const tn = encodeURIComponent(`Udhar ${params.username}`);
  return `upi://pay?pa=${encodeURIComponent(cleanPa)}&pn=${pn}&am=${cleanAmt}&cu=INR&tn=${tn}`;
}

// ============================================================================
// SAFE STRIPPED TYPES FOR CUSTOMER PORTAL (LEAST PRIVILEGE)
// Never expose wholesale costs, profits, shopkeeper PINs, API keys, or notes
// ============================================================================

export interface SafePortalStoreInfo {
  shopName: string;
  tagline: string;
  phone: string;
  address: string;
  upiId: string;
  upiQrCode: string;
  receiptFooter: string;
}

export interface SafePortalCustomer {
  id?: number;
  name: string;
  maskedPhone: string;
  phoneLast4: string;
  username: string;
  registrationDate: string;
  purchaseCount: number;
  totalSpending: number;
  lastPurchaseDate?: string;
  outstandingUdhar: number;
  advanceBalance: number;
}

export interface SafePortalInvoiceItem {
  name: string;
  unit: InvoiceItem['unit'];
  quantity: number;
  sellingPrice: number;
  discount: number;
  total: number;
  subUnitLabel?: string;
  isCustomPrice?: boolean;
}

export interface SafePortalInvoice {
  id?: number;
  invoiceNumber: string;
  date: string;
  customerName: string;
  items: SafePortalInvoiceItem[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: Invoice['paymentMethod'];
  paidAmount: number;
  udharAmount: number;
  previousUdhar?: number;
  totalOutstandingUdhar?: number;
  status: Invoice['status'];
  notes?: string;
}

export interface SafePortalUdharEntry {
  id?: number;
  invoiceNumber?: string;
  type: UdharEntry['type'];
  amount: number;
  balanceAfter: number;
  paymentMethod?: 'cash' | 'upi';
  notes?: string;
  date: string;
}

export interface SafePortalPaymentRequest {
  id: number;
  requestType: 'advance' | 'udhar';
  paymentMode: 'upi' | 'cash';
  amount: number;
  utrRef: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
}

export interface CustomerPortalPayload {
  store: SafePortalStoreInfo;
  customer: SafePortalCustomer;
  invoices: SafePortalInvoice[];
  ledger: SafePortalUdharEntry[];
  paymentRequests: SafePortalPaymentRequest[];
  source: 'cloud' | 'local';
  refreshedAt: string;
}

export function maskPhoneNumber(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 4) return '****';
  const last4 = digits.slice(-4);
  const prefix = digits.slice(0, 2);
  return digits.length >= 10 ? `+91 ${prefix}****${last4}` : `******${last4}`;
}

export function sanitizeStoreForPortal(raw?: Partial<StoreSettings> | null): SafePortalStoreInfo {
  const s = raw || DEFAULT_SETTINGS;
  return {
    shopName: s.shopName || DEFAULT_SETTINGS.shopName,
    tagline: s.tagline || DEFAULT_SETTINGS.tagline,
    phone: s.phone || DEFAULT_SETTINGS.phone,
    address: s.address || DEFAULT_SETTINGS.address,
    upiId: s.upiId || DEFAULT_SETTINGS.upiId,
    upiQrCode: s.upiQrCode || DEFAULT_SETTINGS.upiQrCode || '/upi-qr.png',
    receiptFooter: s.receiptFooter || DEFAULT_SETTINGS.receiptFooter,
  };
}

export function sanitizeCustomerForPortal(cust: Customer, loginUsername?: string): SafePortalCustomer {
  const last4 = getCustomerPortalPin(cust.phone);
  return {
    id: cust.id,
    name: cust.name,
    maskedPhone: maskPhoneNumber(cust.phone),
    phoneLast4: last4,
    username: loginUsername || generateCustomerPortalUsername(cust.name),
    registrationDate: cust.registrationDate,
    purchaseCount: cust.purchaseCount || 0,
    totalSpending: cust.totalSpending || 0,
    lastPurchaseDate: cust.lastPurchaseDate,
    outstandingUdhar: cust.outstandingUdhar || 0,
    advanceBalance: cust.advanceBalance || 0,
  };
}

export function sanitizeInvoiceForPortal(inv: Invoice): SafePortalInvoice {
  return {
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    date: inv.date,
    customerName: inv.walkInCustomerName || inv.customerName || 'Customer',
    items: (inv.items || []).map((it) => ({
      name: it.name,
      unit: it.unit,
      quantity: it.quantity,
      sellingPrice: it.sellingPrice,
      discount: it.discount,
      total: it.total,
      subUnitLabel: it.subUnitLabel,
      isCustomPrice: it.isCustomPrice,
    })),
    subtotal: inv.subtotal,
    discountAmount: inv.discountAmount,
    totalAmount: inv.totalAmount,
    paymentMethod: inv.paymentMethod,
    paidAmount: inv.paidAmount,
    udharAmount: inv.udharAmount,
    previousUdhar: inv.previousUdhar,
    totalOutstandingUdhar: inv.totalOutstandingUdhar,
    status: inv.status,
    notes: inv.notes,
  };
}

export function sanitizeUdharEntryForPortal(entry: UdharEntry): SafePortalUdharEntry {
  return {
    id: entry.id,
    invoiceNumber: entry.invoiceNumber,
    type: entry.type,
    amount: entry.amount,
    balanceAfter: entry.balanceAfter,
    paymentMethod: entry.paymentMethod,
    notes: entry.notes,
    date: entry.date,
  };
}

// ============================================================================
// BRUTE-FORCE RATE LIMITER
// ============================================================================

interface LockoutRecord {
  attempts: number;
  lockedUntil: number;
}

function readLockoutState(): LockoutRecord {
  try {
    const raw = safeStorage.getItem(PORTAL_LOCKOUT_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw);
    return {
      attempts: Number(parsed?.attempts || 0),
      lockedUntil: Number(parsed?.lockedUntil || 0),
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

export function getPortalLockoutRemainingSeconds(): number {
  const { lockedUntil } = readLockoutState();
  if (lockedUntil > Date.now()) {
    return Math.ceil((lockedUntil - Date.now()) / 1000);
  }
  return 0;
}

export function recordFailedPortalAttempt(): { attempts: number; lockedSeconds: number } {
  const state = readLockoutState();
  const baseAttempts = state.lockedUntil > 0 && state.lockedUntil <= Date.now() ? 0 : state.attempts;
  const nextAttempts = baseAttempts + 1;
  let nextLockedUntil = 0;

  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    nextLockedUntil = Date.now() + LOCKOUT_DURATION_MS;
  }

  try {
    safeStorage.setItem(
      PORTAL_LOCKOUT_KEY,
      JSON.stringify({ attempts: nextAttempts, lockedUntil: nextLockedUntil })
    );
  } catch {
    // ignore storage failures
  }

  return {
    attempts: nextAttempts,
    lockedSeconds: nextLockedUntil > Date.now() ? Math.ceil((nextLockedUntil - Date.now()) / 1000) : 0,
  };
}

export function resetPortalLockout(): void {
  try {
    safeStorage.removeItem(PORTAL_LOCKOUT_KEY);
  } catch {
    // ignore
  }
}

// ============================================================================
// SESSION PERSISTENCE (ISOLATED IN sessionStorage)
// ============================================================================

export interface StoredCustomerSession {
  username: string;
  pin: string;
  customerId?: number;
  issuedAt: number;
}

export function saveCustomerPortalSession(session: Omit<StoredCustomerSession, 'issuedAt'>): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(
        CUSTOMER_PORTAL_SESSION_KEY,
        JSON.stringify({ ...session, issuedAt: Date.now() })
      );
    }
  } catch {
    // ignore
  }
}

export function loadCustomerPortalSession(): StoredCustomerSession | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(CUSTOMER_PORTAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCustomerSession;
    if (!parsed?.username || !parsed?.pin || !parsed?.issuedAt) return null;
    if (Date.now() - parsed.issuedAt > SESSION_TTL_MS) {
      window.sessionStorage.removeItem(CUSTOMER_PORTAL_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearCustomerPortalSession(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(CUSTOMER_PORTAL_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

// ============================================================================
// CUSTOMER AUTHENTICATION & DATA FETCHER
// ============================================================================

function findMatchingCustomer(
  customers: Customer[],
  normalizedUsername: string,
  normalizedPin: string
): Customer | undefined {
  const matches = customers.filter((c) => {
    const pin = getCustomerPortalPin(c.phone);
    if (!pin || pin !== normalizedPin) return false;
    const aliases = getAcceptedPortalUsernames(c.name);
    return aliases.includes(normalizedUsername);
  });

  if (matches.length === 0) return undefined;
  // Prefer customer with highest activity / id if duplicate name + last4 ever occurs
  return matches.sort((a, b) => (b.purchaseCount || 0) - (a.purchaseCount || 0) || (b.id || 0) - (a.id || 0))[0];
}

function phoneDigitsLast10(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function invoiceBelongsToCustomer(inv: Invoice, customer: Customer): boolean {
  if (customer.id && inv.customerId && Number(inv.customerId) === Number(customer.id)) {
    return true;
  }
  const custPhone10 = phoneDigitsLast10(customer.phone);
  const invPhone10 = phoneDigitsLast10(inv.customerPhone);
  if (custPhone10 && invPhone10 && custPhone10 === invPhone10) {
    return true;
  }
  return false;
}

export async function authenticateAndLoadCustomerPortal(
  rawUsername: string,
  rawPin: string,
  options?: { skipLockoutIncrement?: boolean }
): Promise<{ success: true; data: CustomerPortalPayload } | { success: false; error: string }> {
  const remainingLock = getPortalLockoutRemainingSeconds();
  if (remainingLock > 0) {
    return {
      success: false,
      error: `Too many wrong attempts. Please wait ${remainingLock} seconds before trying again.`,
    };
  }

  const username = rawUsername.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const pin = rawPin.trim().replace(/\D/g, '');

  if (!username || !username.endsWith('mkb') || username.length < 4) {
    return {
      success: false,
      error: 'Enter a valid Customer Username ending with "mkb" (e.g. lokeshmkb).',
    };
  }

  if (!/^\d{4}$/.test(pin)) {
    return {
      success: false,
      error: 'Password must be the last 4 digits of your registered mobile number.',
    };
  }

  // 1. Try Supabase Cloud first via isolated anon client (supports customer's own mobile device!)
  if (isOnline()) {
    const client = getCustomerPortalSupabaseClient();
    if (client) {
      try {
        // Primary Zero-Table-Exposure RPC path
        const { data: rpcData, error: rpcErr } = await client.rpc('customer_portal_login', {
          p_username: username,
          p_pin: pin,
        });

        if (!rpcErr && rpcData) {
          if (rpcData.locked && rpcData.locked_seconds) {
            return {
              success: false,
              error: `Too many wrong attempts. Please wait ${Number(rpcData.locked_seconds)} seconds before trying again.`,
            };
          }
          if (rpcData.found && rpcData.customer) {
            resetPortalLockout();
            const cust = rpcData.customer as Customer;
            const store = sanitizeStoreForPortal(rpcData.store as StoreSettings | undefined);
            const rawInvoices = (rpcData.invoices || []) as Invoice[];
            const rawLedger = (rpcData.ledger || []) as UdharEntry[];
            const rawRequests = ((rpcData.paymentRequests || []) as any[]).map((r): SafePortalPaymentRequest => {
              const utr = String(r.utrRef || '');
              const mode: 'upi' | 'cash' =
                r.paymentMode === 'cash' || utr.toUpperCase().startsWith('CASH') ? 'cash' : 'upi';
              return {
                id: Number(r.id),
                requestType: r.requestType === 'udhar' ? 'udhar' : 'advance',
                paymentMode: mode,
                amount: Number(r.amount || 0),
                utrRef: utr,
                notes: r.notes ? String(r.notes) : undefined,
                status: r.status === 'approved' ? 'approved' : r.status === 'rejected' ? 'rejected' : 'pending',
                createdAt: String(r.createdAt || ''),
                reviewedAt: r.reviewedAt ? String(r.reviewedAt) : undefined,
              };
            });

            const sortedInvoices = [...rawInvoices]
              .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
              .map(sanitizeInvoiceForPortal);
            const sortedLedger = [...rawLedger]
              .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
              .map(sanitizeUdharEntryForPortal);

            return {
              success: true,
              data: {
                store,
                customer: sanitizeCustomerForPortal(cust, username),
                invoices: sortedInvoices,
                ledger: sortedLedger,
                paymentRequests: rawRequests,
                source: 'cloud',
                refreshedAt: new Date().toISOString(),
              },
            };
          }
        }

        // Only if the RPC function is not deployed yet (404 / PGRST202 / 42883),
        // use a strictly bounded prefix query instead of ever downloading all customers.
        const isMissingRpc = Boolean(
          rpcErr &&
            (rpcErr.code === 'PGRST202' ||
              rpcErr.code === '42883' ||
              (rpcErr.message || '').toLowerCase().includes('customer_portal_login'))
        );

        if (isMissingRpc) {
          const nameStem = username.replace(/mkb$/, '').slice(0, 20);
          const [{ data: cloudCustRows, error: custErr }, { data: cloudSetRows }] = await Promise.all([
            nameStem && nameStem !== 'cust'
              ? client.from('customers').select('id, name, phone, updated_at, data').ilike('name', `${nameStem}%`).limit(15)
              : Promise.resolve({ data: [] as Array<{ id: number; name: string; phone: string; data: Customer }>, error: null }),
            client.from('store_settings').select('id, data').eq('id', 'main').limit(1),
          ]);

          if (!custErr && cloudCustRows && cloudCustRows.length > 0) {
            const candidateCustomers: Customer[] = cloudCustRows.map((row) => ({
              ...((row.data || {}) as Customer),
              id: Number(row.id),
              name: String(row.name || row.data?.name || ''),
              phone: String(row.phone || row.data?.phone || ''),
            }));

            const matched = findMatchingCustomer(candidateCustomers, username, pin);
            if (matched) {
              resetPortalLockout();

              const cleanPhone = (matched.phone || '').trim();
              const custIdNum = Number(matched.id || 0);

              const [invByPhoneRes, invByIdRes, ledgerRes] = await Promise.all([
                cleanPhone
                  ? client.from('invoices').select('id, customer_phone, date, data').eq('customer_phone', cleanPhone).limit(500)
                  : Promise.resolve({ data: [] as Array<{ data: Invoice }>, error: null }),
                custIdNum
                  ? client.from('invoices').select('id, customer_phone, date, data').filter('data->>customerId', 'eq', String(custIdNum)).limit(500)
                  : Promise.resolve({ data: [] as Array<{ data: Invoice }>, error: null }),
                custIdNum
                  ? client.from('udhar_ledger').select('id, customer_id, date, data').eq('customer_id', custIdNum).limit(500)
                  : Promise.resolve({ data: [] as Array<{ data: UdharEntry }>, error: null }),
              ]);

              const invMap = new Map<string, Invoice>();
              const addInvRows = (rows?: Array<{ data: Invoice }> | null) => {
                if (!rows) return;
                for (const row of rows) {
                  const inv = row?.data;
                  if (!inv || !inv.invoiceNumber) continue;
                  if (invoiceBelongsToCustomer(inv, matched)) {
                    invMap.set(inv.invoiceNumber, inv);
                  }
                }
              };
              addInvRows(invByPhoneRes.data as Array<{ data: Invoice }> | null);
              addInvRows(invByIdRes.data as Array<{ data: Invoice }> | null);

              const customerInvoices = Array.from(invMap.values())
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .map(sanitizeInvoiceForPortal);

              const customerLedger = ((ledgerRes.data || []) as Array<{ data: UdharEntry }>)
                .map((r) => r.data)
                .filter(Boolean)
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .map(sanitizeUdharEntryForPortal);

              const rawStore = (cloudSetRows && cloudSetRows[0]?.data) as Partial<StoreSettings> | undefined;

              return {
                success: true,
                data: {
                  store: sanitizeStoreForPortal(rawStore),
                  customer: sanitizeCustomerForPortal(matched, username),
                  invoices: customerInvoices,
                  ledger: customerLedger,
                  paymentRequests: [],
                  source: 'cloud',
                  refreshedAt: new Date().toISOString(),
                },
              };
            }
          }
        }
      } catch (err) {
        console.warn('Cloud customer portal check warning:', err);
      }
    }
  }

  // 2. Fallback to Local IndexedDB ONLY if customer exists locally (shop tablet preview / offline)
  try {
    const localCustomers = await db.customers.toArray();
    const matchedLocal = findMatchingCustomer(localCustomers, username, pin);
    if (matchedLocal) {
      resetPortalLockout();

      const [allLocalInvoices, localLedger, localSettings] = await Promise.all([
        db.invoices.toArray(),
        matchedLocal.id
          ? db.udharLedger.where('customerId').equals(matchedLocal.id).toArray()
          : Promise.resolve([] as UdharEntry[]),
        db.storeSettings.toArray(),
      ]);

      const customerInvoices = allLocalInvoices
        .filter((inv) => invoiceBelongsToCustomer(inv, matchedLocal))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .map(sanitizeInvoiceForPortal);

      const sortedLedger = [...localLedger]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .map(sanitizeUdharEntryForPortal);

      return {
        success: true,
        data: {
          store: sanitizeStoreForPortal(localSettings[0]),
          customer: sanitizeCustomerForPortal(matchedLocal, username),
          invoices: customerInvoices,
          ledger: sortedLedger,
          paymentRequests: [],
          source: 'local',
          refreshedAt: new Date().toISOString(),
        },
      };
    }
  } catch (err) {
    console.warn('Local customer portal lookup warning:', err);
  }

  // Small slowdown on invalid credential
  await new Promise((res) => setTimeout(res, 350));

  if (!options?.skipLockoutIncrement) {
    const lockRes = recordFailedPortalAttempt();
    if (lockRes.lockedSeconds > 0) {
      return {
        success: false,
        error: `Too many failed attempts. Portal locked for ${lockRes.lockedSeconds} seconds.`,
      };
    }
    const left = MAX_FAILED_ATTEMPTS - lockRes.attempts;
    return {
      success: false,
      error: `Invalid username or last 4 mobile digits (${left} attempt${left === 1 ? '' : 's'} remaining).`,
    };
  }

  return {
    success: false,
    error: 'Session expired or customer record changed. Please sign in again.',
  };
}

/**
 * Submits a Customer Advance / Udhaar Payment request (UPI or Cash) for Shop Owner verification.
 * NEVER updates customer account balances directly — balance updates ONLY after Shop Owner approval.
 */
export async function submitCustomerPortalPaymentRequest(params: {
  requestType: 'advance' | 'udhar';
  paymentMode?: 'upi' | 'cash';
  amount: number;
  utrRef?: string;
  notes?: string;
}): Promise<{ success: boolean; needsSqlSetup?: boolean; message: string }> {
  const sess = loadCustomerPortalSession();
  if (!sess) {
    return { success: false, message: 'Session expired. Please sign in again.' };
  }

  const paymentMode: 'upi' | 'cash' = params.paymentMode === 'cash' ? 'cash' : 'upi';
  const cleanAmt = Math.round((Number(params.amount) || 0) * 100) / 100;
  let cleanUtr = (params.utrRef || '').trim().replace(/[^a-zA-Z0-9\-_]/g, '');

  if (cleanAmt <= 0 || cleanAmt > 100000) {
    return { success: false, message: 'Enter a valid amount between ₹1 and ₹1,00,000.' };
  }

  if (paymentMode === 'cash') {
    if (cleanUtr.length < 4) {
      cleanUtr = `CASH-${Math.floor(100000 + Math.random() * 900000)}`;
    } else if (!cleanUtr.toUpperCase().startsWith('CASH')) {
      cleanUtr = `CASH-${cleanUtr.slice(0, 24)}`;
    }
  } else if (cleanUtr.length < 6) {
    return {
      success: false,
      message: 'Please enter the 12-digit UPI Ref / UTR number (minimum 6 characters).',
    };
  }

  if (!isOnline()) {
    return {
      success: false,
      message: 'Device is offline. Send payment confirmation on WhatsApp to Mohit Kirana.',
    };
  }

  const client = getCustomerPortalSupabaseClient();
  if (!client) {
    return { success: false, message: 'Cloud connection unavailable.' };
  }

  try {
    let { data, error } = await client.rpc('submit_customer_payment_request', {
      p_username: sess.username,
      p_pin: sess.pin,
      p_request_type: params.requestType,
      p_amount: cleanAmt,
      p_utr: cleanUtr,
      p_notes: (params.notes || '').trim(),
      p_payment_mode: paymentMode,
    });

    // Backward-compatible fallback if cloud still runs the 6-arg RPC signature
    if (error && (error.code === 'PGRST202' || (error.message || '').toLowerCase().includes('p_payment_mode'))) {
      const legacy = await client.rpc('submit_customer_payment_request', {
        p_username: sess.username,
        p_pin: sess.pin,
        p_request_type: params.requestType,
        p_amount: cleanAmt,
        p_utr: cleanUtr,
        p_notes: paymentMode === 'cash'
          ? `[CASH] ${(params.notes || '').trim()}`.trim()
          : (params.notes || '').trim(),
      });
      data = legacy.data;
      error = legacy.error;
    }

    if (error) {
      const msgLower = (error.message || '').toLowerCase();
      if (error.code === 'PGRST202' || error.code === '42883' || msgLower.includes('submit_customer_payment_request')) {
        return {
          success: false,
          needsSqlSetup: true,
          message: 'Please notify Mohit Kirana on WhatsApp so the shopkeeper can approve and add this payment.',
        };
      }
      return { success: false, message: error.message || 'Could not submit payment request.' };
    }

    if (data && data.submitted) {
      return {
        success: true,
        message:
          paymentMode === 'cash'
            ? 'Cash payment request submitted! It will be added to your account only after Mohit Kirana verifies & approves the cash.'
            : 'Payment submitted! It will reflect in your account only after Mohit Kirana approves it.',
      };
    }

    return {
      success: false,
      message: (data && data.error) || 'Failed to submit payment request.',
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Submission failed.',
    };
  }
}
