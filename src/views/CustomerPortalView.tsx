import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import { AppLogo } from '../components/AppLogo';
import {
  authenticateAndLoadCustomerPortal,
  buildCustomerUpiPayUrl,
  clearCustomerPortalSession,
  getPortalLockoutRemainingSeconds,
  loadCustomerPortalSession,
  saveCustomerPortalSession,
  type CustomerPortalPayload,
  type SafePortalInvoice,
} from '../utils/customerPortal';
import { formatDate, formatDateTime, formatINR, formatQuantityWithSubUnit } from '../utils/formatters';
import { getWhatsAppClickUrl } from '../utils/notifications';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Home,
  Lock,
  LogOut,
  MessageCircle,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';

interface Props {
  initialUsername?: string;
  onExitPortal?: () => void;
}

type PortalTab = 'home' | 'bills' | 'udhar';

export const CustomerPortalView: React.FC<Props> = ({ initialUsername = '', onExitPortal }) => {
  const [usernameOverride, setUsernameOverride] = useState<string | null>(null);
  const username =
    usernameOverride !== null
      ? usernameOverride
      : initialUsername.toLowerCase().replace(/[^a-z0-9]/g, '');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(() => {
    const existing = loadCustomerPortalSession();
    if (!existing) return false;
    if (initialUsername && existing.username !== initialUsername.toLowerCase().replace(/[^a-z0-9]/g, '')) {
      return false;
    }
    return true;
  });
  const [loginError, setLoginError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(() => getPortalLockoutRemainingSeconds());

  // Authenticated Customer Portal Data
  const [portalData, setPortalData] = useState<CustomerPortalPayload | null>(null);
  const [activeTab, setActiveTab] = useState<PortalTab>('home');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Bills filtering & receipt modal
  const [billSearch, setBillSearch] = useState('');
  const [billFilter, setBillFilter] = useState<'all' | 'udhar' | 'paid' | 'refunded'>('all');
  const [selectedInvoice, setSelectedInvoice] = useState<SafePortalInvoice | null>(null);

  // UPI / QR Udhaar Payment modal
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [utrRef, setUtrRef] = useState('');

  // Countdown ticker for brute-force lockout
  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = setInterval(() => {
      const rem = getPortalLockoutRemainingSeconds();
      setLockSeconds(rem);
      if (rem <= 0) setLoginError(null);
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  // Restore isolated sessionStorage session if valid and username matches (or no explicit other user in URL)
  useEffect(() => {
    const existing = loadCustomerPortalSession();
    if (!existing) return;
    if (initialUsername && existing.username !== initialUsername.toLowerCase().replace(/[^a-z0-9]/g, '')) {
      return;
    }

    let cancelled = false;
    authenticateAndLoadCustomerPortal(existing.username, existing.pin, { skipLockoutIncrement: true })
      .then((res) => {
        if (cancelled) return;
        if (res.success) {
          setPortalData(res.data);
        } else {
          clearCustomerPortalSession();
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoggingIn(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialUsername]);

  // Generate genuine scannable UPI QR Code whenever payment modal amount / UPI ID changes
  const activeUpiUrl = useMemo(() => {
    if (!portalData) return '';
    const numericAmt = Math.max(1, Number(payAmount) || portalData.customer.outstandingUdhar || 100);
    return buildCustomerUpiPayUrl({
      upiId: portalData.store.upiId || 'mohitkirana7600@ybl',
      shopName: portalData.store.shopName,
      amount: numericAmt,
      username: portalData.customer.username,
    });
  }, [portalData, payAmount]);

  useEffect(() => {
    if (!isPayModalOpen || !activeUpiUrl) return;
    let cancelled = false;
    QRCode.toDataURL(activeUpiUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#003820', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setUpiQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [isPayModalOpen, activeUpiUrl]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentLock = getPortalLockoutRemainingSeconds();
    if (currentLock > 0) {
      setLockSeconds(currentLock);
      setLoginError(`Too many wrong attempts. Please wait ${currentLock}s.`);
      return;
    }

    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      const cleanPin = pin.trim().replace(/\D/g, '');
      const res = await authenticateAndLoadCustomerPortal(cleanUser, cleanPin);

      if (res.success) {
        saveCustomerPortalSession({
          username: cleanUser,
          pin: cleanPin,
          customerId: res.data.customer.id,
        });
        setPortalData(res.data);
        setPin('');
        setActiveTab('home');
      } else {
        setLockSeconds(getPortalLockoutRemainingSeconds());
        setLoginError(res.error);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleRefreshLive = async () => {
    const sess = loadCustomerPortalSession();
    if (!sess) return;
    setIsRefreshing(true);
    try {
      const res = await authenticateAndLoadCustomerPortal(sess.username, sess.pin, {
        skipLockoutIncrement: true,
      });
      if (res.success) {
        setPortalData(res.data);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLogout = () => {
    clearCustomerPortalSession();
    setPortalData(null);
    setSelectedInvoice(null);
    setIsPayModalOpen(false);
    setPin('');
  };

  const handleOpenPayModal = (suggestedAmount?: number) => {
    if (!portalData) return;
    const defaultAmt =
      suggestedAmount && suggestedAmount > 0
        ? suggestedAmount
        : portalData.customer.outstandingUdhar > 0
          ? portalData.customer.outstandingUdhar
          : 500;
    setPayAmount(String(defaultAmt));
    setUtrRef('');
    setIsPayModalOpen(true);
  };

  const handleCopyUpiId = () => {
    const upi = portalData?.store.upiId || '';
    if (!upi) return;
    navigator.clipboard?.writeText(upi).catch(() => {});
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2200);
  };

  const handleSendWhatsAppUtr = () => {
    if (!portalData) return;
    const amt = Math.max(1, Number(payAmount) || 0);
    const cleanUtr = utrRef.trim();
    const msg =
      `Namaste ${portalData.store.shopName}!\n` +
      `Maine apna Udhaar payment UPI se bheja hai:\n\n` +
      `Customer: ${portalData.customer.name} (${portalData.customer.username})\n` +
      `Paid Amount: ${formatINR(amt)}\n` +
      (cleanUtr ? `UPI Ref / UTR: ${cleanUtr}\n` : '') +
      `Date: ${formatDateTime(new Date().toISOString())}\n\n` +
      `Kripya verify karke mere Khata mein jama kar dein. Dhanyawad!`;

    const shopPhone = portalData.store.phone || '';
    const url = getWhatsAppClickUrl(shopPhone, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const filteredInvoices = useMemo(() => {
    if (!portalData) return [];
    const q = billSearch.trim().toLowerCase();
    return portalData.invoices.filter((inv) => {
      if (billFilter === 'udhar' && inv.udharAmount <= 0) return false;
      if (billFilter === 'paid' && (inv.status !== 'completed' || inv.udharAmount > 0)) return false;
      if (billFilter === 'refunded' && inv.status !== 'refunded' && inv.status !== 'cancelled') return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.items.some((it) => it.name.toLowerCase().includes(q))
      );
    });
  }, [portalData, billSearch, billFilter]);

  // ============================================================================
  // VIEW 1: CUSTOMER LOGIN SCREEN (ZERO CUSTOMER DATA LEAK BEFORE AUTH)
  // ============================================================================
  if (!portalData) {
    return (
      <div className="min-h-screen bg-[#faf8ff] text-[#131b2e] flex flex-col justify-between p-4 relative overflow-hidden">
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
          <div className="absolute -top-28 -right-24 w-72 h-72 rounded-full bg-emerald-200/40 blur-3xl" />
          <div className="absolute bottom-0 -left-24 w-72 h-72 rounded-full bg-amber-100/50 blur-3xl" />
        </div>

        <main className="w-full max-w-md mx-auto my-auto relative z-10 py-6">
          {/* Header Branding */}
          <div className="bg-gradient-to-br from-[#003820] via-[#064e3b] to-[#0f5132] text-white rounded-3xl p-6 shadow-xl mb-5 text-center border border-emerald-800/40">
            <div className="inline-flex items-center justify-center p-2 bg-white/10 rounded-2xl border border-white/20 mb-3">
              <AppLogo className="w-12 h-12" />
            </div>
            <h1 className="text-2xl font-black tracking-tight">Mohit Kirana</h1>
            <p className="text-xs text-emerald-200 font-semibold mt-1">
              ग्राहक पोर्टल • Customer Bills &amp; Udhaar Panel
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[11px] font-bold text-emerald-100">
              <Smartphone className="w-3.5 h-3.5" />
              <span>No App Download Needed • Direct Web Access</span>
            </div>
          </div>

          {/* Login Form Card */}
          <div className="bg-white rounded-3xl shadow-lg border border-slate-200/80 p-6">
            <div className="mb-5">
              <h2 className="text-lg font-extrabold text-[#003820]">Customer Sign In</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Apne sabhi bills, khareedari aur udhaar dekhne ke liye login karein.
              </p>
            </div>

            {loginError && (
              <div className="mb-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Customer Username (ग्राहक आईडी)
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsernameOverride(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                    placeholder="e.g. lokeshmkb"
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-[#10b981]/20 outline-none text-sm font-bold lowercase"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Format: Your first name + <strong>mkb</strong> (example: <code>lokeshmkb</code>)
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Password / PIN (Mobile Number ke Aakhri 4 Ank)
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showPin ? 'text' : 'password'}
                    required
                    inputMode="numeric"
                    maxLength={4}
                    pattern="\d{4}"
                    autoComplete="current-password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="•••• (Last 4 digits of mobile)"
                    className="w-full px-3.5 py-3 pr-10 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-[#10b981]/20 outline-none text-sm font-bold tracking-[0.25em]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((s) => !s)}
                    className="absolute right-3 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                    aria-label="Toggle PIN visibility"
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoggingIn || lockSeconds > 0}
                className="w-full py-3.5 px-4 rounded-full bg-gradient-to-r from-[#003820] to-[#059669] hover:from-[#002816] hover:to-[#047857] text-white font-extrabold text-sm shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {lockSeconds > 0
                    ? `Locked (${lockSeconds}s)`
                    : isLoggingIn
                      ? 'Checking Khata...'
                      : 'View My Bills & Udhaar'}
                </span>
              </button>
            </form>
          </div>

          <div className="mt-5 text-center space-y-2">
            <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-700" />
              <span>Private Customer Khata Access • Read-only Secured</span>
            </p>
            {onExitPortal && (
              <button
                type="button"
                onClick={onExitPortal}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-[#003820] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Shopkeeper Login</span>
              </button>
            )}
          </div>
        </main>
      </div>
    );
  }

  const { store, customer, invoices, ledger } = portalData;
  const hasUdhar = customer.outstandingUdhar > 0;

  // ============================================================================
  // VIEW 2: AUTHENTICATED CUSTOMER SELF-SERVICE PANEL
  // ============================================================================
  return (
    <div className="min-h-screen bg-[#f3f6f4] text-[#131b2e] pb-24">
      {/* Sticky Top Header */}
      <header className="no-print sticky top-0 z-30 bg-gradient-to-r from-[#003820] to-[#0f5132] text-white shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1 bg-white/10 rounded-xl border border-white/15 shrink-0">
              <AppLogo className="w-8 h-8" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black truncate">{store.shopName}</h1>
              <p className="text-[11px] text-emerald-200 truncate">
                Namaste, <strong className="text-white">{customer.name}</strong> (@{customer.username})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefreshLive}
              disabled={isRefreshing}
              title="Refresh latest bills & udhaar"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-100 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-4">
        {/* HOME TAB */}
        {activeTab === 'home' && (
          <>
            {/* Pending Udhaar Hero Card */}
            <div
              className={`rounded-3xl p-5 shadow-md border ${
                hasUdhar
                  ? 'bg-gradient-to-br from-amber-50 via-orange-50 to-amber-100/80 border-amber-300'
                  : 'bg-gradient-to-br from-emerald-50 to-green-100/70 border-emerald-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span
                    className={`text-[11px] font-black uppercase tracking-wider ${
                      hasUdhar ? 'text-amber-900' : 'text-emerald-800'
                    }`}
                  >
                    {hasUdhar ? 'Kul Bakaya Udhaar (Pending Due)' : 'Udhaar Status'}
                  </span>
                  <div
                    className={`text-3xl font-black mt-1 ${
                      hasUdhar ? 'text-amber-950' : 'text-emerald-900'
                    }`}
                  >
                    {formatINR(customer.outstandingUdhar)}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {customer.maskedPhone} • Synced: {formatDateTime(portalData.refreshedAt)}
                  </p>
                </div>

                <div
                  className={`p-3 rounded-2xl ${
                    hasUdhar ? 'bg-amber-200/60 text-amber-900' : 'bg-emerald-200/60 text-emerald-800'
                  }`}
                >
                  {hasUdhar ? <Wallet className="w-6 h-6" /> : <CheckCircle2 className="w-6 h-6" />}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenPayModal(hasUdhar ? customer.outstandingUdhar : 500)}
                  className={`flex-1 min-w-[200px] py-3 px-4 rounded-2xl font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 transition-transform active:scale-98 cursor-pointer ${
                    hasUdhar
                      ? 'bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white'
                      : 'bg-[#003820] hover:bg-[#064e3b] text-white'
                  }`}
                >
                  <QrCode className="w-4 h-4" />
                  <span>{hasUdhar ? 'Pay Udhaar Now (UPI / QR)' : 'Pay Advance via UPI / QR'}</span>
                </button>
              </div>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-xs text-center">
                <p className="text-[11px] font-bold text-slate-500">Total Spent</p>
                <p className="text-base sm:text-lg font-black text-[#003820] mt-0.5">
                  {formatINR(customer.totalSpending)}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-xs text-center">
                <p className="text-[11px] font-bold text-slate-500">Total Bills</p>
                <p className="text-base sm:text-lg font-black text-[#003820] mt-0.5">
                  {invoices.length || customer.purchaseCount}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-xs text-center">
                <p className="text-[11px] font-bold text-slate-500">Portal ID</p>
                <p className="text-xs sm:text-sm font-black text-emerald-700 mt-1 truncate font-mono">
                  {customer.username}
                </p>
              </div>
            </div>

            {/* Recent Bills */}
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-extrabold text-[#003820]">Recent Bills (नवीनतम बिल)</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('bills')}
                  className="text-xs font-extrabold text-emerald-700 hover:underline cursor-pointer"
                >
                  View All ({invoices.length}) →
                </button>
              </div>

              {invoices.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No bills recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {invoices.slice(0, 4).map((inv) => (
                    <BillCard key={inv.invoiceNumber} inv={inv} onSelect={setSelectedInvoice} />
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ALL BILLS & PURCHASE HISTORY TAB */}
        {activeTab === 'bills' && (
          <div className="space-y-3">
            <div className="bg-white rounded-3xl p-4 border border-slate-200/90 shadow-xs space-y-3">
              <div>
                <h2 className="text-base font-black text-[#003820]">All Bills &amp; Purchase History</h2>
                <p className="text-xs text-slate-500">
                  Newest bills appear first. Tap any bill to view items, weights &amp; receipt.
                </p>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={billSearch}
                  onChange={(e) => setBillSearch(e.target.value)}
                  placeholder="Search bill number or item (e.g. Atta, Dal)..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs font-semibold"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['all', 'udhar', 'paid', 'refunded'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setBillFilter(f)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize transition-colors cursor-pointer ${
                      billFilter === f
                        ? 'bg-[#003820] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f === 'all' ? `All (${invoices.length})` : f}
                  </button>
                ))}
              </div>
            </div>

            {filteredInvoices.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 text-center border border-slate-200 text-xs text-slate-500">
                No matching bills found.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredInvoices.map((inv) => (
                  <BillCard key={inv.invoiceNumber} inv={inv} onSelect={setSelectedInvoice} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* UDHAAR PASSBOOK TAB */}
        {activeTab === 'udhar' && (
          <div className="space-y-3">
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 rounded-3xl p-4 flex items-center justify-between gap-3 shadow-xs">
              <div>
                <p className="text-[11px] font-black uppercase text-amber-900">Pending Udhaar Balance</p>
                <p className="text-2xl font-black text-amber-950">{formatINR(customer.outstandingUdhar)}</p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenPayModal(customer.outstandingUdhar || 500)}
                className="px-4 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                <span>Pay QR / UPI</span>
              </button>
            </div>

            <div className="bg-white rounded-3xl p-4 border border-slate-200/90 shadow-xs">
              <h2 className="text-sm font-black text-[#003820] mb-3">Udhaar Khata Passbook</h2>

              {ledger.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No Udhaar ledger entries found.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {ledger.map((entry, idx) => {
                    const isCredit = entry.type === 'credit_sale' || (entry.type === 'adjustment' && entry.amount > 0);
                    return (
                      <div
                        key={entry.id || idx}
                        className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 truncate">
                            {entry.type === 'repayment'
                              ? `Payment Received (${(entry.paymentMethod || 'CASH').toUpperCase()})`
                              : entry.invoiceNumber
                                ? `Credit Bill #${entry.invoiceNumber}`
                                : 'Udhaar Entry'}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{formatDateTime(entry.date)}</p>
                          {entry.notes && (
                            <p className="text-[11px] text-slate-600 italic mt-0.5">{entry.notes}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`text-sm font-black ${
                              isCredit ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {isCredit ? `+${formatINR(Math.abs(entry.amount))}` : `-${formatINR(Math.abs(entry.amount))}`}
                          </p>
                          <p className="text-[10px] font-bold text-slate-500">
                            Bal: {formatINR(entry.balanceAfter)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Mobile Navigation */}
      <nav className="no-print fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg">
        <div className="max-w-3xl mx-auto grid grid-cols-4 px-2 py-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              activeTab === 'home' ? 'text-[#003820] bg-emerald-50' : 'text-slate-500'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('bills')}
            className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              activeTab === 'bills' ? 'text-[#003820] bg-emerald-50' : 'text-slate-500'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>All Bills</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('udhar')}
            className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[11px] font-bold cursor-pointer ${
              activeTab === 'udhar' ? 'text-[#003820] bg-emerald-50' : 'text-slate-500'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Udhaar</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenPayModal(customer.outstandingUdhar || 500)}
            className="py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[11px] font-extrabold text-amber-700 hover:bg-amber-50 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            <span>Pay QR</span>
          </button>
        </div>
      </nav>

      {/* ITEMIZED BILL MODAL (SAFE CUSTOMER RECEIPT VIEW) */}
      {selectedInvoice && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedInvoice(null);
          }}
        >
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col">
            <div className="no-print px-5 py-4 border-b border-slate-100 bg-emerald-50/70 flex items-center justify-between">
              <div>
                <h3 className="font-black text-sm sm:text-base text-[#003820] font-mono">
                  Bill #{selectedInvoice.invoiceNumber}
                </h3>
                <p className="text-xs text-slate-500">{formatDateTime(selectedInvoice.date)}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div id="print-section" className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <h4 className="font-black text-base text-[#003820] uppercase">{store.shopName}</h4>
                <p className="text-slate-500">{store.address}</p>
                <p className="text-slate-500">Mob: {store.phone}</p>
                <p className="font-mono font-bold text-slate-800 mt-1">
                  {selectedInvoice.invoiceNumber} • {formatDate(selectedInvoice.date)}
                </p>
              </div>

              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1.5">Item</th>
                    <th className="py-1.5 text-center">Qty</th>
                    <th className="py-1.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedInvoice.items.map((item, idx) => {
                    const cleanName = item.name.replace(/\s*\([^)]*(g|gm|kg|ml|litre|L)\)\s*$/i, '');
                    return (
                      <tr key={idx} className="border-b border-slate-100">
                        <td className="py-2 pr-2 font-bold text-slate-800">{cleanName}</td>
                        <td className="py-2 text-center whitespace-nowrap text-slate-600">
                          {formatQuantityWithSubUnit(item.quantity, item.unit, item.subUnitLabel)}
                        </td>
                        <td className="py-2 text-right font-extrabold text-slate-900">
                          {formatINR(item.total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="bg-slate-50 rounded-2xl p-3.5 space-y-1.5 border border-slate-200">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatINR(selectedInvoice.subtotal)}</span>
                </div>
                {selectedInvoice.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Discount Saved</span>
                    <span>-{formatINR(selectedInvoice.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black text-[#003820] border-t border-slate-300 pt-1.5">
                  <span>Grand Total</span>
                  <span>{formatINR(selectedInvoice.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Paid ({selectedInvoice.paymentMethod.toUpperCase()})</span>
                  <span>{formatINR(selectedInvoice.paidAmount)}</span>
                </div>
                {selectedInvoice.udharAmount > 0 && (
                  <div className="flex justify-between text-amber-800 font-extrabold">
                    <span>Added to Udhaar</span>
                    <span>+{formatINR(selectedInvoice.udharAmount)}</span>
                  </div>
                )}
              </div>

              {selectedInvoice.notes && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                  Note: {selectedInvoice.notes}
                </div>
              )}
            </div>

            <div className="no-print p-4 border-t border-slate-100 bg-slate-50 flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Save PDF</span>
              </button>
              {hasUdhar && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedInvoice(null);
                    handleOpenPayModal(customer.outstandingUdhar);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Pay Udhaar</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DIRECT UPI / QR PAYMENT MODAL */}
      {isPayModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsPayModalOpen(false);
          }}
        >
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-[#003820]">Pay Udhaar via UPI / QR</h3>
                <p className="text-xs text-slate-500">
                  Total Pending: <strong>{formatINR(customer.outstandingUdhar)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPayModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Amount to Pay (₹)</label>
              <input
                type="number"
                min={1}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-black text-lg text-[#003820] outline-none focus:border-emerald-600"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {customer.outstandingUdhar > 0 && (
                  <button
                    type="button"
                    onClick={() => setPayAmount(String(customer.outstandingUdhar))}
                    className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold cursor-pointer"
                  >
                    Full {formatINR(customer.outstandingUdhar)}
                  </button>
                )}
                {[1000, 500, 200].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setPayAmount(String(amt))}
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            {/* Scannable Dynamic QR Code Box */}
            <div className="bg-emerald-50/60 border-2 border-emerald-700/30 rounded-2xl p-4 flex flex-col items-center text-center">
              <p className="text-xs font-extrabold text-[#003820] mb-2">
                Scan with PhonePe / GPay / Paytm / BHIM
              </p>
              <div className="w-44 h-44 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-center">
                {upiQrDataUrl ? (
                  <img src={upiQrDataUrl} alt="Dynamic UPI Payment QR" className="w-full h-full object-contain" />
                ) : (
                  <img
                    src={store.upiQrCode || '/upi-qr.png'}
                    alt="Store UPI QR"
                    className="w-full h-full object-contain"
                  />
                )}
              </div>

              <div className="mt-3 flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-emerald-200">
                <span className="text-xs font-mono font-extrabold text-emerald-900">{store.upiId}</span>
                <button
                  type="button"
                  onClick={handleCopyUpiId}
                  className="px-2 py-1 rounded-lg bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copiedUpi ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedUpi ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Direct UPI Intent App Link */}
            <a
              href={activeUpiUrl}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#003820] to-[#059669] hover:from-[#002816] hover:to-[#047857] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md"
            >
              <Smartphone className="w-4 h-4" />
              <span>Open UPI App &amp; Pay {formatINR(Math.max(1, Number(payAmount) || 0))}</span>
            </a>

            {/* WhatsApp Confirmation with UTR */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
              <p className="text-[11px] font-extrabold text-slate-700">
                Payment karne ke baad WhatsApp par confirm bhejein:
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={utrRef}
                  onChange={(e) => setUtrRef(e.target.value)}
                  placeholder="Optional 12-digit UTR No."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={handleSendWhatsAppUtr}
                  className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Send WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const BillCard: React.FC<{
  inv: SafePortalInvoice;
  onSelect: (inv: SafePortalInvoice) => void;
}> = ({ inv, onSelect }) => {
  const isRefunded = inv.status === 'refunded' || inv.status === 'cancelled';
  const isUdhar = inv.udharAmount > 0 && !isRefunded;

  return (
    <button
      type="button"
      onClick={() => onSelect(inv)}
      className="w-full text-left bg-white hover:bg-emerald-50/40 rounded-2xl p-3.5 border border-slate-200/90 hover:border-emerald-400 transition-all shadow-xs cursor-pointer"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono font-black text-xs text-[#003820]">{inv.invoiceNumber}</span>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
            isRefunded
              ? 'bg-red-100 text-red-700'
              : isUdhar
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-emerald-800'
          }`}
        >
          {isRefunded ? inv.status : isUdhar ? `Udhar +${formatINR(inv.udharAmount)}` : `Paid (${inv.paymentMethod})`}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 mt-1.5">
        <p className="text-[11px] text-slate-500">
          {formatDateTime(inv.date)} • {inv.items.length} item{inv.items.length === 1 ? '' : 's'}
        </p>
        <p className="text-sm font-black text-slate-900">{formatINR(inv.totalAmount)}</p>
      </div>
    </button>
  );
};
