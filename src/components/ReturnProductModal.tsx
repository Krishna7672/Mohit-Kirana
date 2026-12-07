import React, { useState, useEffect, useMemo } from 'react';
import { db } from '../db';
import { triggerBackgroundCloudSync } from '../db/supabaseSync';
import type { Invoice, InvoiceItem } from '../types';
import { formatINR, formatDate, formatQuantityWithSubUnit } from '../utils/formatters';
import {
  X,
  RotateCcw,
  PackagePlus,
  AlertCircle,
  Check,
  Minus,
  Plus,
  Receipt
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  onSuccess?: (updatedInvoice: Invoice) => void;
}

export const ReturnProductModal: React.FC<Props> = ({
  isOpen,
  onClose,
  invoice,
  onSuccess,
}) => {
  // Map of item index -> quantity to return (0 means keep in bill)
  const [returnQtys, setReturnQtys] = useState<Record<number, number>>({});
  const [reason, setReason] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (isOpen && invoice) {
      setReturnQtys({});
      setReason('');
      setIsProcessing(false);
    }
  }, [isOpen, invoice]);

  const calculation = useMemo(() => {
    if (!invoice) {
      return {
        selectedCount: 0,
        isFullBillReturn: false,
        returnedSubtotal: 0,
        newSubtotal: 0,
        newDiscount: 0,
        newTotalAmount: 0,
        actualReturnValue: 0,
        udharReduction: 0,
        cashRefundDue: 0,
        newPaidAmount: 0,
        newUdharAmount: 0,
        newCostAmount: 0,
        newProfit: 0,
        updatedItems: [] as InvoiceItem[],
        returnedSummary: [] as { item: InvoiceItem; returnQty: number; returnAmount: number }[],
      };
    }

    const updatedItems: InvoiceItem[] = [];
    const returnedSummary: { item: InvoiceItem; returnQty: number; returnAmount: number }[] = [];
    let returnedSubtotal = 0;

    invoice.items.forEach((item, idx) => {
      const rawRet = returnQtys[idx] || 0;
      const retQty = Math.max(0, Math.min(item.quantity, Math.round(rawRet * 1000) / 1000));

      if (retQty > 0) {
        const isFullLine = Math.abs(retQty - item.quantity) < 0.0001;
        const retAmount = isFullLine
          ? item.total
          : Math.round((item.total * (retQty / item.quantity)) * 100) / 100;
        returnedSubtotal += retAmount;
        returnedSummary.push({ item, returnQty: retQty, returnAmount: retAmount });

        if (!isFullLine) {
          const remainingQty = Math.max(0, Math.round((item.quantity - retQty) * 1000) / 1000);
          const remainingTotal = Math.max(0, Math.round((item.total - retAmount) * 100) / 100);
          updatedItems.push({
            ...item,
            quantity: remainingQty,
            total: remainingTotal,
            subUnitLabel: undefined,
          });
        }
      } else {
        updatedItems.push(item);
      }
    });

    const isFullBillReturn = updatedItems.length === 0 && returnedSummary.length > 0;
    const newSubtotal = Math.round(updatedItems.reduce((s, i) => s + i.total, 0) * 100) / 100;
    const newDiscount = isFullBillReturn
      ? 0
      : Math.min(invoice.discountAmount || 0, newSubtotal);
    const newTotalAmount = isFullBillReturn
      ? 0
      : Math.max(0, Math.round((newSubtotal - newDiscount) * 100) / 100);
    const actualReturnValue = isFullBillReturn
      ? invoice.totalAmount
      : Math.max(0, Math.round((invoice.totalAmount - newTotalAmount) * 100) / 100);

    const existingUdhar = invoice.udharAmount || 0;
    const udharReduction = Math.min(existingUdhar, actualReturnValue);
    const newUdharAmount = Math.max(0, Math.round((existingUdhar - udharReduction) * 100) / 100);
    const newPaidAmount = isFullBillReturn
      ? 0
      : Math.max(0, Math.round((newTotalAmount - newUdharAmount) * 100) / 100);
    const cashRefundDue = Math.max(
      0,
      Math.round(((invoice.paidAmount || 0) - newPaidAmount) * 100) / 100
    );

    const newCostAmount = Math.round(
      updatedItems.reduce((s, i) => s + i.quantity * i.purchasePrice, 0) * 100
    ) / 100;
    const newProfit = Math.max(0, Math.round((newTotalAmount - newCostAmount) * 100) / 100);

    return {
      selectedCount: returnedSummary.length,
      isFullBillReturn,
      returnedSubtotal: Math.round(returnedSubtotal * 100) / 100,
      newSubtotal,
      newDiscount,
      newTotalAmount,
      actualReturnValue,
      udharReduction,
      cashRefundDue,
      newPaidAmount,
      newUdharAmount,
      newCostAmount,
      newProfit,
      updatedItems,
      returnedSummary,
    };
  }, [invoice, returnQtys]);

  if (!isOpen || !invoice) return null;

  const toggleItemSelection = (idx: number, fullQty: number) => {
    setReturnQtys((prev) => {
      const current = prev[idx] || 0;
      if (current > 0) {
        const next = { ...prev };
        delete next[idx];
        return next;
      }
      return { ...prev, [idx]: fullQty };
    });
  };

  const updateReturnQty = (idx: number, val: number, maxQty: number) => {
    const safeVal = Math.max(0, Math.min(maxQty, Math.round((isNaN(val) ? 0 : val) * 1000) / 1000));
    setReturnQtys((prev) => {
      if (safeVal <= 0) {
        const next = { ...prev };
        delete next[idx];
        return next;
      }
      return { ...prev, [idx]: safeVal };
    });
  };

  const handleConfirmReturn = async () => {
    if (!invoice.id || calculation.selectedCount === 0 || isProcessing) return;

    try {
      setIsProcessing(true);
      const now = new Date().toISOString();
      const returnedText = calculation.returnedSummary
        .map((r) => `${r.item.name} (${formatQuantityWithSubUnit(r.returnQty, r.item.unit, r.returnQty === r.item.quantity ? r.item.subUnitLabel : undefined)})`)
        .join(', ');

      const noteAddition = calculation.isFullBillReturn
        ? `Refunded on ${formatDate(now)}: ${reason.trim() || 'Customer return'}`
        : `Returned ${returnedText} (-${formatINR(calculation.actualReturnValue)}) on ${formatDate(now)}${reason.trim() ? `: ${reason.trim()}` : ''}`;

      const updatedNotes = invoice.notes ? `${invoice.notes} | ${noteAddition}` : noteAddition;
      let savedInvoice: Invoice = invoice;

      await db.transaction(
        'rw',
        [db.invoices, db.products, db.stockMovements, db.customers, db.udharLedger],
        async () => {
          // 1. Restore returned quantities into inventory & log stock movements
          for (const entry of calculation.returnedSummary) {
            const prod = await db.products.get(entry.item.productId);
            if (prod) {
              const restoredQty = Math.round((prod.stockQuantity + entry.returnQty) * 1000) / 1000;
              await db.products.update(prod.id!, {
                stockQuantity: restoredQty,
                updatedAt: now,
              });

              await db.stockMovements.add({
                productId: prod.id!,
                productName: prod.name,
                type: 'refund_restock',
                quantityChange: entry.returnQty,
                quantityAfter: restoredQty,
                referenceId: invoice.invoiceNumber,
                reason: `Returned from Bill #${invoice.invoiceNumber} (${reason.trim() || 'Customer return'})`,
                date: now,
              });
            }
          }

          // 2. Update or mark refunded the bill in db.invoices
          if (calculation.isFullBillReturn) {
            const patch: Partial<Invoice> = {
              status: 'refunded',
              notes: updatedNotes,
              updatedAt: now,
            };
            await db.invoices.update(invoice.id!, patch);
            savedInvoice = { ...invoice, ...patch };
          } else {
            const patch: Partial<Invoice> = {
              items: calculation.updatedItems,
              subtotal: calculation.newSubtotal,
              discountAmount: calculation.newDiscount,
              totalAmount: calculation.newTotalAmount,
              costAmount: calculation.newCostAmount,
              profit: calculation.newProfit,
              paidAmount: calculation.newPaidAmount,
              udharAmount: calculation.newUdharAmount,
              totalOutstandingUdhar:
                invoice.totalOutstandingUdhar !== undefined
                  ? Math.max(0, Math.round((invoice.totalOutstandingUdhar - calculation.udharReduction) * 100) / 100)
                  : undefined,
              notes: updatedNotes,
              updatedAt: now,
            };
            await db.invoices.update(invoice.id!, patch);
            savedInvoice = { ...invoice, ...patch };
          }

          // 3. Update customer spending & Udhar balance if customer is linked
          if (invoice.customerId) {
            const cust = await db.customers.get(invoice.customerId);
            if (cust) {
              const newCount = calculation.isFullBillReturn
                ? Math.max(0, cust.purchaseCount - 1)
                : cust.purchaseCount;
              const newSpend = Math.max(
                0,
                Math.round((cust.totalSpending - calculation.actualReturnValue) * 100) / 100
              );
              const newUdhar = Math.max(
                0,
                Math.round((cust.outstandingUdhar - calculation.udharReduction) * 100) / 100
              );

              await db.customers.update(cust.id!, {
                purchaseCount: newCount,
                totalSpending: newSpend,
                outstandingUdhar: newUdhar,
                updatedAt: now,
              });

              if (calculation.udharReduction > 0) {
                await db.udharLedger.add({
                  customerId: cust.id!,
                  customerName: cust.name,
                  customerPhone: cust.phone,
                  invoiceId: invoice.id,
                  invoiceNumber: invoice.invoiceNumber,
                  type: 'adjustment',
                  amount: calculation.udharReduction,
                  balanceAfter: newUdhar,
                  notes: calculation.isFullBillReturn
                    ? `Full return reversal for Bill #${invoice.invoiceNumber}`
                    : `Item return (-${formatINR(calculation.udharReduction)}) from Bill #${invoice.invoiceNumber}: ${returnedText}`,
                  date: now,
                });
              }
            }
          }
        }
      );

      triggerBackgroundCloudSync(150);
      if (onSuccess) onSuccess(savedInvoice);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error processing product return';
      alert(`Return failed: ${msg}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-xl w-full max-h-[92vh] overflow-hidden border border-slate-200 dark:border-slate-700 flex flex-col text-xs animate-in zoom-in-95">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-amber-600 to-rose-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base leading-tight">
                Return Product &amp; Update Bill (सामान वापसी)
              </h3>
              <p className="text-[11px] text-amber-100 font-mono">
                Bill #{invoice.invoiceNumber} • {invoice.customerName} • Total: {formatINR(invoice.totalAmount)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <PackagePlus className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-snug">
              Select the product(s) &amp; quantity returned by customer. Stock will be{' '}
              <strong>added back to inventory</strong> and the item will be{' '}
              <strong>removed/updated on this bill</strong> automatically.
            </p>
          </div>

          {/* Bill Items List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider text-[10px]">
                Select Items to Return ({invoice.items.length} items in bill)
              </span>
              <button
                type="button"
                onClick={() => {
                  if (calculation.isFullBillReturn) {
                    setReturnQtys({});
                  } else {
                    const all: Record<number, number> = {};
                    invoice.items.forEach((it, i) => {
                      all[i] = it.quantity;
                    });
                    setReturnQtys(all);
                  }
                }}
                className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                {calculation.isFullBillReturn ? 'Unselect All' : 'Select All (Full Bill Return)'}
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
              {invoice.items.map((item, idx) => {
                const retQty = returnQtys[idx] || 0;
                const isSelected = retQty > 0;
                const isFractional = ['kg', 'litre'].includes(item.unit);
                const step = isFractional ? 0.1 : 1;

                return (
                  <div
                    key={`${item.productId}-${idx}`}
                    className={`p-3 transition-colors ${
                      isSelected
                        ? 'bg-rose-50/70 dark:bg-rose-950/30'
                        : 'bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleItemSelection(idx, item.quantity)}
                          className="mt-0.5 w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900 dark:text-white block truncate">
                            {item.name}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Billed: <strong>{formatQuantityWithSubUnit(item.quantity, item.unit, item.subUnitLabel)}</strong> •{' '}
                            {formatINR(item.total)}
                          </span>
                        </div>
                      </label>

                      {isSelected && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateReturnQty(idx, retQty - step, item.quantity)}
                            className="w-6 h-6 rounded-md bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-700 dark:text-white"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            max={item.quantity}
                            value={retQty}
                            onChange={(e) => updateReturnQty(idx, parseFloat(e.target.value), item.quantity)}
                            className="w-14 text-center py-0.5 rounded-md border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 font-bold text-rose-700 dark:text-rose-300 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => updateReturnQty(idx, retQty + step, item.quantity)}
                            className="w-6 h-6 rounded-md bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 flex items-center justify-center text-slate-700 dark:text-white"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <span className="text-[10px] font-semibold text-slate-500 ml-0.5">
                            {item.unit}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reason Input */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-700 dark:text-slate-300 block">
              Return Reason (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Unopened pack returned, wrong size, expired..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </div>

          {/* Live Bill Update Summary */}
          {calculation.selectedCount > 0 && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-1.5">
              <div className="flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-white mb-1">
                <Receipt className="w-4 h-4 text-emerald-600" />
                <span>
                  {calculation.isFullBillReturn
                    ? 'Full Bill Refund Summary'
                    : 'Updated Bill Summary (बिल अपडेट)'}
                </span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>Original Bill Total:</span>
                <span className="font-semibold line-through">{formatINR(invoice.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-rose-600 dark:text-rose-400 font-bold">
                <span>Returned Items Value (+Stock Added):</span>
                <span>-{formatINR(calculation.actualReturnValue)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-emerald-700 dark:text-emerald-400 pt-1 border-t border-slate-200 dark:border-slate-700">
                <span>New Updated Bill Total:</span>
                <span>{formatINR(calculation.newTotalAmount)}</span>
              </div>
              {calculation.udharReduction > 0 && (
                <div className="flex justify-between text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  <span>Udhar Balance Reduced:</span>
                  <span>-{formatINR(calculation.udharReduction)}</span>
                </div>
              )}
              {calculation.cashRefundDue > 0 && (
                <div className="flex justify-between text-[11px] font-bold text-blue-700 dark:text-blue-300">
                  <span>Cash/UPI Refund to Customer:</span>
                  <span>{formatINR(calculation.cashRefundDue)}</span>
                </div>
              )}
            </div>
          )}

          {calculation.selectedCount === 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Tick one or more items above to return them to stock and update the bill.</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmReturn}
            disabled={calculation.selectedCount === 0 || isProcessing}
            className="px-5 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-extrabold rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>
              {isProcessing
                ? 'Updating...'
                : calculation.isFullBillReturn
                ? 'Refund Full Bill & Add Stock'
                : 'Return Item, Add Stock & Update Bill'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
