import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import {
  triggerBackgroundCloudSync,
  fetchCustomerPaymentRequests,
  updateCustomerPaymentRequestStatus,
} from '../db/supabaseSync';
import type { Customer, UdharEntry, StoreSettings, CustomerPaymentRequest } from '../types';
import { formatINR, formatDate, formatDateTime } from '../utils/formatters';
import { buildUdharReminderMessage, getWhatsAppClickUrl, getSmsClickUrl, type UdharRepaymentReceiptInfo } from '../utils/notifications';
import { playPaymentConfirmationSound, unlockPaymentAudio } from '../utils/paymentSound';
import { UpdatePreviousUdharModal } from '../components/UpdatePreviousUdharModal';
import { RepaymentReceiptModal } from '../components/RepaymentReceiptModal';
import { CustomerPurchaseHistoryModal } from '../components/CustomerPurchaseHistoryModal';
import { calculateKiranaCreditScore } from './CreditScoreView';
import type { ActiveTab } from '../components/Navigation';
import {
  BookOpen,
  CreditCard,
  Search,
  MessageCircle,
  Smartphone,
  Printer,
  History,
  DollarSign,
  AlertCircle,
  X,
  CheckCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Share2,
  ShieldCheck,
  TrendingUp,
  Sparkles,
  ShoppingBag
} from 'lucide-react';

interface Props {
  settings: StoreSettings;
  setActiveTab?: (tab: ActiveTab) => void;
  onInspectCreditScore?: (customerId: number) => void;
}

