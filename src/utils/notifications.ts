import type { Invoice, Customer, StoreSettings, Purchase, Supplier } from '../types';
import { formatINR, formatDate, cleanIndianPhoneNumber, formatQuantityWithSubUnit } from './formatters';
import { generateCustomerPortalUsername, getCustomerPortalUrl } from './customerPortal';
import { resolveUpiPaymentDetails } from './upiQr';

function buildPortalFooterBlock(name?: string | null, phone?: string | null): string {
  const portalUrl = getCustomerPortalUrl(name, phone);
  const portalUsername = generateCustomerPortalUsername(name);
  if (!portalUrl || !portalUsername) return '';
  return `\n\n🌐 *View All Bills & Pay Udhar Online:*\n${portalUrl}\nUsername: *${portalUsername}* | Password: *Mobile last 4 digits*`;
}

export function buildReceiptMessage(invoice: Invoice, settings: StoreSettings): string {
  const customerName = invoice.customerName && invoice.customerName !== 'Walk-in Customer'
    ? invoice.customerName
    : 'Valued Customer';

  const itemsList = invoice.items
    .map((i) => {
      const cleanName = i.name.replace(/\s*\([^)]*(g|gm|kg|ml|litre|L)\)\s*$/i, '');
      const weightOrQty = formatQuantityWithSubUnit(i.quantity, i.unit, i.subUnitLabel);
      return `• ${cleanName} (${weightOrQty}) — ${formatINR(i.total)}`;
    })
    .join('\n');

  let balanceText = 'Balance: ₹0';
  if (invoice.udharAmount > 0) {
    const prevUdhar = invoice.previousUdhar || 0;
    const currentUdhar = invoice.udharAmount || 0;
    const totalUdhar = invoice.totalOutstandingUdhar !== undefined
      ? invoice.totalOutstandingUdhar
      : prevUdhar + currentUdhar;

    if (prevUdhar > 0 && currentUdhar > 0) {
      balanceText = `Previous Udhar (पिछला बकाया): ${formatINR(prevUdhar)}\nThis Bill Udhar (इस बिल का उधार): +${formatINR(currentUdhar)}\nTotal Udhar Due (कुल बकाया उधार): ${formatINR(totalUdhar)}`;
    } else {
      balanceText = `Total Udhar Due (कुल बकाया उधार): ${formatINR(totalUdhar)}`;
    }
  }

  let discountText = '';
  if (invoice.discountAmount > 0) {
    discountText = `\nDiscount Saved: ${formatINR(invoice.discountAmount)}`;
  }

  return `Namaste ${customerName}! Thank you for shopping at ${settings.shopName}.

Bill No: ${invoice.invoiceNumber}
Date: ${formatDate(invoice.date)}

Items:
${itemsList}
${discountText}
Total: ${formatINR(invoice.totalAmount)}
Payment: ${invoice.paymentMethod.toUpperCase()}
Paid: ${formatINR(invoice.paidAmount)}
${balanceText}

${settings.receiptFooter || 'Thank you for shopping with Mohit Kirana!'}
${settings.phone ? `Contact: ${settings.phone}` : ''}${buildPortalFooterBlock(invoice.walkInCustomerName || invoice.customerName, invoice.customerPhone)}`;
}

export function buildUdharReminderMessage(customer: Customer, settings: StoreSettings): string {
  const resolvedUpi = resolveUpiPaymentDetails(
    customer.outstandingUdhar,
    settings.upiId,
    settings.upiQrCode,
    settings.shopName
  );
  return `Namaste ${customer.name} ji,
This is a gentle payment reminder from ${settings.shopName}.

Your current outstanding Udhar balance is: ${formatINR(customer.outstandingUdhar)}.

You can pay in store with Cash or via UPI:
UPI ID: ${resolvedUpi.upiId} (${resolvedUpi.payeeName})

Contact us: ${settings.phone}
Thank you for your business!${buildPortalFooterBlock(customer.name, customer.phone)}`;
}

