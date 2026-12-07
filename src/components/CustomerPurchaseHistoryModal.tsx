import React, { useState, useMemo } from 'react';
import type { Customer, Invoice, StoreSettings } from '../types';
import { formatINR, formatDate, formatDateTime, formatQuantityWithSubUnit } from '../utils/formatters';
import {
  buildCustomerPurchaseHistoryMessage,
  buildCustomerPurchaseHistorySms,
  getWhatsAppClickUrl,
  getSmsClickUrl
} from '../utils/notifications';
import { ReturnProductModal } from './ReturnProductModal';
import {
  X,
  MessageCircle,
  Smartphone,
  Printer,
  Copy,
  Check,
  ShoppingBag,
  Clock,
  PackagePlus
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer | null;
  invoices: Invoice[];
  settings: StoreSettings;
  onOpenSingleInvoice?: (invoice: Invoice) => void;
}

export const CustomerPurchaseHistoryModal: React.FC<Props> = ({
  isOpen,
  onClose,
  customer,
  invoices,
  settings,
  onOpenSingleInvoice,
}) => {
  const [copied, setCopied] = useState(false);
  const [returnInvoice, setReturnInvoice] = useState<Invoice | null>(null);

  // Invoices for this customer, sorted latest first
  const customerInvoices = useMemo(() => {
    if (!customer?.id) return [];
    return invoices
      .filter((inv) => inv.customerId === customer.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [customer, invoices]);

  const totalSpent = useMemo(() => {
    return customerInvoices
      .filter((inv) => inv.status === 'completed')
      .reduce((sum, inv) => sum + inv.totalAmount, 0);
  }, [customerInvoices]);

  if (!isOpen || !customer) return null;

  const handleSendWhatsApp = () => {
    const msg = buildCustomerPurchaseHistoryMessage(customer, customerInvoices, settings);
    const url = getWhatsAppClickUrl(customer.phone, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSendSMS = () => {
    const msg = buildCustomerPurchaseHistorySms(customer, customerInvoices, settings);
    const url = getSmsClickUrl(customer.phone, msg);
    window.location.href = url;
  };

  const handleCopyText = async () => {
    const msg = buildCustomerPurchaseHistoryMessage(customer, customerInvoices, settings);
    try {
      await navigator.clipboard.writeText(msg);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert('Could not copy to clipboard.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/90 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-kirana-100 dark:bg-kirana-950 text-kirana-700 dark:text-kirana-300 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  {customer.name}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                  {customerInvoices.length} Orders
                </span>
              </div>
              <p className="text-xs text-slate-500 font-mono">
                Phone: {customer.phone} {customer.address ? `• ${customer.address}` : ''}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Summary Metrics Bar */}
        <div className="grid grid-cols-3 gap-2 p-3 sm:p-4 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs">
          <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] text-slate-400 block font-medium">Total Lifetime Spend</span>
            <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
              {formatINR(totalSpent || customer.totalSpending || 0)}
            </span>
          </div>

          <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] text-slate-400 block font-medium">Pending Udhar</span>
            <span className={`text-sm font-black ${(customer.outstandingUdhar || 0) > 0 ? 'text-red-600' : 'text-slate-500'}`}>
              {formatINR(customer.outstandingUdhar || 0)}
            </span>
          </div>

          <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] text-slate-400 block font-medium">Last Purchase</span>
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {customer.lastPurchaseDate ? formatDate(customer.lastPurchaseDate) : 'No visits'}
            </span>
          </div>
        </div>

        {/* Send Action Toolbar */}
        <div className="p-3 px-4 sm:px-5 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
            Send Statement to Customer (विवरण भेजें):
          </span>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleSendWhatsApp}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 transition-all"
              title="Send itemized purchase history via WhatsApp"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </button>

            <button
              onClick={handleSendSMS}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 transition-all"
              title="Send purchase summary via SMS"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>SMS</span>
            </button>

            <button
              onClick={handleCopyText}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-all"
              title="Copy message to clipboard"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied!' : 'Copy'}</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-xl text-xs font-bold shadow-xs active:scale-95 transition-all"
              title="Download or Print Customer Purchase History Statement as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>

        {/* Printable Section & Invoices List */}
        <div id="print-section" className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between border-b pb-2 border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Complete Invoices ({customerInvoices.length} Bills)</span>
            </h4>
            <span className="text-[11px] text-slate-400">
              Showing newest to oldest
            </span>
          </div>

          {customerInvoices.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs">
              No bills recorded for this customer yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {customerInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-2 text-xs hover:border-kirana-400 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        Bill #{inv.invoiceNumber}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {formatDateTime(inv.date)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-black text-slate-900 dark:text-white text-sm">
                        {formatINR(inv.totalAmount)}
                      </span>
                      {inv.status === 'completed' && (
                        <button
                          type="button"
                          onClick={() => setReturnInvoice(inv)}
                          className="px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 rounded-md inline-flex items-center gap-1 cursor-pointer"
                          title="Return item from this bill"
                        >
                          <PackagePlus className="w-3 h-3" />
                          <span>Return</span>
                        </button>
                      )}
                      {onOpenSingleInvoice && (
                        <button
                          onClick={() => onOpenSingleInvoice(inv)}
                          className="p-1 text-kirana-700 hover:bg-kirana-100 dark:hover:bg-slate-700 rounded transition-colors"
                          title="View / Print Receipt"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-700">
                    <div className="truncate max-w-[280px] sm:max-w-md">
                      {inv.items.map((it) => `${it.name.replace(/\s*\([^)]*(g|gm|kg|ml|litre|L)\)\s*$/i, '')} (${formatQuantityWithSubUnit(it.quantity, it.unit, it.subUnitLabel)})`).join(', ')}
                    </div>
                    <span className="uppercase font-semibold text-slate-700 dark:text-slate-300 ml-2 shrink-0">
                      {inv.paymentMethod} {inv.udharAmount > 0 ? `(Udhar: ${formatINR(inv.udharAmount)})` : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 px-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs">
          <span className="text-slate-500">
            Send statements to keep customer relations transparent &amp; build store trust.
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl font-bold"
          >
            Close
          </button>
        </div>
      </div>

      <ReturnProductModal
        isOpen={Boolean(returnInvoice)}
        onClose={() => setReturnInvoice(null)}
        invoice={returnInvoice}
      />
    </div>
  );
};

