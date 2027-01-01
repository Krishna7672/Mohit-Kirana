/**
 * Centralized UPI QR & ID resolver.
 * Payments strictly above ₹3 automatically route to the KRUSHNA SACHIN JAIN QR
 * across POS Billing, Customer Receipts, and the Customer Self-Service Portal.
 */

export const HIGH_AMOUNT_QR_THRESHOLD = 3;
export const HIGH_AMOUNT_UPI_ID = '7448085561@superyes';
export const HIGH_AMOUNT_PAYEE_NAME = 'KRUSHNA SACHIN JAIN';
export const HIGH_AMOUNT_QR_IMAGE = '/upi-qr-krushna.jpg';

export interface ResolvedUpiDetails {
  isHighAmount: boolean;
  upiId: string;
  qrImage: string;
  payeeName: string;
}

export function resolveUpiPaymentDetails(
  amount: number | undefined | null,
  defaultUpiId?: string,
  defaultQrImage?: string,
  defaultPayeeName?: string
): ResolvedUpiDetails {
  const numericAmt = Number(amount) || 0;
  if (numericAmt > HIGH_AMOUNT_QR_THRESHOLD) {
    return {
      isHighAmount: true,
      upiId: HIGH_AMOUNT_UPI_ID,
      qrImage: HIGH_AMOUNT_QR_IMAGE,
      payeeName: HIGH_AMOUNT_PAYEE_NAME,
    };
  }

  return {
    isHighAmount: false,
    upiId: (defaultUpiId || '').trim() || 'mohitkirana7600@ybl',
    qrImage: (defaultQrImage || '').trim() || '/upi-qr.png',
    payeeName: (defaultPayeeName || '').trim() || 'Mohit Kirana',
  };
}