export function getWhatsAppClickUrl(phone: string, text: string): string {
  const cleanPhone = cleanIndianPhoneNumber(phone);
  const encodedText = encodeURIComponent(text);
  if (cleanPhone) {
    return `https://wa.me/${cleanPhone}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}

export function getSmsClickUrl(phone: string, text: string): string {
  const cleanPhone = cleanIndianPhoneNumber(phone);
  const encodedText = encodeURIComponent(text);
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const separator = isIOS ? '&' : '?';

  if (cleanPhone) {
    return `sms:${cleanPhone}${separator}body=${encodedText}`;
  }
  return `sms:${separator}body=${encodedText}`;
}


export interface UdharRepaymentReceiptInfo {
  customerName: string;
  phone: string;
  amountPaid: number;
  remainingBalance: number;
  paymentMethod?: string;
  date?: string;
  notes?: string;
}

export function buildUdharRepaymentMessage(
  info: UdharRepaymentReceiptInfo,
  settings: StoreSettings
): string {
  const isCleared = info.remainingBalance <= 0;
  const balanceNotice = isCleared
    ? '🎉 Badhaai ho! Aapka puraana sabhi udhaar chukta ho gaya hai (Current Due: ₹0). Dhanyawad!'
    : `Bacha Hua Udhaar (Remaining Balance): ${formatINR(info.remainingBalance)}`;

  const modeText = info.paymentMethod ? info.paymentMethod.toUpperCase() : 'CASH';

  return `Namaste ${info.customerName} ji!
Aapka udhaar bhugtan (Payment) safaltapoorvak prapt hua.

Dukan: ${settings.shopName}
Jama Rashi (Paid Amount): ${formatINR(info.amountPaid)}
Payment Mode: ${modeText}
Date: ${formatDate(info.date || new Date().toISOString())}
${info.notes ? `Remarks: ${info.notes}\n` : ''}----------------------------------------
${balanceNotice}
----------------------------------------

${settings.receiptFooter || 'Dhanyawad! Please visit again.'}
${settings.phone ? `Sampark: ${settings.phone}` : ''}${buildPortalFooterBlock(info.customerName, info.phone)}`;
}

export function buildCustomerPurchaseHistoryMessage(
  customer: Customer,
  invoices: Invoice[],
  settings: StoreSettings
): string {
  const completedInvoices = invoices.filter((i) => i.status === 'completed');
  const totalBills = completedInvoices.length;
  const totalSpend = completedInvoices.reduce((sum, i) => sum + i.totalAmount, 0);

  // Take the most recent up to 8 invoices for WhatsApp readability
  const recentInvoices = [...completedInvoices]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 8);

  const billsSummary = recentInvoices
    .map((inv, idx) => {
      const itemsBrief = inv.items
        .slice(0, 3)
        .map((it) => it.name.replace(/\s*\([^)]*(g|gm|kg|ml|litre|L)\)\s*$/i, ''))
        .join(', ');
      const moreItems = inv.items.length > 3 ? ` +${inv.items.length - 3} aur` : '';
      return `${idx + 1}. 📄 Bill #${inv.invoiceNumber} (${formatDate(inv.date)})\n   Rashi: ${formatINR(inv.totalAmount)} [${inv.paymentMethod.toUpperCase()}]\n   Saman: ${itemsBrief}${moreItems}`;
    })
    .join('\n\n');

  let udharLine = '';
  if ((customer.outstandingUdhar || 0) > 0) {
    udharLine = `\n⚠️ Baki Udhar (Pending Due): ${formatINR(customer.outstandingUdhar)}\n`;
  } else {
    udharLine = `\n✅ Baki Udhar: ₹0 (No Pending Due)\n`;
  }

  return `*Khareedari Vivaran (Purchase History)*\n` +
    `*${settings.shopName}*\n\n` +
    `Namaste *${customer.name}* ji! Aapki khareedari ka vivaran:\n\n` +
    `📊 *Kul Khareedari:* ${totalBills} Bills\n` +
    `💰 *Kul Rashi (Total Spend):* ${formatINR(totalSpend)}` +
    `${udharLine}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `*Recent Bills (Haal ki Khareedari):*\n\n` +
    `${billsSummary || 'Koi purana bill darj nahi hai.'}\n\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `${settings.receiptFooter || 'Dhanyawad! Please visit again.'}\n` +
    `${settings.phone ? `Sampark: ${settings.phone}` : ''}` +
    `${buildPortalFooterBlock(customer.name, customer.phone)}`;
}

