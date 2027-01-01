import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import type { Invoice, StoreSettings } from '../types';
import { formatINR, formatDate, formatDateTime, formatQuantityWithSubUnit } from '../utils/formatters';
import { buildReceiptMessage, getWhatsAppClickUrl, getSmsClickUrl } from '../utils/notifications';
import {
  generateCustomerPortalUsername,
  getCustomerPortalUrl,
  getShortCustomerPortalDisplayUrl,
} from '../utils/customerPortal';
import { resolveUpiPaymentDetails } from '../utils/upiQr';
import { ReturnProductModal } from './ReturnProductModal';
import {
  X,
  Printer,
  Share2,
  MessageCircle,
  Smartphone,
  Copy,
  Check,
  FileText,
  AlertCircle,
  PackagePlus
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  settings: StoreSettings;
  onInvoiceUpdated?: (updatedInvoice: Invoice) => void;
}

export const ReceiptModal: React.FC<Props> = ({
  isOpen,
  onClose,
  invoice,
  settings,
  onInvoiceUpdated
}) => {
  const [printFormat, setPrintFormat] = useState<'thermal' | 'a4'>('thermal');
  const [customPhone, setCustomPhone] = useState('');
  const [copied, setCopied] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [portalQrState, setPortalQrState] = useState<{ url: string; dataUrl: string }>({ url: '', dataUrl: '' });

  const portalCustomerName = invoice?.walkInCustomerName || invoice?.customerName || '';
  const portalUrl = invoice ? getCustomerPortalUrl(portalCustomerName, invoice.customerPhone) : '';
  const portalDisplayUrl = invoice ? getShortCustomerPortalDisplayUrl(portalCustomerName, invoice.customerPhone) : '';
  const portalUsername = invoice ? generateCustomerPortalUsername(portalCustomerName) : '';
  const portalQrDataUrl = portalUrl && portalQrState.url === portalUrl ? portalQrState.dataUrl : '';

  useEffect(() => {
    if (!isOpen || !portalUrl) {
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(portalUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#003820', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (!cancelled) setPortalQrState({ url: portalUrl, dataUrl });
      })
      .catch(() => {
        if (!cancelled) setPortalQrState({ url: portalUrl, dataUrl: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, portalUrl]);

  if (!isOpen || !invoice) return null;

  const resolvedReceiptUpi = resolveUpiPaymentDetails(
    invoice.totalAmount,
    settings.upiId,
    settings.upiQrCode,
    settings.shopName
  );
  const targetPhone = customPhone || invoice.customerPhone || '';
  const receiptMessage = buildReceiptMessage(invoice, settings);

  const handlePrint = () => {
    window.print();
  };

  const handleCopyMessage = () => {
    navigator.clipboard.writeText(receiptMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleWhatsAppShare = () => {
    if (!targetPhone) {
      alert('Please enter a 10-digit customer mobile number below to send via WhatsApp.');
      return;
    }
    const url = getWhatsAppClickUrl(targetPhone, receiptMessage);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSmsShare = () => {
    if (!targetPhone) {
      alert('Please enter a customer mobile number below to open SMS.');
      return;
    }
    const url = getSmsClickUrl(targetPhone, receiptMessage);
    window.location.href = url;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full my-8 overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Header (no-print) */}
        <div className="no-print flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-kirana-50">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-kirana-700 text-white rounded-lg">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">
                Invoice & Receipt: <span className="font-mono text-kirana-800">{invoice.invoiceNumber}</span>
              </h3>
              <p className="text-xs text-slate-500">{formatDateTime(invoice.date)}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Toolbar (no-print) */}
        <div className="no-print px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          {/* Format Selector */}
          <div className="flex items-center bg-slate-200/80 p-0.5 rounded-lg text-xs font-semibold">
            <button
              onClick={() => setPrintFormat('thermal')}
              className={`px-3 py-1.5 rounded-md transition-all ${
                printFormat === 'thermal'
                  ? 'bg-white text-kirana-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Thermal Slip ({settings.thermalWidth || '80mm'})
            </button>
            <button
              onClick={() => setPrintFormat('a4')}
              className={`px-3 py-1.5 rounded-md transition-all ${
                printFormat === 'a4'
                  ? 'bg-white text-kirana-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              A4 Tax Invoice
            </button>
          </div>

          {/* Quick Actions: Return Product & Print */}
          <div className="flex items-center gap-2">
            {invoice.status === 'completed' && (
              <button
                type="button"
                onClick={() => setIsReturnModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-bold transition-all active:scale-95 cursor-pointer"
                title="Return item from this bill, restore stock & update bill"
              >
                <PackagePlus className="w-4 h-4" />
                <span>Return Product</span>
              </button>
            )}
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 bg-kirana-700 hover:bg-kirana-800 text-white rounded-lg text-xs font-bold shadow-sm transition-all active:scale-95 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Receipt
            </button>
          </div>
        </div>

        {/* Printable Paper Preview */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-100 flex justify-center">
          <div
            id="print-section"
            className={
              printFormat === 'thermal'
                ? 'receipt-paper w-full max-w-[380px] p-5 bg-white border border-slate-300 rounded shadow-md text-slate-900 text-xs'
                : 'w-full max-w-xl p-8 bg-white border border-slate-300 rounded-lg shadow-md text-slate-900'
            }
          >
            {/* Thermal Slip Layout */}
            {printFormat === 'thermal' ? (
              <div className="font-mono text-center">
                <h2 className="text-base font-extrabold uppercase tracking-wider">{settings.shopName}</h2>
                {settings.tagline && <p className="text-[10px] text-slate-600">{settings.tagline}</p>}
                <p className="text-[10px] text-slate-600 mt-1">{settings.address}</p>
                {settings.phone && <p className="text-[10px] text-slate-600">Mob: {settings.phone}</p>}
                {settings.gstin && <p className="text-[10px] text-slate-600">GSTIN: {settings.gstin}</p>}

                <div className="my-2 border-b border-dashed border-slate-400" />

                <div className="flex justify-between text-[11px] text-left">
                  <span>Bill: <strong>{invoice.invoiceNumber}</strong></span>
                  <span>{formatDate(invoice.date)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-left">
                  <span>Cust: {invoice.walkInCustomerName ? `${invoice.walkInCustomerName} (Walk-in)` : (invoice.customerName || 'Walk-in')}</span>
                  <span>{invoice.posTerminalName ? `[${invoice.posTerminalName}]` : ''}</span>
                </div>
                {invoice.customerPhone && (
                  <div className="flex justify-between text-[10px] text-left text-slate-600">
                    <span>Phone: {invoice.customerPhone}</span>
                  </div>
                )}

                <div className="my-2 border-b border-dashed border-slate-400" />

                {/* Items Table */}
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-300">
                      <th className="py-1">Item</th>
                      <th className="py-1 text-center">Qty</th>
                      <th className="py-1 text-right">Price</th>
                      <th className="py-1 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, idx) => {
                      const isWeightOrCustom =
                        ['kg', 'g', 'litre', 'ml'].includes(item.unit) ||
                        Boolean(item.subUnitLabel) ||
                        Boolean(item.isCustomPrice) ||
                        item.quantity < 1 ||
                        item.quantity % 1 !== 0;

                      // Strip any redundant appended weight in parentheses if already present in older invoice names
                      const displayName = item.name.replace(/\s*\([^)]*(g|gm|kg|ml|litre|L)\)\s*$/i, '');

                      return (
                        <tr key={idx} className="border-b border-slate-100">
                          <td className="py-1 pr-1 font-semibold text-slate-800">{displayName}</td>
                          <td className="py-1 text-center whitespace-nowrap font-medium text-slate-700">
                            {formatQuantityWithSubUnit(item.quantity, item.unit, item.subUnitLabel)}
                          </td>
                          <td className="py-1 text-right text-slate-600">
                            {isWeightOrCustom ? '—' : formatINR(item.sellingPrice)}
                          </td>
                          <td className="py-1 text-right font-black text-slate-900">{formatINR(item.total)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="my-2 border-b border-dashed border-slate-400" />

                {/* Calculation breakdown */}
                <div className="space-y-1 text-[11px] text-right">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>{formatINR(invoice.subtotal)}</span>
                  </div>
                  {invoice.discountAmount > 0 && (
                    <div className="flex justify-between text-green-700 font-semibold">
                      <span>Discount Saved:</span>
                      <span>-{formatINR(invoice.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-black border-t border-b border-slate-800 py-1 my-1">
                    <span>GRAND TOTAL:</span>
                    <span>{formatINR(invoice.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Payment Mode:</span>
                    <span className="uppercase font-bold">{invoice.paymentMethod}</span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Paid Amount:</span>
                    <span>{formatINR(invoice.paidAmount)}</span>
                  </div>
                  {invoice.udharAmount > 0 && (
                    <div className="flex justify-between text-red-600 font-bold bg-red-50 p-1 rounded">
                      <span>This Bill Udhar (इस बिल का):</span>
                      <span>+{formatINR(invoice.udharAmount)}</span>
                    </div>
                  )}
                  {(invoice.udharAmount > 0 || (invoice.previousUdhar !== undefined && invoice.previousUdhar > 0)) && (
                    <div className="border-t-2 border-red-200 pt-2 mt-1 space-y-1 bg-red-50/80 p-2 rounded-lg text-xs">
                      {(invoice.previousUdhar !== undefined ? invoice.previousUdhar : 0) > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Previous Udhar (पिछला उधार):</span>
                          <span>{formatINR(invoice.previousUdhar || 0)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-red-900 font-black border-t border-red-300 pt-0.5 text-[11px]">
                        <span>Total Due (कुल बकाया उधार):</span>
                        <span>
                          {formatINR(
                            invoice.totalOutstandingUdhar !== undefined
                              ? invoice.totalOutstandingUdhar
                              : (invoice.previousUdhar || 0) + invoice.udharAmount
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="my-2 border-b border-dashed border-slate-400" />

                <p className="text-[10px] text-slate-600 leading-tight">
                  {settings.receiptFooter || 'Thank you for shopping at Mohit Kirana!'}
                </p>
                {resolvedReceiptUpi.upiId && (
                  <p className="text-[9px] text-slate-500 mt-1">
                    Pay UPI: {resolvedReceiptUpi.upiId}
                  </p>
                )}
                {/* Store / Above ₹3 UPI QR Code on Bill */}
                <div className="my-2 pt-1 flex flex-col items-center justify-center text-center">
                  <div className="w-24 h-24 bg-white p-1 rounded-lg border border-slate-300 shadow-xs flex items-center justify-center">
                    <img
                      src={resolvedReceiptUpi.qrImage}
                      alt="UPI Payment QR"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <span className="text-[10px] font-black text-slate-800 mt-1 uppercase tracking-wider">
                    Scan &amp; Pay via UPI
                  </span>
                </div>

                {/* Customer Online Panel Link & QR on Thermal Slip */}
                {portalUrl && portalUsername && (
                  <div className="mt-2.5 pt-2 border-t border-dashed border-slate-400 text-left flex items-center gap-2 bg-slate-50 p-1.5 rounded">
                    {portalQrDataUrl && (
                      <img
                        src={portalQrDataUrl}
                        alt="Customer Portal QR"
                        className="w-14 h-14 bg-white p-0.5 border border-slate-300 rounded shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1 font-sans">
                      <p className="text-[10px] font-extrabold text-slate-900 leading-tight">
                        Apne Sabhi Bills &amp; Udhaar Dekhein:
                      </p>
                      <p className="text-[9px] text-blue-700 font-bold break-all leading-tight mt-0.5">
                        {portalDisplayUrl}
                      </p>
                      <p className="text-[9px] text-slate-700 mt-0.5">
                        ID: <strong>{portalUsername}</strong> • Pass: <strong>Last 4 Mob. Digits</strong>
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* A4 Tax Invoice Format */
              <div className="space-y-6">
                <div className="flex justify-between items-start border-b-2 border-kirana-700 pb-4">
                  <div>
                    <h1 className="text-2xl font-black text-kirana-800 tracking-tight">{settings.shopName}</h1>
                    <p className="text-xs text-slate-600 font-medium">{settings.tagline}</p>
                    <p className="text-xs text-slate-600 mt-1">{settings.address}</p>
                    <p className="text-xs text-slate-600">Contact: {settings.phone}</p>
                    {settings.gstin && <p className="text-xs text-slate-600 font-mono">GSTIN: {settings.gstin}</p>}
                  </div>
                  <div className="text-right">
                    <span className="inline-block px-3 py-1 bg-kirana-100 text-kirana-800 font-bold text-xs uppercase rounded">
                      Tax Invoice / Cash Memo
                    </span>
                    <p className="text-sm font-bold text-slate-900 mt-2 font-mono">{invoice.invoiceNumber}</p>
                    <p className="text-xs text-slate-500">Date: {formatDateTime(invoice.date)}</p>
                    {invoice.posTerminalName && (
                      <p className="text-[11px] font-bold text-kirana-700">Terminal: {invoice.posTerminalName}</p>
                    )}
                  </div>
                </div>

                {/* Customer Details Box */}
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-2 text-xs gap-4">
                  <div>
                    <p className="text-slate-400 font-medium">Billed To:</p>
                    <p className="font-bold text-slate-800 text-sm">
                      {invoice.walkInCustomerName ? `${invoice.walkInCustomerName} (Walk-in)` : (invoice.customerName || 'Walk-in Customer')}
                    </p>
                    {invoice.customerPhone && <p className="text-slate-600">Phone: {invoice.customerPhone}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-slate-400 font-medium">Payment Information:</p>
                    <p className="font-bold text-slate-800 uppercase">{invoice.paymentMethod}</p>
                    <p className="text-slate-600">Status: <span className="text-green-700 font-semibold capitalize">{invoice.status}</span></p>
                  </div>
                </div>

                {/* Items Table */}
                <table className="w-full text-left text-xs border border-slate-200 rounded-lg overflow-hidden">
                  <thead className="bg-slate-100 text-slate-700 font-bold">
                    <tr>
                      <th className="p-2 border-b">#</th>
                      <th className="p-2 border-b">Item Description</th>
                      <th className="p-2 border-b text-center">Qty / Unit</th>
                      <th className="p-2 border-b text-right">Unit Price</th>
                      <th className="p-2 border-b text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, index) => {
                      const isWeightOrCustom =
                        ['kg', 'g', 'litre', 'ml'].includes(item.unit) ||
                        Boolean(item.subUnitLabel) ||
                        Boolean(item.isCustomPrice) ||
                        item.quantity < 1 ||
                        item.quantity % 1 !== 0;

                      const displayName = item.name.replace(/\s*\([^)]*(g|gm|kg|ml|litre|L)\)\s*$/i, '');

                      return (
                        <tr key={index} className="border-b border-slate-100">
                          <td className="p-2 text-slate-400">{index + 1}</td>
                          <td className="p-2 font-medium text-slate-800">{displayName}</td>
                          <td className="p-2 text-center whitespace-nowrap font-medium text-slate-700">
                            {formatQuantityWithSubUnit(item.quantity, item.unit, item.subUnitLabel)}
                          </td>
                          <td className="p-2 text-right text-slate-600">
                            {isWeightOrCustom ? '—' : formatINR(item.sellingPrice)}
                          </td>
                          <td className="p-2 text-right font-bold text-slate-900">{formatINR(item.total)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Summary */}
                <div className="flex justify-end">
                  <div className="w-64 space-y-2 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal:</span>
                      <span>{formatINR(invoice.subtotal)}</span>
                    </div>
                    {invoice.discountAmount > 0 && (
                      <div className="flex justify-between text-green-700 font-semibold">
                        <span>Discount Saved:</span>
                        <span>-{formatINR(invoice.discountAmount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-black border-t-2 border-slate-800 pt-2 text-slate-900">
                      <span>Grand Total:</span>
                      <span>{formatINR(invoice.totalAmount)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Amount Paid:</span>
                      <span>{formatINR(invoice.paidAmount)}</span>
                    </div>
                    {invoice.udharAmount > 0 && (
                      <div className="flex justify-between text-red-600 font-bold bg-red-50 p-1.5 rounded">
                        <span>This Bill Udhar (इस बिल का उधार):</span>
                        <span>+{formatINR(invoice.udharAmount)}</span>
                    </div>
                  )}
                  {(invoice.udharAmount > 0 || (invoice.previousUdhar !== undefined && invoice.previousUdhar > 0)) && (
                    <div className="border-t-2 border-red-200 pt-2 mt-1 space-y-1 bg-red-50/80 p-2 rounded-lg text-xs">
                      {(invoice.previousUdhar !== undefined ? invoice.previousUdhar : 0) > 0 && (
                        <div className="flex justify-between text-slate-600">
                          <span>Previous Udhar (पिछला उधार):</span>
                          <span>{formatINR(invoice.previousUdhar || 0)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-red-900 font-black border-t border-red-300 pt-0.5 text-[11px]">
                        <span>Total Due (कुल बकाया उधार):</span>
                        <span>
                          {formatINR(
                            invoice.totalOutstandingUdhar !== undefined
                              ? invoice.totalOutstandingUdhar
                              : (invoice.previousUdhar || 0) + invoice.udharAmount
                          )}
                        </span>
                      </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-4 flex justify-between items-center text-[11px] text-slate-500">
                  <p>{settings.receiptFooter}</p>
                  <p className="italic">Authorized Signatory: {settings.shopName}</p>
                </div>

                {/* UPI QR Payment Box in A4 Tax Invoice */}
                <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-20 h-20 p-1 bg-white border border-slate-300 rounded-lg shrink-0 flex items-center justify-center">
                      <img
                        src={resolvedReceiptUpi.qrImage}
                        alt="UPI QR Code"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <p className="text-xs font-black text-slate-800">Scan &amp; Pay via PhonePe / Any UPI</p>
                      <p className="text-[11px] text-slate-600 font-mono">UPI ID: {resolvedReceiptUpi.upiId}</p>
                      <p className="text-[10px] text-slate-400">Accepted: PhonePe, GPay, Paytm, BHIM</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded">Digital Payment Ready</span>
                  </div>
                </div>

                {/* Customer Online Self-Service Portal Box in A4 Tax Invoice */}
                {portalUrl && portalUsername && (
                  <div className="border-t border-slate-200 pt-3 flex items-center justify-between gap-3 bg-emerald-50/50 p-3 rounded-lg">
                    <div className="flex items-center gap-3 min-w-0">
                      {portalQrDataUrl && (
                        <img
                          src={portalQrDataUrl}
                          alt="Customer Portal QR"
                          className="w-16 h-16 p-1 bg-white border border-emerald-200 rounded-lg shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-black text-emerald-950">
                          Customer Portal — View All Bills, History &amp; Pay Udhaar Online
                        </p>
                        <p className="text-[11px] font-mono text-blue-700 font-bold break-all mt-0.5">
                          {portalUrl}
                        </p>
                        <p className="text-[10px] text-slate-600 mt-0.5">
                          Username: <strong className="text-slate-900">{portalUsername}</strong> • Password: <strong className="text-slate-900">Mobile Last 4 Digits</strong>
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Free WhatsApp & SMS Sharing Footer (no-print) */}
        <div className="no-print p-5 bg-white border-t border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-emerald-50/60 p-3 rounded-xl border border-emerald-100">
            <div className="flex items-center gap-2 text-xs text-slate-700 w-full sm:w-auto">
              <Share2 className="w-4 h-4 text-kirana-600 shrink-0" />
              <span className="font-semibold">Customer Mobile:</span>
              <input
                type="tel"
                placeholder="10-digit mobile"
                value={customPhone || invoice.customerPhone || ''}
                onChange={(e) => setCustomPhone(e.target.value)}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded-md font-mono focus:ring-1 focus:ring-kirana-500 w-32"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                onClick={handleWhatsAppShare}
                title="Opens WhatsApp chat with pre-filled invoice message"
                className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all active:scale-95"
              >
                <MessageCircle className="w-4 h-4" />
                Send via WhatsApp
              </button>

              <button
                onClick={handleSmsShare}
                title="Opens device native SMS composer with pre-filled invoice message"
                className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-all active:scale-95"
              >
                <Smartphone className="w-4 h-4" />
                Send SMS
              </button>

              <button
                onClick={handleCopyMessage}
                title="Copy receipt text to clipboard"
                className="flex items-center gap-1.5 px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-medium transition-all"
              >
                {copied ? <Check className="w-4 h-4 text-green-700" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="flex items-start gap-1.5 text-[11px] text-slate-500">
            <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <p>
              Prepares receipt message directly on your device so you can tap send without third-party fees.
            </p>
          </div>
        </div>
      </div>

      <ReturnProductModal
        isOpen={isReturnModalOpen}
        onClose={() => setIsReturnModalOpen(false)}
        invoice={invoice}
        onSuccess={(updated) => {
          if (onInvoiceUpdated) onInvoiceUpdated(updated);
        }}
      />
    </div>
  );
};
