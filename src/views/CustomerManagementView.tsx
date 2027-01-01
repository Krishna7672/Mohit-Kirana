import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { triggerBackgroundCloudSync } from '../db/supabaseSync';
import type { Customer, Invoice, StoreSettings } from '../types';
import {
  formatINR,
  formatDate,
  formatDateTime,
  getDaysAgo
} from '../utils/formatters';
import { exportCustomersCSV } from '../utils/csv';
import {
  buildUdharReminderMessage,
  getWhatsAppClickUrl,
  getSmsClickUrl,
  type UdharRepaymentReceiptInfo
} from '../utils/notifications';
import {
  generateCustomerPortalUsername,
  getCustomerPortalPin,
  getCustomerPortalUrl,
} from '../utils/customerPortal';
import { playPaymentConfirmationSound, unlockPaymentAudio } from '../utils/paymentSound';
import { UpdatePreviousUdharModal } from '../components/UpdatePreviousUdharModal';
import { RepaymentReceiptModal } from '../components/RepaymentReceiptModal';
import { CustomerPurchaseHistoryModal } from '../components/CustomerPurchaseHistoryModal';
import { calculateKiranaCreditScore } from './CreditScoreView';
import type { ActiveTab } from '../components/Navigation';
import {
  Users,
  UserPlus,
  Search,
  Download,
  MapPin,
  CreditCard,
  MessageCircle,
  Smartphone,
  Eye,
  Edit2,
  Trash2,
  X,
  Printer,
  ShieldCheck,
  ArrowUpRight,
  ShoppingBag,
  Wallet
} from 'lucide-react';

interface Props {
  settings: StoreSettings;
  onOpenReceipt: (invoice: Invoice) => void;
  onStartPosWithCustomer: (customerId: number) => void;
  openNewCustomerModalOnMount?: boolean;
  setActiveTab?: (tab: ActiveTab) => void;
  onInspectCreditScore?: (customerId: number) => void;
}