export function buildCustomerPurchaseHistorySms(
  customer: Customer,
  invoices: Invoice[],
  settings: StoreSettings
): string {
  const completed = invoices.filter((i) => i.status === 'completed');
  const totalSpend = completed.reduce((sum, i) => sum + i.totalAmount, 0);
  const lastBill = completed[completed.length - 1];
  const lastBillText = lastBill ? `Last Bill #${lastBill.invoiceNumber}: ${formatINR(lastBill.totalAmount)} (${formatDate(lastBill.date)}). ` : '';

  return `Namaste ${customer.name} ji, from ${settings.shopName}: Total purchases: ${completed.length} bills, Total spent: ${formatINR(totalSpend)}. ${lastBillText}Current Udhar: ${formatINR(customer.outstandingUdhar || 0)}. Thank you for shopping with us!`;
}

export function buildStockInwardMessage(
  purchase: Purchase,
  supplier: Supplier | undefined,
  settings: StoreSettings
): string {
  const isPaid = purchase.paymentStatus === 'paid';
  const isPartial = purchase.paymentStatus === 'partial';
  const paidAmount = isPaid ? purchase.totalCost : (purchase.paidAmount || 0);
  const remainingDue = Math.max(0, purchase.totalCost - paidAmount);

  let statusText = '';
  if (isPaid) {
    statusText = `✅ PAID IN FULL (पूरा भुगतान हो चुका है)\n💰 Paid Amount: ${formatINR(paidAmount)}\n⚖️ Balance Due: ₹0`;
  } else if (isPartial) {
    statusText = `⚠️ PARTIALLY PAID (आंशिक भुगतान)\n💰 Paid Amount: ${formatINR(paidAmount)}\n⏳ Balance Remaining: ${formatINR(remainingDue)}`;
  } else {
    statusText = `⏳ PAYMENT PENDING / CREDIT (भुगतान बाकी है - उधारी)\n💰 Paid Amount: ₹0\n⏳ Balance Remaining (Due): ${formatINR(purchase.totalCost)}`;
  }

  const itemsList = purchase.items
    .map((item, idx) => {
      return `${idx + 1}. ${item.productName} — ${item.quantity} ${item.unit} @ ${formatINR(item.costPrice)} = ${formatINR(item.total)}`;
    })
    .join('\n');

  const supPhone = purchase.supplierPhone || supplier?.phone;

  return `*📦 Stock Inward Purchase Bill (माल आवक रसीद)*\n` +
    `*${settings.shopName}*\n\n` +
    `📄 *Invoice No:* ${purchase.purchaseInvoiceNo}\n` +
    `📅 *Date:* ${formatDate(purchase.date)}\n` +
    `🏢 *Supplier:* ${purchase.supplierName}${supPhone ? ` (${supPhone})` : ''}\n\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `*Items Received (प्राप्त माल):*\n` +
    `${itemsList}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `💵 *Total Bill Cost:* ${formatINR(purchase.totalCost)}\n\n` +
    `*Payment Status (भुगतान स्थिति):*\n` +
    `${statusText}\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `${purchase.notes ? `📝 Remarks: ${purchase.notes}\n` : ''}` +
    `Verified by: *${settings.shopName}*\n` +
    `${settings.phone ? `Contact: ${settings.phone}\n` : ''}`;
}