export const UdharKhataView: React.FC<Props> = ({ settings, setActiveTab, onInspectCreditScore }) => {
  const customers = useLiveQuery(() => db.customers.toArray()) || [];
  const invoices = useLiveQuery(() => db.invoices.toArray()) || [];
  const ledgerEntries = useLiveQuery(() => db.udharLedger.reverse().toArray()) || [];

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);

  // Customer Purchase History Modal
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Previous Udhar Adjustment Modal
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustingCustomer, setAdjustingCustomer] = useState<Customer | null>(null);

  // Repayment Modal
  const [isRepayModalOpen, setIsRepayModalOpen] = useState(false);
  const [repayingCustomer, setRepayingCustomer] = useState<Customer | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayMethod, setRepayMethod] = useState<'cash' | 'upi'>('cash');
  const [repayNotes, setRepayNotes] = useState('');

  // Repayment Receipt Share Modal
  const [repaymentReceiptInfo, setRepaymentReceiptInfo] = useState<UdharRepaymentReceiptInfo | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  // Pending Customer Online UPI / Cash Approval Requests
  const [pendingRequests, setPendingRequests] = useState<CustomerPaymentRequest[]>([]);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);
  const [processingRequestId, setProcessingRequestId] = useState<number | null>(null);
  const [requestStatus, setRequestStatus] = useState<{
    type: 'info' | 'warning' | 'error';
    title: string;
    detail: string;
    showSettingsBtn?: boolean;
  } | null>(null);

  const loadPendingRequests = useCallback(async (showEmptyNotice = false) => {
    setIsLoadingRequests(true);
    try {
      const res = await fetchCustomerPaymentRequests('pending');
      if (res.success) {
        setPendingRequests(res.requests);
        if (res.requests.length > 0) {
          setRequestStatus(null);
        } else if (showEmptyNotice) {
          setRequestStatus({
            type: 'info',
            title: 'No Pending Payment Requests Found',
            detail:
              'When a customer submits a Cash or UPI Advance / Udhaar request from their Customer Portal, it will appear right here for your approval.',
          });
        }
      } else if (res.needsOwnerAuth) {
        setRequestStatus({
          type: 'warning',
          title: 'Owner Cloud Sign-In Needed to Check Approvals',
          detail:
            res.error ||
            'Open Settings → Cloud Owner Auth and sign in with your Supabase Owner Email & Password to load and approve customer advance requests.',
          showSettingsBtn: true,
        });
      } else if (res.needsSqlSetup) {
        setRequestStatus({
          type: 'warning',
          title: 'One-Time Supabase SQL Setup Required',
          detail:
            res.error ||
            'Paste and run updated supabase_schema.sql in your Supabase SQL Editor so customer payment requests can sync here.',
        });
      } else if (res.error && (showEmptyNotice || res.error !== 'Device is offline.')) {
        setRequestStatus({
          type: 'error',
          title: 'Could Not Load Payment Requests',
          detail: res.error,
        });
      }
    } finally {
      setIsLoadingRequests(false);
    }
  }, []);

  useEffect(() => {
    loadPendingRequests(false);
  }, [loadPendingRequests]);

  const handleApproveRequest = async (req: CustomerPaymentRequest) => {
    if (processingRequestId) return;
    unlockPaymentAudio();
    setProcessingRequestId(req.id);
    try {
      const now = new Date().toISOString();
      const targetCust =
        (req.customerId ? await db.customers.get(req.customerId) : undefined) ||
        (req.customerPhone ? await db.customers.where('phone').equals(req.customerPhone).first() : undefined);

      if (!targetCust || !targetCust.id) {
        alert(`Customer record not found locally for ${req.customerName}. Run Two-Way Cloud Sync first!`);
        return;
      }

      const oldUdhar = targetCust.outstandingUdhar || 0;
      const oldAdvance = targetCust.advanceBalance || 0;
      let newUdhar = oldUdhar;
      let newAdvance = oldAdvance;

      if (req.requestType === 'udhar' && oldUdhar > 0) {
        const appliedToUdhar = Math.min(oldUdhar, req.amount);
        const overflowToAdvance = Math.max(0, Math.round((req.amount - appliedToUdhar) * 100) / 100);
        newUdhar = Math.max(0, Math.round((oldUdhar - appliedToUdhar) * 100) / 100);
        newAdvance = Math.round((oldAdvance + overflowToAdvance) * 100) / 100;
      } else {
        // Explicit Advance Deposit (or customer has ₹0 Udhar)
        newAdvance = Math.round((oldAdvance + req.amount) * 100) / 100;
      }

      const isCash = req.paymentMode === 'cash' || req.utrRef.toUpperCase().startsWith('CASH');

      await db.transaction('rw', [db.customers, db.udharLedger], async () => {
        await db.customers.update(targetCust.id!, {
          outstandingUdhar: newUdhar,
          advanceBalance: newAdvance,
          updatedAt: now,
        });

        await db.udharLedger.add({
          customerId: targetCust.id!,
          customerName: targetCust.name,
          customerPhone: targetCust.phone,
          type: 'repayment',
          amount: req.amount,
          balanceAfter: newUdhar,
          paymentMethod: isCash ? 'cash' : 'upi',
          notes: `[Approved ${req.requestType === 'advance' ? 'Advance' : 'Udhar'} ${isCash ? 'Cash' : 'UPI'}] ${isCash ? 'Cash Handover' : `UTR: ${req.utrRef}`}${req.notes ? ` (${req.notes})` : ''}`,
          date: now,
        });
      });

      const statusRes = await updateCustomerPaymentRequestStatus(req.id, 'approved');
      if (!statusRes.success) {
        alert(`Local balance updated, but cloud request status update warned: ${statusRes.error}`);
      }

      setPendingRequests((prev) => prev.filter((r) => r.id !== req.id));
      triggerBackgroundCloudSync(150);
      playPaymentConfirmationSound('approved');
      alert(
        `✅ Approved ${formatINR(req.amount)} for ${targetCust.name}!\nNew Udhaar: ${formatINR(newUdhar)} | Advance: ${formatINR(newAdvance)}`
      );
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleRejectRequest = async (req: CustomerPaymentRequest) => {
    if (processingRequestId) return;
    if (!window.confirm(`Reject ${formatINR(req.amount)} request (UTR: ${req.utrRef}) from ${req.customerName}? Balance will NOT change.`)) {
      return;
    }
    setProcessingRequestId(req.id);
    try {
      const res = await updateCustomerPaymentRequestStatus(req.id, 'rejected');
      if (res.success) {
        setPendingRequests((prev) => prev.filter((r) => r.id !== req.id));
      } else {
        alert(`Could not reject request: ${res.error}`);
      }
    } finally {
      setProcessingRequestId(null);
    }
  };

  // Total outstanding udhar
  const totalUdhar = useMemo(() => {
    return customers.reduce((sum, c) => sum + (c.outstandingUdhar || 0), 0);
  }, [customers]);

  // Customers with pending udhar
  const udharCustomers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return customers
      .filter((c) => c.outstandingUdhar > 0)
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .sort((a, b) => b.outstandingUdhar - a.outstandingUdhar);
  }, [customers, searchQuery]);

  // Selected customer ledger history
  const activeCustomer = useMemo(() => {
    if (!selectedCustomerId) return udharCustomers[0] || null;
    return customers.find((c) => c.id === selectedCustomerId) || null;
  }, [customers, selectedCustomerId, udharCustomers]);

  const activeCustomerHistory = useMemo(() => {
    if (!activeCustomer?.id) return [];
    return ledgerEntries.filter((e) => e.customerId === activeCustomer.id);
  }, [ledgerEntries, activeCustomer]);

  // Active customer Kirana credit score
  const activeCustomerScore = useMemo(() => {
    if (!activeCustomer) return null;
    return calculateKiranaCreditScore(activeCustomer, ledgerEntries);
  }, [activeCustomer, ledgerEntries]);

  // Execute Repayment
  const handleConfirmRepayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayingCustomer?.id) return;
    unlockPaymentAudio();

    const amt = parseFloat(repayAmount);
    if (isNaN(amt) || amt <= 0) {
      alert('Please enter a valid amount.');
      return;
    }

    if (amt > repayingCustomer.outstandingUdhar) {
      alert(`Amount exceeds outstanding balance of ${formatINR(repayingCustomer.outstandingUdhar)}.`);
      return;
    }

    const now = new Date().toISOString();
    const newBal = Math.max(0, Math.round((repayingCustomer.outstandingUdhar - amt) * 100) / 100);

    await db.transaction('rw', [db.customers, db.udharLedger], async () => {
      // 1. Update customer balance
      await db.customers.update(repayingCustomer.id!, {
        outstandingUdhar: newBal,
        updatedAt: now,
      });

      // 2. Add ledger entry (NOT counted as sales revenue)
      await db.udharLedger.add({
        customerId: repayingCustomer.id!,
        customerName: repayingCustomer.name,
        customerPhone: repayingCustomer.phone,
        type: 'repayment',
        amount: amt,
        balanceAfter: newBal,
        paymentMethod: repayMethod,
        notes: repayNotes.trim() || `Udhar repayment received via ${repayMethod.toUpperCase()}`,
        date: now,
      });
    });

    const paymentReceipt: UdharRepaymentReceiptInfo = {
      customerName: repayingCustomer.name,
      phone: repayingCustomer.phone,
      amountPaid: amt,
      remainingBalance: newBal,
      paymentMethod: repayMethod,
      date: now,
      notes: repayNotes.trim(),
    };

    setIsRepayModalOpen(false);
    setRepayAmount('');
    setRepayNotes('');
    setRepayingCustomer(null);
    triggerBackgroundCloudSync();
    playPaymentConfirmationSound('approved');

    setRepaymentReceiptInfo(paymentReceipt);
    setIsReceiptModalOpen(true);
  };

  const handlePrintStatement = () => {
    window.print();
  };

  return (
    <div className="space-y-5 pb-24 lg:pb-8 font-sans">
      {/* 1. Top Udhar Hero Banner (Stitch Kirana POS Redesign) */}
      <div className="bg-gradient-to-r from-[#6e3900] via-[#4d2600] to-[#2f1500] rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 text-[#ffdcc3] text-xs font-bold mb-1.5 flex-wrap">
              <span className="material-symbols-outlined text-[18px]">menu_book</span>
              <span>Customer Credit Ledger • उधारी खाता बही</span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white drop-shadow-xs">
              Total Udhar: {formatINR(totalUdhar)}
            </h2>
            <p className="text-[#ffdcc3]/90 text-xs sm:text-sm mt-1 max-w-xl font-medium">
              {udharCustomers.length} parties with pending store credit. Manage collections, interest-free ledger &amp; reminders.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              onClick={() => loadPendingRequests(true)}
              disabled={isLoadingRequests}
              className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white rounded-full font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              title="Check new customer Cash / UPI / Advance approvals"
            >
              <span className={`material-symbols-outlined text-[16px] ${isLoadingRequests ? 'animate-spin' : ''}`}>sync</span>
              <span>{pendingRequests.length > 0 ? `${pendingRequests.length} Pending Approvals` : 'Check Payment Requests'}</span>
            </button>

            <button
              onClick={() => {
                setAdjustingCustomer(activeCustomer || null);
                setIsAdjustModalOpen(true);
              }}
              className="px-4 py-2.5 bg-[#ffdcc3] hover:bg-white text-[#2f1500] rounded-full font-bold text-xs shadow-md transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer"
              title="Set Old Balance / पिछला बही-खाता उधार"
            >
              <span className="material-symbols-outlined text-[17px]">history_edu</span>
              <span>पुराना खाता जोड़ें</span>
            </button>

            {activeCustomer && (
              <>
                <button
                  onClick={() => setIsHistoryModalOpen(true)}
                  className="px-4 py-2.5 bg-[#006c49] hover:bg-[#005236] text-white rounded-full font-bold text-xs shadow-md transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer"
                  title="Send complete purchase history to customer via WhatsApp or SMS"
                >
                  <span className="material-symbols-outlined text-[17px]">receipt_long</span>
                  <span>Purchase History &amp; PDF</span>
                </button>
                <button
                  onClick={() => {
                    setRepayingCustomer(activeCustomer);
                    setIsRepayModalOpen(true);
                  }}
                  className="px-4 py-2.5 bg-white text-[#ba1a1a] hover:bg-rose-50 rounded-full font-bold text-xs shadow-md transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]">payments</span>
                  <span>Receive Payment (जमा)</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 1.4 Payment Request Check Status / Auth / Setup Feedback */}
      {requestStatus && (
        <div
          className={`rounded-2xl p-3.5 border text-xs flex items-start justify-between gap-3 shadow-xs ${
            requestStatus.type === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : requestStatus.type === 'error'
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : 'bg-sky-50 border-sky-200 text-sky-950'
          }`}
        >
          <div className="space-y-1">
            <p className="font-black text-xs">{requestStatus.title}</p>
            <p className="text-[11px] leading-relaxed opacity-90">{requestStatus.detail}</p>
            {requestStatus.showSettingsBtn && setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="mt-1 inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-900 text-white text-[11px] font-bold hover:bg-amber-800 cursor-pointer"
              >
                Open Settings → Cloud Owner Auth
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setRequestStatus(null)}
            className="p-1 rounded-lg hover:bg-black/5 shrink-0 cursor-pointer"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1.5 Pending Online Customer Advance / Udhaar Payment Approvals */}
      {pendingRequests.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-amber-800">verified</span>
              <div>
                <h3 className="text-sm font-black text-amber-950">
                  Pending Customer Payment Approvals ({pendingRequests.length})
                </h3>
                <p className="text-[11px] text-amber-800">
                  Verify UPI / Bank SMS or Cash received at counter first. Customer accounts are NOT credited until you click Approve.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {pendingRequests.map((req) => {
              const isCash = req.paymentMode === 'cash' || req.utrRef.toUpperCase().startsWith('CASH');
              return (
              <div
                key={req.id}
                className="bg-white rounded-xl p-3 border border-amber-200 flex flex-col justify-between gap-2.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-black text-slate-900">{req.customerName}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                          req.requestType === 'advance'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {req.requestType === 'advance' ? 'Advance Deposit' : 'Udhar Pay'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                          isCash
                            ? 'bg-green-100 text-green-800 border border-green-300'
                            : 'bg-indigo-100 text-indigo-800'
                        }`}
                      >
                        {isCash ? '💵 Cash' : '📱 UPI'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 font-mono mt-0.5">
                      {isCash ? (
                        <>Cash Handover (<strong>{req.utrRef}</strong>) • {formatDateTime(req.createdAt)}</>
                      ) : (
                        <>UTR: <strong>{req.utrRef}</strong> • {formatDateTime(req.createdAt)}</>
                      )}
                    </p>
                    {req.notes && (
                      <p className="text-[11px] text-slate-500 italic mt-0.5">{req.notes}</p>
                    )}
                  </div>
                  <span className="text-base font-black text-emerald-700 shrink-0">
                    {formatINR(req.amount)}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={processingRequestId === req.id}
                    onClick={() => handleApproveRequest(req)}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {processingRequestId === req.id
                      ? 'Processing...'
                      : isCash
                        ? '✓ Verify Cash & Approve'
                        : '✓ Approve & Credit'}
                  </button>
                  <button
                    type="button"
                    disabled={processingRequestId === req.id}
                    onClick={() => handleRejectRequest(req)}
                    className="py-1.5 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Main Grid: Left List (Debtors) & Right Ledger Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Customers with Udhar (Cols 5) */}
        <div className="lg:col-span-5 bg-white p-4 sm:p-5 rounded-2xl border border-[#c0c9c0]/40 shadow-xs flex flex-col space-y-3">
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#707971] text-[18px]">search</span>
            <input
              type="text"
              placeholder="Search khata by party name or phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-[#faf8ff] border border-[#c0c9c0]/50 rounded-full text-xs text-[#131b2e] placeholder:text-[#707971] focus:ring-2 focus:ring-[#006c49] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between text-xs px-1 text-[#707971] font-bold uppercase tracking-wider">
            <span>Debtors ({udharCustomers.length})</span>
            <span className="text-[#006c49]">Sorted by highest due</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[550px] pr-1">
            {udharCustomers.length === 0 ? (
              <div className="py-16 text-center text-[#707971] text-xs">
                No outstanding udhar! All customers have clear accounts.
              </div>
            ) : (
              udharCustomers.map((c) => {
                const isSelected = activeCustomer?.id === c.id;
                const initials = c.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'MK';
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedCustomerId(c.id!)}
                    className={`p-3.5 rounded-2xl border text-left cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-[#ffdad6]/30 border-[#ba1a1a] shadow-xs'
                        : 'bg-white border-[#c0c9c0]/40 hover:border-[#006c49]'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-[#6cf8bb]/40 text-[#006c49] font-bold text-xs flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-[#131b2e] leading-snug">
                            {c.name}
                          </h4>
                          <p className="text-[11px] text-[#707971] font-mono mt-0.5">{c.phone}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-black text-[#ba1a1a]">
                          {formatINR(c.outstandingUdhar)}
                        </span>
                        <span className="text-[10px] text-[#707971] block font-medium">Due Balance</span>
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-dashed border-[#c0c9c0]/30 flex items-center justify-between text-[11px]">
                      <span className="text-[#707971]">
                        Last: {formatDate(c.lastPurchaseDate)}
                      </span>
                      <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => {
                            const msg = buildUdharReminderMessage(c, settings);
                            window.open(getWhatsAppClickUrl(c.phone, msg), '_blank', 'noopener,noreferrer');
                          }}
                          className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-full font-bold flex items-center gap-1 hover:bg-emerald-100 transition-colors cursor-pointer text-[10px]"
                          title="Send WhatsApp Reminder"
                        >
                          <span className="material-symbols-outlined text-[13px]">chat</span>
                          <span>WhatsApp</span>
                        </button>
                        <button
                          onClick={() => {
                            setRepayingCustomer(c);
                            setIsRepayModalOpen(true);
                          }}
                          className="px-2.5 py-1 bg-[#006c49] text-white rounded-full font-bold text-[10px] hover:bg-[#005236] transition-colors cursor-pointer"
                        >
                          जमा ₹
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Active Customer Ledger Statement (Cols 7) */}
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-[#c0c9c0]/40 shadow-xs flex flex-col justify-between">
          {activeCustomer ? (
            <div className="space-y-4">
              {/* Printable Statement Area */}
              <div id="print-section" className="space-y-4">
                <div className="flex items-start justify-between border-b pb-3 border-[#c0c9c0]/30">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#707971]">
                      Customer Credit Statement
                    </span>
                    <h3 className="text-lg font-black text-[#003820]">
                      {activeCustomer.name}
                    </h3>
                    <p className="text-xs text-[#707971] font-mono mt-0.5">
                      Phone: {activeCustomer.phone} • {activeCustomer.address || 'Local customer'}
                    </p>
                    {activeCustomerScore && (
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${activeCustomerScore.badgeBg} ${activeCustomerScore.badgeText}`}>
                          <span className="material-symbols-outlined text-[13px] fill-icon">verified_user</span>
                          <span>Trust Score: {activeCustomerScore.score} (Grade {activeCustomerScore.grade})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (onInspectCreditScore && activeCustomer.id) {
                              onInspectCreditScore(activeCustomer.id);
                            } else if (setActiveTab) {
                              setActiveTab('credit-score');
                            }
                          }}
                          className="text-[10px] text-[#006c49] font-bold hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>View Full CIBIL Profile</span>
                          <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-[#707971] block font-medium">Total Due:</span>
                    <span className="text-2xl font-black text-[#ba1a1a]">
                      {formatINR(activeCustomer.outstandingUdhar)}
                    </span>
                  </div>
                </div>

                {/* Ledger entries list */}
                <h4 className="text-xs font-bold text-[#131b2e] uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#707971]">history</span>
                  <span>Transaction Ledger History</span>
                </h4>

                <div className="max-h-[380px] overflow-y-auto">
                  {activeCustomerHistory.length === 0 ? (
                    <p className="text-xs text-[#707971] py-8 text-center italic">
                      No separate ledger records recorded yet.
                    </p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#faf8ff] text-[#707971] font-bold border-b border-[#c0c9c0]/30 text-[10px] uppercase">
                        <tr>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Type</th>
                          <th className="py-2.5 px-3">Reference / Notes</th>
                          <th className="py-2.5 px-3 text-right">Debit (+)</th>
                          <th className="py-2.5 px-3 text-right">Credit (-)</th>
                          <th className="py-2.5 px-3 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#c0c9c0]/20">
                        {activeCustomerHistory.map((entry) => {
                          const isCreditSale = entry.type === 'credit_sale';
                          const isAdjustment = entry.type === 'adjustment';
                          const isRepayment = entry.type === 'repayment';

                          return (
                            <tr key={entry.id}>
                              <td className="py-2 px-3 text-[#707971] whitespace-nowrap">
                                {formatDate(entry.date)}
                              </td>
                              <td className="py-2 px-3">
                                {isAdjustment ? (
                                  <span className="inline-block px-2 py-0.5 rounded-full font-bold text-[9px] uppercase bg-[#ffdcc3] text-[#2f1500]">
                                    Previous Udhar
                                  </span>
                                ) : isCreditSale ? (
                                  <span className="inline-block px-2 py-0.5 rounded-full font-bold text-[9px] uppercase bg-[#ffdad6] text-[#ba1a1a]">
                                    Credit Sale
                                  </span>
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <span className="inline-block px-2 py-0.5 rounded-full font-bold text-[9px] uppercase bg-[#6cf8bb]/40 text-[#006c49]">
                                      Repayment
                                    </span>
                                    {activeCustomer && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRepaymentReceiptInfo({
                                            customerName: activeCustomer.name,
                                            phone: activeCustomer.phone,
                                            amountPaid: entry.amount,
                                            remainingBalance: entry.balanceAfter,
                                            paymentMethod: entry.paymentMethod || 'cash',
                                            date: entry.date,
                                            notes: entry.notes,
                                          });
                                          setIsReceiptModalOpen(true);
                                        }}
                                        className="p-0.5 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100 rounded transition-colors"
                                        title="Share receipt via WhatsApp / SMS"
                                      >
                                        <Share2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-3 text-slate-600 dark:text-slate-300">
                                {entry.notes || entry.invoiceNumber || '—'}
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-red-600">
                                {isCreditSale || (isAdjustment && (entry.notes?.includes('+') || !entry.notes?.includes('-')))
                                  ? formatINR(entry.amount)
                                  : '—'}
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-emerald-600">
                                {isRepayment || (isAdjustment && entry.notes?.includes('-'))
                                  ? formatINR(entry.amount)
                                  : '—'}
                              </td>
                              <td className="py-2 px-3 text-right font-black font-mono">
                                {formatINR(entry.balanceAfter)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* Action Buttons for Active Customer */}
              <div className="no-print pt-3 border-t border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      const msg = buildUdharReminderMessage(activeCustomer, settings);
                      window.open(getWhatsAppClickUrl(activeCustomer.phone, msg), '_blank', 'noopener,noreferrer');
                    }}
                    className="flex items-center gap-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp Reminder
                  </button>

                  <button
                    onClick={() => {
                      const msg = buildUdharReminderMessage(activeCustomer, settings);
                      window.location.href = getSmsClickUrl(activeCustomer.phone, msg);
                    }}
                    className="flex items-center gap-1 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    SMS Reminder
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setAdjustingCustomer(activeCustomer);
                      setIsAdjustModalOpen(true);
                    }}
                    className="px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold shadow-xs flex items-center gap-1"
                    title="Update or add previous udhaar (no date required)"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-amber-700" />
                    <span>Update Previous Udhar</span>
                  </button>

                  <button
                    onClick={() => {
                      setRepayingCustomer(activeCustomer);
                      setIsRepayModalOpen(true);
                    }}
                    className="px-4 py-2 bg-kirana-700 hover:bg-kirana-800 text-white rounded-lg text-xs font-black shadow-sm"
                  >
                    Receive Repayment
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-24 text-center text-slate-400 text-xs">
              Select a customer from the left to view their credit ledger and transaction history.
            </div>
          )}
        </div>
      </div>

      {/* Repayment Modal */}
      {isRepayModalOpen && repayingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-700 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  Record Udhar Repayment
                </h3>
                <p className="text-[11px] text-slate-500">
                  Party: <strong>{repayingCustomer.name}</strong> • Pending: <strong className="text-red-600">{formatINR(repayingCustomer.outstandingUdhar)}</strong>
                </p>
              </div>
              <button
                onClick={() => setIsRepayModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRepayment} className="space-y-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Repayment Amount (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  max={repayingCustomer.outstandingUdhar}
                  required
                  placeholder="Enter amount"
                  value={repayAmount}
                  onChange={(e) => setRepayAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-bold"
                />
                <button
                  type="button"
                  onClick={() => setRepayAmount(repayingCustomer.outstandingUdhar.toString())}
                  className="text-[10px] text-kirana-700 font-bold hover:underline"
                >
                  Clear Full Balance ({formatINR(repayingCustomer.outstandingUdhar)})
                </button>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Payment Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRepayMethod('cash')}
                    className={`py-2 rounded-xl font-bold border transition-all ${
                      repayMethod === 'cash'
                        ? 'bg-kirana-700 text-white border-kirana-700'
                        : 'bg-white dark:bg-slate-800 text-slate-700 border-slate-300'
                    }`}
                  >
                    Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => setRepayMethod('upi')}
                    className={`py-2 rounded-xl font-bold border transition-all ${
                      repayMethod === 'upi'
                        ? 'bg-kirana-700 text-white border-kirana-700'
                        : 'bg-white dark:bg-slate-800 text-slate-700 border-slate-300'
                    }`}
                  >
                    UPI / Online
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Notes / Remarks</label>
                <input
                  type="text"
                  placeholder="e.g. Paid in full at store counter"
                  value={repayNotes}
                  onChange={(e) => setRepayNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRepayModalOpen(false)}
                  className="px-4 py-2 text-slate-600 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md"
                >
                  Confirm Repayment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Previous Udhar Modal */}
      <UpdatePreviousUdharModal
        isOpen={isAdjustModalOpen}
        onClose={() => {
          setIsAdjustModalOpen(false);
          setAdjustingCustomer(null);
        }}
        customer={adjustingCustomer}
        customersList={customers}
        onSuccess={(updated) => {
          setSelectedCustomerId(updated.id!);
        }}
      />

      {/* Repayment Receipt Share Modal (WhatsApp & SMS) */}
      <RepaymentReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => {
          setIsReceiptModalOpen(false);
          setRepaymentReceiptInfo(null);
        }}
        receiptInfo={repaymentReceiptInfo}
        settings={settings}
      />

      {/* Customer Purchase History Modal */}
      <CustomerPurchaseHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        customer={activeCustomer}
        invoices={invoices}
        settings={settings}
      />
    </div>
  );
};