export const CustomerManagementView: React.FC<Props> = ({
  settings,
  onOpenReceipt,
  onStartPosWithCustomer,
  openNewCustomerModalOnMount,
  setActiveTab,
  onInspectCreditScore,
}) => {
  const customers = useLiveQuery(() => db.customers.toArray()) || [];
  const ledgerEntries = useLiveQuery(() => db.udharLedger.toArray()) || [];
  const invoices = useLiveQuery(() => db.invoices.toArray()) || [];

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | 'repeat' | 'loyal' | 'udhar' | 'inactive30' | 'inactive60' | 'inactive90'>('all');

  // Modals
  const [isAddEditOpen, setIsAddEditOpen] = useState(openNewCustomerModalOnMount || false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedProfileCustomer, setSelectedProfileCustomer] = useState<Customer | null>(null);

  // Repayment Modal
  const [isRepaymentModalOpen, setIsRepaymentModalOpen] = useState(false);
  const [repaymentAmount, setRepaymentAmount] = useState('');
  const [repaymentMethod, setRepaymentMethod] = useState<'cash' | 'upi'>('cash');
  const [repaymentNotes, setRepaymentNotes] = useState('');
  const [repaymentReceiptInfo, setRepaymentReceiptInfo] = useState<UdharRepaymentReceiptInfo | null>(null);
  const [isRepayReceiptModalOpen, setIsRepayReceiptModalOpen] = useState(false);

  // Customer Purchase History Modal
  const [historyModalCustomer, setHistoryModalCustomer] = useState<Customer | null>(null);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Form State for Add/Edit
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formPreviousUdhar, setFormPreviousUdhar] = useState('');

  // Update previous udhaar modal state
  const [isUdharAdjustModalOpen, setIsUdharAdjustModalOpen] = useState(false);
  const [udharAdjustCustomer, setUdharAdjustCustomer] = useState<Customer | null>(null);

  // Shopkeeper Direct Add / Remove Advance Payment Modal (from Customer Detail page or card)
  const [isAddAdvanceModalOpen, setIsAddAdvanceModalOpen] = useState(false);
  const [advanceTargetCustomer, setAdvanceTargetCustomer] = useState<Customer | null>(null);
  const [advanceActionMode, setAdvanceActionMode] = useState<'add' | 'remove'>('add');
  const [advanceInputAmount, setAdvanceInputAmount] = useState('');
  const [advancePaymentMode, setAdvancePaymentMode] = useState<'cash' | 'upi'>('cash');
  const [advanceNotes, setAdvanceNotes] = useState('');

  // Segment helpers
  const getCustomerSegment = (c: Customer) => {
    const daysSince = getDaysAgo(c.lastPurchaseDate);
    if (daysSince !== null && daysSince >= 90) return { label: 'Inactive 90d+', color: 'bg-red-100 text-red-800' };
    if (daysSince !== null && daysSince >= 60) return { label: 'Inactive 60d+', color: 'bg-orange-100 text-orange-800' };
    if (daysSince !== null && daysSince >= 30) return { label: 'Inactive 30d+', color: 'bg-amber-100 text-amber-800' };
    if (c.purchaseCount >= 5) return { label: 'Loyal VIP', color: 'bg-emerald-100 text-emerald-800 font-bold' };
    if (c.purchaseCount >= 2) return { label: 'Repeat Customer', color: 'bg-blue-100 text-blue-800' };
    return { label: 'New Party', color: 'bg-slate-100 text-slate-700' };
  };

  // Filtered customer list
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    return customers.filter((c) => {
      // Query filter
      if (q && !c.name.toLowerCase().includes(q) && !c.phone.includes(q)) {
        return false;
      }

      // Segment filter
      const daysSince = getDaysAgo(c.lastPurchaseDate);
      if (segmentFilter === 'repeat' && c.purchaseCount < 2) return false;
      if (segmentFilter === 'loyal' && c.purchaseCount < 5) return false;
      if (segmentFilter === 'udhar' && c.outstandingUdhar <= 0) return false;
      if (segmentFilter === 'inactive30' && (daysSince === null || daysSince < 30)) return false;
      if (segmentFilter === 'inactive60' && (daysSince === null || daysSince < 60)) return false;
      if (segmentFilter === 'inactive90' && (daysSince === null || daysSince < 90)) return false;

      return true;
    });
  }, [customers, searchQuery, segmentFilter]);

  // Selected customer's invoices
  const customerInvoices = useMemo(() => {
    if (!selectedProfileCustomer?.id) return [];
    return invoices
      .filter((i) => i.customerId === selectedProfileCustomer.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [invoices, selectedProfileCustomer]);

  // Open add modal
  const openNewModal = () => {
    setEditingCustomer(null);
    setFormName('');
    setFormPhone('');
    setFormAddress('');
    setFormNotes('');
    setFormPreviousUdhar('');
    setIsAddEditOpen(true);
  };

  // Open edit modal
  const openEditModal = (c: Customer) => {
    setEditingCustomer(c);
    setFormName(c.name);
    setFormPhone(c.phone);
    setFormAddress(c.address || '');
    setFormNotes(c.notes || '');
    setFormPreviousUdhar(c.outstandingUdhar ? c.outstandingUdhar.toString() : '0');
    setIsAddEditOpen(true);
  };

  // Save Customer (Add or Update)
  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formPhone.trim()) {
      alert('Name and Phone number are required.');
      return;
    }

    const cleanPhone = formPhone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
      alert('Please enter a valid 10-digit phone number.');
      return;
    }

    const existing = await db.customers.where('phone').equals(cleanPhone).first();
    if (existing && (!editingCustomer || existing.id !== editingCustomer.id)) {
      alert(`Customer with mobile ${cleanPhone} already exists: "${existing.name}". Duplicate phone numbers are prevented.`);
      return;
    }

    const now = new Date().toISOString();
    const newUdhar = Math.max(0, Math.round((parseFloat(formPreviousUdhar) || 0) * 100) / 100);

    if (editingCustomer && editingCustomer.id) {
      const oldUdhar = editingCustomer.outstandingUdhar || 0;
      const diff = newUdhar - oldUdhar;

      await db.transaction('rw', [db.customers, db.udharLedger], async () => {
        await db.customers.update(editingCustomer.id!, {
          name: formName.trim(),
          phone: cleanPhone,
          address: formAddress.trim(),
          notes: formNotes.trim(),
          outstandingUdhar: newUdhar,
          updatedAt: now,
        });

        if (diff !== 0) {
          await db.udharLedger.add({
            customerId: editingCustomer.id!,
            customerName: formName.trim(),
            customerPhone: cleanPhone,
            type: 'adjustment',
            amount: Math.abs(diff),
            balanceAfter: newUdhar,
            notes: diff > 0
              ? `Previous Udhar updated (+${formatINR(diff)} added) [Date not specified]`
              : `Previous Udhar adjusted (-${formatINR(Math.abs(diff))} reduced) [Date not specified]`,
            date: now,
          });
        }
      });

      if (selectedProfileCustomer?.id === editingCustomer.id) {
        const fresh = await db.customers.get(editingCustomer.id);
        setSelectedProfileCustomer(fresh || null);
      }
    } else {
      const newCust: Omit<Customer, 'id'> = {
        name: formName.trim(),
        phone: cleanPhone,
        address: formAddress.trim(),
        registrationDate: now,
        purchaseCount: 0,
        totalSpending: 0,
        outstandingUdhar: newUdhar,
        communicationConsent: true,
        notes: formNotes.trim(),
        updatedAt: now,
      };

      const id = await db.customers.add(newCust as Customer);
      if (newUdhar > 0) {
        await db.udharLedger.add({
          customerId: id,
          customerName: newCust.name,
          customerPhone: newCust.phone,
          type: 'adjustment',
          amount: newUdhar,
          balanceAfter: newUdhar,
          notes: 'Previous Udhar / पिछला बकाया (Old Balance - Date Unknown)',
          date: now,
        });
      }
    }

    setIsAddEditOpen(false);
    triggerBackgroundCloudSync();
  };

  // Delete Customer
  const handleDeleteCustomer = async (c: Customer) => {
    if (!c.id) return;
    if (c.outstandingUdhar > 0) {
      alert(`Cannot delete customer with active outstanding udhar of ${formatINR(c.outstandingUdhar)}. Clear balance first.`);
      return;
    }
    const confirmDelete = window.confirm(`Are you sure you want to delete customer "${c.name}"?`);
    if (confirmDelete) {
      await db.customers.delete(c.id);
      if (selectedProfileCustomer?.id === c.id) {
        setSelectedProfileCustomer(null);
      }
    }
  };

  // Receive Udhar Repayment
  const handleRecordRepayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfileCustomer?.id) return;
    unlockPaymentAudio();

    const amount = parseFloat(repaymentAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid repayment amount.');
      return;
    }

    if (amount > selectedProfileCustomer.outstandingUdhar) {
      alert(`Repayment cannot exceed current outstanding balance of ${formatINR(selectedProfileCustomer.outstandingUdhar)}.`);
      return;
    }

    const now = new Date().toISOString();
    const newBalance = Math.max(0, Math.round((selectedProfileCustomer.outstandingUdhar - amount) * 100) / 100);

    await db.transaction('rw', [db.customers, db.udharLedger], async () => {
      // 1. Update customer balance
      await db.customers.update(selectedProfileCustomer.id!, {
        outstandingUdhar: newBalance,
        updatedAt: now,
      });

      // 2. Record ledger entry (Separately logged so it is NOT counted as new sales revenue)
      await db.udharLedger.add({
        customerId: selectedProfileCustomer.id!,
        customerName: selectedProfileCustomer.name,
        customerPhone: selectedProfileCustomer.phone,
        type: 'repayment',
        amount: amount,
        balanceAfter: newBalance,
        paymentMethod: repaymentMethod,
        notes: repaymentNotes.trim() || `Udhar repayment received via ${repaymentMethod.toUpperCase()}`,
        date: now,
      });
    });

    const freshCust = await db.customers.get(selectedProfileCustomer.id);
    setSelectedProfileCustomer(freshCust || null);

    const paymentReceipt: UdharRepaymentReceiptInfo = {
      customerName: selectedProfileCustomer.name,
      phone: selectedProfileCustomer.phone,
      amountPaid: amount,
      remainingBalance: newBalance,
      paymentMethod: repaymentMethod,
      date: now,
      notes: repaymentNotes.trim(),
    };

    setIsRepaymentModalOpen(false);
    setRepaymentAmount('');
    setRepaymentNotes('');
    triggerBackgroundCloudSync();
    playPaymentConfirmationSound('approved');

    setRepaymentReceiptInfo(paymentReceipt);
    setIsRepayReceiptModalOpen(true);
  };

  // Shopkeeper Direct Add / Remove Advance Payment (from Customer Detail Page / Card)
  const openAddPaymentModal = (cust: Customer, mode: 'add' | 'remove' = 'add') => {
    setAdvanceTargetCustomer(cust);
    setAdvanceActionMode(mode === 'remove' && (cust.advanceBalance || 0) > 0 ? 'remove' : 'add');
    setAdvanceInputAmount('');
    setAdvancePaymentMode('cash');
    setAdvanceNotes('');
    setIsAddAdvanceModalOpen(true);
  };

  const handleSaveShopkeeperAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advanceTargetCustomer?.id) return;
    unlockPaymentAudio();

    const amount = Math.round((parseFloat(advanceInputAmount) || 0) * 100) / 100;
    if (isNaN(amount) || amount <= 0) {
      alert('Please enter a valid advance amount greater than ₹0.');
      return;
    }

    const currentAvail = Math.max(0, advanceTargetCustomer.advanceBalance || 0);
    if (advanceActionMode === 'remove') {
      if (currentAvail <= 0) {
        alert('This customer has ₹0 advance balance.');
        return;
      }
      if (amount > currentAvail) {
        alert(`Cannot remove more than available advance balance of ${formatINR(currentAvail)}.`);
        return;
      }
    }

    const now = new Date().toISOString();
    let updatedAdvance = 0;

    await db.transaction('rw', [db.customers, db.udharLedger], async () => {
      const fresh = await db.customers.get(advanceTargetCustomer.id!);
      if (!fresh) return;
      const oldAdvance = Math.max(0, fresh.advanceBalance || 0);

      if (advanceActionMode === 'remove') {
        const deduct = Math.min(amount, oldAdvance);
        updatedAdvance = Math.max(0, Math.round((oldAdvance - deduct) * 100) / 100);
        await db.customers.update(fresh.id!, {
          advanceBalance: updatedAdvance,
          updatedAt: now,
        });
        await db.udharLedger.add({
          customerId: fresh.id!,
          customerName: fresh.name,
          customerPhone: fresh.phone,
          type: 'adjustment',
          amount: deduct,
          balanceAfter: fresh.outstandingUdhar || 0,
          paymentMethod: advancePaymentMode,
          notes:
            advanceNotes.trim() ||
            `[Shopkeeper Advance Removed (${advancePaymentMode.toUpperCase()})] ₹${oldAdvance} → ₹${updatedAdvance}`,
          date: now,
        });
      } else {
        updatedAdvance = Math.round((oldAdvance + amount) * 100) / 100;
        await db.customers.update(fresh.id!, {
          advanceBalance: updatedAdvance,
          updatedAt: now,
        });
        await db.udharLedger.add({
          customerId: fresh.id!,
          customerName: fresh.name,
          customerPhone: fresh.phone,
          type: 'repayment',
          amount,
          balanceAfter: fresh.outstandingUdhar || 0,
          paymentMethod: advancePaymentMode,
          notes:
            advanceNotes.trim() ||
            `[Shopkeeper Advance ${advancePaymentMode.toUpperCase()}] Advance balance updated to ₹${updatedAdvance}`,
          date: now,
        });
      }
    });

    const freshCust = await db.customers.get(advanceTargetCustomer.id);
    if (selectedProfileCustomer?.id === advanceTargetCustomer.id && freshCust) {
      setSelectedProfileCustomer(freshCust);
    }

    const wasRemove = advanceActionMode === 'remove';
    setIsAddAdvanceModalOpen(false);
    setAdvanceTargetCustomer(null);
    setAdvanceInputAmount('');
    setAdvanceNotes('');
    triggerBackgroundCloudSync(150);
    if (!wasRemove) {
      playPaymentConfirmationSound('approved');
    }
    alert(
      wasRemove
        ? `✅ Removed ${formatINR(amount)} from ${advanceTargetCustomer.name}'s advance (${advancePaymentMode.toUpperCase()}).\nRemaining Advance: ${formatINR(updatedAdvance)}`
        : `✅ Added ${formatINR(amount)} Advance (${advancePaymentMode.toUpperCase()}) for ${advanceTargetCustomer.name}.\nTotal Approved Advance: ${formatINR(updatedAdvance)}`
    );
  };

  const handleSendReminderWhatsApp = (c: Customer) => {
    const msg = buildUdharReminderMessage(c, settings);
    const url = getWhatsAppClickUrl(c.phone, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSendReminderSMS = (c: Customer) => {
    const msg = buildUdharReminderMessage(c, settings);
    const url = getSmsClickUrl(c.phone, msg);
    window.location.href = url;
  };

  // Total active udhar
  const totalUdhar = useMemo(() => {
    return customers.reduce((sum, c) => sum + (c.outstandingUdhar || 0), 0);
  }, [customers]);

  return (
    <div className="space-y-5 pb-24 lg:pb-8 font-sans">
      {/* 1. Top Title & Quick Add Party (Stitch Kirana POS Redesign) */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl lg:text-2xl font-black text-[#003820] flex items-center gap-2">
            <span className="material-symbols-outlined text-[24px] text-[#006c49]">contacts</span>
            <span>Customer Directory (ग्राहक खाता)</span>
          </h2>
          <p className="text-xs text-[#707971] font-medium">
            {customers.length} Registered Store Accounts • Credit Ledgers &amp; Purchase History
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => exportCustomersCSV(customers)}
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#c0c9c0]/40 hover:bg-[#eaedff] text-[#131b2e] rounded-full text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>Export CSV</span>
          </button>

          <button
            onClick={openNewModal}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-[#006c49] hover:bg-[#005236] text-white rounded-full text-xs font-bold shadow-md shadow-[#006c49]/25 transition-all active:scale-95 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            <span>+ Party जोड़ें</span>
          </button>
        </div>
      </div>

      {/* 2. Customer Summary Metrics 3-Card Grid */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-white border border-[#c0c9c0]/40 shadow-xs text-center">
          <span className="text-[10px] text-[#707971] font-bold block uppercase tracking-wider">Total Parties</span>
          <span className="text-xl font-black text-[#003820] mt-0.5 block">{customers.length}</span>
        </div>
        <div
          className="p-3 rounded-2xl bg-[#ffdad6]/40 text-[#93000a] border border-[#ba1a1a]/30 shadow-xs text-center cursor-pointer active:scale-98 transition-transform"
          onClick={() => setActiveTab && setActiveTab('udhar')}
        >
          <span className="text-[10px] font-bold block uppercase tracking-wider text-[#ba1a1a]">Active Udhar</span>
          <span className="text-xl font-black text-[#ba1a1a] mt-0.5 block">{formatINR(totalUdhar)}</span>
        </div>
        <div className="p-3 rounded-2xl bg-white border border-[#c0c9c0]/40 shadow-xs text-center">
          <span className="text-[10px] text-[#707971] font-bold block uppercase tracking-wider">Repeat Buyers</span>
          <span className="text-xl font-black text-[#006c49] mt-0.5 block">
            {customers.filter((c) => c.purchaseCount >= 2).length}
          </span>
        </div>
      </div>

      {/* 3. Search and Segment Filter Tabs */}
      <div className="bg-white p-4 rounded-2xl border border-[#c0c9c0]/40 shadow-xs space-y-3">
        <div className="relative">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#707971] text-[18px]">search</span>
          <input
            type="text"
            placeholder="Search customer by name or 10-digit mobile number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-[#faf8ff] border border-[#c0c9c0]/50 rounded-full text-xs text-[#131b2e] placeholder:text-[#707971] focus:ring-2 focus:ring-[#006c49] focus:outline-none"
          />
        </div>

        {/* Segment Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 text-xs font-bold pt-1 border-t border-[#c0c9c0]/20 scrollbar-none">
          {[
            { id: 'all', label: `All (${customers.length})` },
            { id: 'repeat', label: 'Repeat Buyers' },
            { id: 'loyal', label: 'VIPs (≥5)' },
            { id: 'udhar', label: 'With Udhar' },
            { id: 'inactive30', label: 'Inactive >30d' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSegmentFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-full transition-all whitespace-nowrap cursor-pointer ${
                segmentFilter === tab.id
                  ? 'bg-[#003820] text-white shadow-xs'
                  : 'bg-[#eaedff] text-[#404942] hover:bg-[#dae2fd]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Customer Directory Cards Stream (Mobile First) & Desktop Table */}
      <div className="space-y-3">
        {filteredCustomers.length === 0 ? (
          <div className="p-12 text-center text-[#707971] text-xs bg-white rounded-2xl border border-[#c0c9c0]/30">
            No customers found. Click &ldquo;+ Party जोड़ें&rdquo; or start billing at POS.
          </div>
        ) : (
          filteredCustomers.map((cust) => {
            const initials = cust.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'MK';
            const segment = getCustomerSegment(cust);
            const hasUdhar = cust.outstandingUdhar > 0;
            return (
              <div
                key={cust.id}
                className="bg-white p-4 rounded-2xl border border-[#c0c9c0]/40 shadow-xs space-y-3 hover:border-[#006c49] transition-all"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#6cf8bb]/40 text-[#006c49] font-extrabold text-sm flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          onClick={() => setSelectedProfileCustomer(cust)}
                          className="font-bold text-sm text-[#003820] hover:text-[#006c49] text-left cursor-pointer"
                        >
                          {cust.name}
                        </button>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${segment.color}`}>
                          {segment.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#707971] font-mono mt-0.5">
                        📞 {cust.phone} {cust.address ? `• ${cust.address}` : ''}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-[#707971] flex-wrap">
                        <span>{cust.purchaseCount || 0} Bills</span>
                        <span>•</span>
                        <span>Spend: <strong>{formatINR(cust.totalSpending || 0)}</strong></span>
                        {generateCustomerPortalUsername(cust.name) && getCustomerPortalPin(cust.phone) && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-[10px] bg-emerald-50 text-emerald-800 px-1.5 py-0.5 rounded font-bold border border-emerald-200/70">
                              ID: {generateCustomerPortalUsername(cust.name)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className={`text-base font-black ${hasUdhar ? 'text-[#ba1a1a]' : 'text-[#006c49]'}`}>
                      {formatINR(cust.outstandingUdhar || 0)}
                    </span>
                    <span className="text-[10px] text-[#707971] block font-medium">
                      {hasUdhar ? 'Udhar Due' : 'Paid Clear'}
                    </span>
                    {(cust.advanceBalance || 0) > 0 && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Adv: {formatINR(cust.advanceBalance || 0)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-2.5 border-t border-dashed border-[#c0c9c0]/30 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      onClick={() => {
                        setHistoryModalCustomer(cust);
                        setIsHistoryModalOpen(true);
                      }}
                      className="px-3 py-1 bg-[#eaedff] hover:bg-[#dae2fd] text-[#131b2e] text-[11px] font-bold rounded-full flex items-center gap-1 active:scale-95 transition-transform cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px] text-[#006c49]">receipt_long</span>
                      <span>Statement &amp; PDF</span>
                    </button>

                    <button
                      onClick={() => openAddPaymentModal(cust, 'add')}
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-full flex items-center gap-1 active:scale-95 transition-transform cursor-pointer shadow-2xs"
                    >
                      <Wallet className="w-3 h-3" />
                      <span>+ Add Payment</span>
                    </button>

                    {(cust.advanceBalance || 0) > 0 && (
                      <button
                        onClick={() => openAddPaymentModal(cust, 'remove')}
                        className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold rounded-full active:scale-95 transition-transform cursor-pointer"
                        title="Remove or refund advance balance"
                      >
                        − Remove Adv
                      </button>
                    )}

                    <button
                      onClick={() => onStartPosWithCustomer(cust.id!)}
                      className="px-3 py-1 bg-[#6cf8bb]/40 text-[#006c49] hover:bg-[#6cf8bb]/60 text-[11px] font-bold rounded-full flex items-center gap-1 active:scale-95 transition-transform cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px]">point_of_sale</span>
                      <span>+ POS Bill</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {hasUdhar && (
                      <>
                        <button
                          onClick={() => {
                            setSelectedProfileCustomer(cust);
                            setRepaymentAmount(cust.outstandingUdhar.toString());
                            setIsRepaymentModalOpen(true);
                          }}
                          className="px-3 py-1 bg-[#006c49] hover:bg-[#005236] text-white text-[11px] font-bold rounded-full shadow-xs active:scale-95 transition-transform cursor-pointer"
                        >
                          Receive ₹
                        </button>

                        <button
                          onClick={() => handleSendReminderWhatsApp(cust)}
                          className="px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded-full flex items-center gap-1 active:scale-95 transition-transform cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[13px]">chat</span>
                          <span>WhatsApp</span>
                        </button>
                      </>
                    )}

                    <button
                      onClick={() => openEditModal(cust)}
                      className="w-7 h-7 rounded-full bg-[#faf8ff] border border-[#c0c9c0]/40 flex items-center justify-center text-[#707971] hover:text-[#131b2e] cursor-pointer"
                      title="Edit Customer Details"
                    >
                      <span className="material-symbols-outlined text-[14px]">edit</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Customer Profile & Purchase History Modal */}
      {selectedProfileCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-3xl w-full my-8 overflow-hidden border border-slate-200 dark:border-slate-700 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-700 bg-kirana-50 dark:bg-kirana-950/40 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-lg text-slate-900 dark:text-white">
                    {selectedProfileCustomer.name}
                  </h3>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getCustomerSegment(selectedProfileCustomer).color}`}>
                    {getCustomerSegment(selectedProfileCustomer).label}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  Mob: {selectedProfileCustomer.phone} • Registered: {formatDate(selectedProfileCustomer.registrationDate)}
                </p>
                {(() => {
                  const pUser = generateCustomerPortalUsername(selectedProfileCustomer.name);
                  const pPin = getCustomerPortalPin(selectedProfileCustomer.phone);
                  const pUrl = getCustomerPortalUrl(selectedProfileCustomer.name, selectedProfileCustomer.phone);
                  if (!pUser || !pPin || !pUrl) return null;
                  return (
                    <div className="mt-1.5 inline-flex flex-wrap items-center gap-2 bg-white px-2.5 py-1 rounded-lg border border-emerald-200 text-[11px]">
                      <span className="font-bold text-emerald-900">
                        Portal ID: <code className="font-mono text-emerald-700">{pUser}</code> • PIN: <code className="font-mono text-emerald-700">{pPin}</code>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(
                            `Mohit Kirana Customer Portal:\n${pUrl}\nUsername: ${pUser}\nPassword: ${pPin}`
                          );
                          alert(`Copied Portal Login for ${selectedProfileCustomer.name}:\nUsername: ${pUser}\nPIN: ${pPin}`);
                        }}
                        className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[10px] cursor-pointer"
                      >
                        Copy Link
                      </button>
                    </div>
                  );
                })()}
                {selectedProfileCustomer.address && (
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 text-slate-400" />
                    {selectedProfileCustomer.address}
                  </p>
                )}
              </div>

              <button
                onClick={() => setSelectedProfileCustomer(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Overview Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-4 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-700 text-xs">
              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 block">Total Visits</span>
                <span className="text-sm font-black text-slate-900 dark:text-white">
                  {selectedProfileCustomer.purchaseCount} bills
                </span>
              </div>

              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 block">Lifetime Spending</span>
                <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                  {formatINR(selectedProfileCustomer.totalSpending)}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 block">Outstanding Udhar</span>
                <span className="text-sm font-black text-red-600">
                  {formatINR(selectedProfileCustomer.outstandingUdhar)}
                </span>
                {(selectedProfileCustomer.advanceBalance || 0) > 0 && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 block mt-0.5">
                    Advance: {formatINR(selectedProfileCustomer.advanceBalance || 0)}
                  </span>
                )}
              </div>

              {(() => {
                const scoreInfo = calculateKiranaCreditScore(selectedProfileCustomer, ledgerEntries);
                return (
                  <div
                    onClick={() => {
                      if (onInspectCreditScore && selectedProfileCustomer.id) {
                        onInspectCreditScore(selectedProfileCustomer.id);
                        setSelectedProfileCustomer(null);
                      } else if (setActiveTab) {
                        setActiveTab('credit-score');
                        setSelectedProfileCustomer(null);
                      }
                    }}
                    className="bg-indigo-50/80 dark:bg-indigo-950/40 p-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 cursor-pointer hover:shadow-xs transition-all"
                    title="Click to view full Kirana CIBIL score analysis"
                  >
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 block font-bold flex items-center justify-between">
                      <span>Kirana CIBIL</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </span>
                    <span className="text-sm font-black text-indigo-700 dark:text-indigo-300">
                      {scoreInfo.score} <span className="text-[10px] font-normal text-slate-500">({scoreInfo.grade})</span>
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Actions Toolbar for Selected Customer */}
            <div className="p-3 px-5 border-b border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-800">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => openAddPaymentModal(selectedProfileCustomer, 'add')}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer"
                  title="Add advance payment (Cash or UPI) directly for this customer"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  Add Payment (Advance)
                </button>

                {(selectedProfileCustomer.advanceBalance || 0) > 0 && (
                  <button
                    onClick={() => openAddPaymentModal(selectedProfileCustomer, 'remove')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold shadow-2xs cursor-pointer"
                    title="Remove or refund customer's advance balance"
                  >
                    − Remove Advance
                  </button>
                )}

                <button
                  onClick={() => {
                    setUdharAdjustCustomer(selectedProfileCustomer);
                    setIsUdharAdjustModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-bold shadow-xs border border-amber-300"
                  title="Update or add previous udhaar (no date needed)"
                >
                  <CreditCard className="w-3.5 h-3.5 text-amber-700" />
                  Update Previous Udhar
                </button>

                {selectedProfileCustomer.outstandingUdhar > 0 && (
                  <button
                    onClick={() => setIsRepaymentModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Receive Repayment
                  </button>
                )}

                {selectedProfileCustomer.outstandingUdhar > 0 && (
                  <>
                    <button
                      onClick={() => handleSendReminderWhatsApp(selectedProfileCustomer)}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-100 text-emerald-800 rounded-lg text-xs font-semibold hover:bg-emerald-200"
                      title="Send WhatsApp payment reminder"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp Reminder
                    </button>
                    <button
                      onClick={() => handleSendReminderSMS(selectedProfileCustomer)}
                      className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-100 text-blue-800 rounded-lg text-xs font-semibold hover:bg-blue-200"
                      title="Send SMS payment reminder"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      SMS Reminder
                    </button>
                  </>
                )}
              </div>

              <button
                onClick={() => {
                  onStartPosWithCustomer(selectedProfileCustomer.id!);
                  setSelectedProfileCustomer(null);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-kirana-700 hover:bg-kirana-800 text-white rounded-lg text-xs font-bold shadow-sm"
              >
                <span>New Bill For Customer</span>
              </button>
            </div>

            {/* Past Invoices & Purchase History */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Purchase History ({customerInvoices.length} Bills)
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryModalCustomer(selectedProfileCustomer);
                    setIsHistoryModalOpen(true);
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95"
                  title="Send complete purchase history via WhatsApp or SMS"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Send Purchase History (विवरण भेजें)</span>
                </button>
              </div>

              {customerInvoices.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center italic">
                  No previous purchases recorded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {customerInvoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-800 dark:text-white">
                            {inv.invoiceNumber}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(inv.date)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-black text-slate-900 dark:text-white text-sm">
                            {formatINR(inv.totalAmount)}
                          </span>
                          <button
                            onClick={() => onOpenReceipt(inv)}
                            className="p-1 text-kirana-700 hover:bg-kirana-100 rounded"
                            title="Print / View Invoice"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-slate-400 bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-100 dark:border-slate-700">
                        {inv.items.map((item, idx) => (
                          <span key={idx} className="mr-2 inline-block">
                            • {item.name} ({item.quantity} {item.unit})
                          </span>
                        ))}
                      </div>

                      <div className="flex justify-between items-center text-[10px] text-slate-500 pt-1">
                        <span>Payment: <strong className="uppercase">{inv.paymentMethod}</strong> (Paid: {formatINR(inv.paidAmount)})</span>
                        {inv.udharAmount > 0 && (
                          <span className="text-red-600 font-bold">
                            Udhar in this bill: {formatINR(inv.udharAmount)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Receive Udhar Repayment Modal */}
      {isRepaymentModalOpen && selectedProfileCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-700 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  Receive Udhar Repayment
                </h3>
                <p className="text-[11px] text-slate-500">
                  Customer: <strong>{selectedProfileCustomer.name}</strong> • Current Udhar:{' '}
                  <strong className="text-red-600">
                    {formatINR(selectedProfileCustomer.outstandingUdhar)}
                  </strong>
                </p>
              </div>
              <button
                onClick={() => setIsRepaymentModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordRepayment} className="space-y-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Repayment Amount (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  max={selectedProfileCustomer.outstandingUdhar}
                  required
                  placeholder="Enter amount"
                  value={repaymentAmount}
                  onChange={(e) => setRepaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-bold"
                />
                <button
                  type="button"
                  onClick={() => setRepaymentAmount(selectedProfileCustomer.outstandingUdhar.toString())}
                  className="text-[10px] text-kirana-700 font-bold hover:underline"
                >
                  Pay Full Balance ({formatINR(selectedProfileCustomer.outstandingUdhar)})
                </button>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Payment Mode</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRepaymentMethod('cash')}
                    className={`py-2 rounded-xl font-bold border transition-all ${
                      repaymentMethod === 'cash'
                        ? 'bg-kirana-700 text-white border-kirana-700'
                        : 'bg-white dark:bg-slate-800 text-slate-700 border-slate-300'
                    }`}
                  >
                    Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => setRepaymentMethod('upi')}
                    className={`py-2 rounded-xl font-bold border transition-all ${
                      repaymentMethod === 'upi'
                        ? 'bg-kirana-700 text-white border-kirana-700'
                        : 'bg-white dark:bg-slate-800 text-slate-700 border-slate-300'
                    }`}
                  >
                    UPI / Online
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Notes / Reference</label>
                <input
                  type="text"
                  placeholder="e.g. Paid in cash at store counter"
                  value={repaymentNotes}
                  onChange={(e) => setRepaymentNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRepaymentModalOpen(false)}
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

      {/* Add / Edit Customer Modal */}
      {isAddEditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-700 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-kirana-700" />
                {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
              </h3>
              <button
                onClick={() => setIsAddEditOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="space-y-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Customer Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Chandra"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  Mobile Number (10 Digits) *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="e.g. 9876543210"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Address / House / Area</label>
                <input
                  type="text"
                  placeholder="e.g. House 42, Gali 2, Sector 4"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Previous Udhar / पिछला उधार (₹)
                  </label>
                  <span className="text-[10px] text-slate-400">Optional</span>
                </div>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="0.00 (तारीख याद न हो तो भी भर सकते हैं)"
                  value={formPreviousUdhar}
                  onChange={(e) => setFormPreviousUdhar(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-bold"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  💡 No date required. Records directly as old balance in Khata ledger.
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Notes / Preferences</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Prefers home delivery, pays monthly"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddEditOpen(false)}
                  className="px-4 py-2 text-slate-600 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-kirana-700 text-white font-bold rounded-xl shadow-md"
                >
                  {editingCustomer ? 'Update' : 'Save'} Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Shopkeeper Direct Add / Remove Advance Payment Modal */}
      {isAddAdvanceModalOpen && advanceTargetCustomer && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-700 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
                  <Wallet className={`w-4 h-4 ${advanceActionMode === 'remove' ? 'text-rose-600' : 'text-emerald-600'}`} />
                  {advanceActionMode === 'remove'
                    ? 'Remove / Refund Advance (अग्रिम घटाएं)'
                    : 'Add Advance Payment (अग्रिम जमा)'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Customer: <strong>{advanceTargetCustomer.name}</strong> • Current Advance:{' '}
                  <strong className="text-emerald-600">
                    {formatINR(advanceTargetCustomer.advanceBalance || 0)}
                  </strong>
                </p>
              </div>
              <button
                onClick={() => setIsAddAdvanceModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(advanceTargetCustomer.advanceBalance || 0) > 0 && (
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setAdvanceActionMode('add');
                    setAdvanceInputAmount('');
                  }}
                  className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                    advanceActionMode === 'add'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  + Add Advance
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdvanceActionMode('remove');
                    setAdvanceInputAmount(String(advanceTargetCustomer.advanceBalance || 0));
                  }}
                  className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                    advanceActionMode === 'remove'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  − Remove Advance
                </button>
              </div>
            )}

            <form onSubmit={handleSaveShopkeeperAdvance} className="space-y-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {advanceActionMode === 'remove'
                    ? 'Amount to Remove / Refund (₹) *'
                    : 'Advance Amount Received (₹) *'}
                </label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  max={advanceActionMode === 'remove' ? (advanceTargetCustomer.advanceBalance || 0) : undefined}
                  required
                  autoFocus
                  placeholder="Enter amount (e.g. 500)"
                  value={advanceInputAmount}
                  onChange={(e) => setAdvanceInputAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-bold"
                />
                {advanceActionMode === 'remove' ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setAdvanceInputAmount(String(advanceTargetCustomer.advanceBalance || 0))}
                      className="px-2.5 py-0.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold cursor-pointer"
                    >
                      Clear Full Advance ({formatINR(advanceTargetCustomer.advanceBalance || 0)})
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[100, 500, 1000, 2000, 5000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAdvanceInputAmount(String(amt))}
                        className="px-2.5 py-0.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold cursor-pointer"
                      >
                        +₹{amt}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {advanceActionMode === 'remove' ? 'Refund / Adjustment Mode' : 'Payment Mode'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdvancePaymentMode('cash')}
                    className={`py-2 rounded-xl font-bold border transition-all cursor-pointer ${
                      advancePaymentMode === 'cash'
                        ? advanceActionMode === 'remove'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-800 text-slate-700 border-slate-300'
                    }`}
                  >
                    💵 Cash (नकद)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdvancePaymentMode('upi')}
                    className={`py-2 rounded-xl font-bold border transition-all cursor-pointer ${
                      advancePaymentMode === 'upi'
                        ? advanceActionMode === 'remove'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-800 text-slate-700 border-slate-300'
                    }`}
                  >
                    📱 UPI / Online
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Notes / Reason</label>
                <input
                  type="text"
                  placeholder={
                    advanceActionMode === 'remove'
                      ? 'e.g. Advance refunded in cash / mistake corrected'
                      : 'e.g. Monthly ration advance received at shop'
                  }
                  value={advanceNotes}
                  onChange={(e) => setAdvanceNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddAdvanceModalOpen(false)}
                  className="px-4 py-2 text-slate-600 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-white font-bold rounded-xl shadow-md cursor-pointer ${
                    advanceActionMode === 'remove'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {advanceActionMode === 'remove' ? 'Confirm Remove Advance' : 'Approve & Add Advance'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Previous Udhar Modal */}
      <UpdatePreviousUdharModal
        isOpen={isUdharAdjustModalOpen}
        onClose={() => {
          setIsUdharAdjustModalOpen(false);
          setUdharAdjustCustomer(null);
        }}
        customer={udharAdjustCustomer}
        customersList={customers}
        onSuccess={(updated) => {
          if (selectedProfileCustomer?.id === updated.id) {
            setSelectedProfileCustomer(updated);
          }
        }}
      />

      {/* Repayment Receipt Share Modal (WhatsApp & SMS) */}
      <RepaymentReceiptModal
        isOpen={isRepayReceiptModalOpen}
        onClose={() => {
          setIsRepayReceiptModalOpen(false);
          setRepaymentReceiptInfo(null);
        }}
        receiptInfo={repaymentReceiptInfo}
        settings={settings}
      />

      {/* Customer Purchase History Share Modal (WhatsApp, SMS, Print) */}
      <CustomerPurchaseHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => {
          setIsHistoryModalOpen(false);
          setHistoryModalCustomer(null);
        }}
        customer={historyModalCustomer}
        invoices={invoices}
        settings={settings}
        onOpenSingleInvoice={onOpenReceipt}
      />
    </div>
  );
};
