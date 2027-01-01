export type UnitType = 'kg' | 'g' | 'litre' | 'ml' | 'packet' | 'piece' | 'dozen' | 'box' | 'bottle' | 'carton' | 'pack4' | 'patti';

export type PaymentMethod = 'cash' | 'upi' | 'split' | 'udhar';

export interface Product {
  id?: number;
  name: string;
  category: string;
  brand: string;
  sku: string;
  barcode: string;
  unit: UnitType;
  purchasePrice: number;
  sellingPrice: number;
  stockQuantity: number;
  minStockThreshold: number;
  packSize?: number;
  packPrice?: number;
  supplierId?: number;
  supplierName?: string;
  expiryDate?: string;
  isArchived: boolean;
  addedByTerminal?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id?: number;
  name: string;
  phone: string;
  address?: string;
  registrationDate: string;
  purchaseCount: number;
  totalSpending: number;
  lastPurchaseDate?: string;
  outstandingUdhar: number;
  advanceBalance?: number;
  communicationConsent: boolean;
  notes?: string;
  updatedAt: string;
}

export interface InvoiceItem {
  productId: number;
  name: string;
  unit: UnitType;
  quantity: number;
  purchasePrice: number;
  sellingPrice: number;
  discount: number;
  total: number;
  subUnitLabel?: string;
  isCustomPrice?: boolean;
  packSize?: number;
  packPrice?: number;
}

export interface Invoice {
  id?: number;
  invoiceNumber: string;
  date: string;
  customerId?: number | null;
  customerName: string;
  customerPhone: string;
  items: InvoiceItem[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  costAmount: number;
  profit: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  udharAmount: number;
  advanceUsed?: number;
  previousUdhar?: number;
  totalOutstandingUdhar?: number;
  status: 'completed' | 'refunded' | 'cancelled';
  notes?: string;
  posTerminalName?: string;
  walkInCustomerName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface UdharEntry {
  id?: number;
  customerId: number;
  customerName: string;
  customerPhone: string;
  invoiceId?: number;
  invoiceNumber?: string;
  type: 'credit_sale' | 'repayment' | 'adjustment';
  amount: number;
  balanceAfter: number;
  paymentMethod?: 'cash' | 'upi';
  notes?: string;
  date: string;
}

export interface CustomerPaymentRequest {
  id: number;
  customerId: number;
  customerName: string;
  customerPhone: string;
  portalUsername: string;
  requestType: 'advance' | 'udhar';
  paymentMode: 'upi' | 'cash';
  amount: number;
  utrRef: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
}

export interface StockMovement {
  id?: number;
  productId: number;
  productName: string;
  type: 'sale' | 'purchase' | 'manual_in' | 'manual_out' | 'refund_restock' | 'damage';
  quantityChange: number;
  quantityAfter: number;
  referenceId?: string;
  reason: string;
  posTerminalName?: string;
  date: string;
}

export interface Supplier {
  id?: number;
  name: string;
  phone: string;
  address?: string;
  gstin?: string;
  totalPurchases: number;
  pendingBalance: number;
  createdAt: string;
  updatedAt?: string;
}

export interface PurchaseItem {
  productId: number;
  productName: string;
  unit: UnitType;
  quantity: number;
  costPrice: number;
  total: number;
}

export interface Purchase {
  id?: number;
  supplierId: number;
  supplierName: string;
  supplierPhone?: string;
  purchaseInvoiceNo: string;
  date: string;
  items: PurchaseItem[];
  totalCost: number;
  paymentStatus: 'paid' | 'pending' | 'partial';
  paidAmount: number;
  notes?: string;
  updatedAt?: string;
}

export interface StoreSettings {
  id: string; // 'main'
  shopName: string;
  tagline: string;
  ownerName: string;
  phone: string;
  address: string;
  gstin: string;
  upiId: string;
  upiQrCode?: string;
  receiptFooter: string;
  thermalWidth: '58mm' | '80mm';
  ownerPin: string;
  pinEnabled: boolean;
  currencySymbol: string;
  geminiApiKey?: string;
  posTerminalName?: string; // e.g. 'POS-1', 'POS-2'
  forceMobileLayout?: boolean;
  lastBackupDate?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  supabaseEmail?: string;
  supabaseAutoSync?: boolean;
  lastSupabaseSync?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  unitPrice: number;
  discount: number;
  total: number;
  subUnitLabel?: string;
  isCustomPrice?: boolean;
  packSize?: number;
  packPrice?: number;
}
