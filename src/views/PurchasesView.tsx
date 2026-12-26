import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { triggerBackgroundCloudSync } from '../db/supabaseSync';
import type { Supplier, Purchase, PurchaseItem, Product, StoreSettings, UnitType } from '../types';
import { formatINR, formatDate, formatDateTime } from '../utils/formatters';
import {
  buildStockInwardMessage,
  getWhatsAppClickUrl,
  getSmsClickUrl
} from '../utils/notifications';
import {
  Truck,
  Plus,
  Search,
  Building,
  Phone,
  FileText,
  DollarSign,
  Calendar,
  X,
  Trash2,
  CheckCircle2,
  Eye,
  AlertCircle,
  Share2,
  MessageCircle,
  Smartphone,
  Copy,
  Check,
  Printer,
  Filter,
  Clock,
  AlertTriangle,
  Package,
  Layers
} from 'lucide-react';

interface Props {
  settings: StoreSettings;
}

export const PurchasesView: React.FC<Props> = ({ settings }) => {
  const suppliers = useLiveQuery(() => db.suppliers.toArray()) || [];
  const purchases = useLiveQuery(() => db.purchases.reverse().toArray()) || [];
  const products = useLiveQuery(() => db.products.filter(p => !p.isArchived).toArray()) || [];

  const [activeTab, setActiveTab] = useState<'inward' | 'suppliers'>('inward');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'partial'>('all');

  // New Purchase (Stock Inward) Modal
  const [isNewInwardOpen, setIsNewInwardOpen] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | ''>('');
  const [purchaseInvoiceNo, setPurchaseInvoiceNo] = useState('');
  const [inwardItems, setInwardItems] = useState<PurchaseItem[]>([]);
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending' | 'partial'>('paid');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [inwardNotes, setInwardNotes] = useState('');

  // Selected item to add to inward list
  const [productSearch, setProductSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number | ''>('');
  const [itemQuantity, setItemQuantity] = useState('10');
  const [itemCost, setItemCost] = useState('');

  // Quick Add New Product Modal from within Stock Inward
  const [isQuickAddProductOpen, setIsQuickAddProductOpen] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState('Groceries');
  const [newProdUnit, setNewProdUnit] = useState<UnitType>('packet');
  const [newProdCost, setNewProdCost] = useState('');
  const [newProdSelling, setNewProdSelling] = useState('');
  const [newProdMinStock, setNewProdMinStock] = useState('5');

  // Supplier Add/Edit Modal
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false);
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supGstin, setSupGstin] = useState('');

  // View Purchase Modal & Bill Message state
  const [viewingPurchase, setViewingPurchase] = useState<Purchase | null>(null);
  const [copied, setCopied] = useState(false);
  const [isRecordPaymentOpen, setIsRecordPaymentOpen] = useState(false);
  const [paymentAmountInput, setPaymentAmountInput] = useState('');

  // Filtered purchases based on search and status
  const filteredPurchases = useMemo(() => {
    return purchases.filter((pur) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        pur.purchaseInvoiceNo.toLowerCase().includes(q) ||
        pur.supplierName.toLowerCase().includes(q) ||
        (pur.supplierPhone && pur.supplierPhone.includes(q)) ||
        pur.items.some((it) => it.productName.toLowerCase().includes(q));

      const matchesStatus =
        statusFilter === 'all' || pur.paymentStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [purchases, searchQuery, statusFilter]);

  // Filtered suppliers (sorted A -> Z alphabetically)
  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = !q
      ? suppliers
      : suppliers.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            (s.phone && s.phone.includes(q)) ||
            (s.address && s.address.toLowerCase().includes(q))
        );
    return [...list].sort((a, b) =>
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true })
    );
  }, [suppliers, searchQuery]);

  // Overall Financial Statistics
  const stats = useMemo(() => {
    let totalPurchasesAmt = 0;
    let totalPaidAmt = 0;
    let totalPendingAmt = 0;

    purchases.forEach((p) => {
      totalPurchasesAmt += p.totalCost || 0;
      const paid = p.paymentStatus === 'paid' ? p.totalCost : (p.paidAmount || 0);
      totalPaidAmt += paid;
      totalPendingAmt += Math.max(0, (p.totalCost || 0) - paid);
    });

    return {
      totalPurchasesAmt: Math.round(totalPurchasesAmt * 100) / 100,
      totalPaidAmt: Math.round(totalPaidAmt * 100) / 100,
      totalPendingAmt: Math.round(totalPendingAmt * 100) / 100,
      totalBills: purchases.length,
    };
  }, [purchases]);

  // Filtered products list for product search dropdown (always A -> Z alphabetical)
  const filteredProducts = useMemo(() => {
    const q = productSearch.toLowerCase().trim();
    const list = !q
      ? products
      : products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.barcode && p.barcode.includes(q)) ||
            (p.sku && p.sku.toLowerCase().includes(q))
        );
    return [...list].sort((a, b) =>
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true })
    );
  }, [products, productSearch]);

  // Add Item to current inward bill (merges duplicate product rows cleanly)
  const handleAddItemToInward = () => {
    if (!selectedProductId) return;
    const prod = products.find((p) => p.id === Number(selectedProductId));
    if (!prod) return;

    const qty = parseFloat(itemQuantity);
    const parsedCost = parseFloat(itemCost);
    const cost = !isNaN(parsedCost) && parsedCost >= 0 ? parsedCost : prod.purchasePrice;

    if (isNaN(qty) || qty <= 0) {
      alert('Please enter a valid quantity.');
      return;
    }

    const roundedQty = Math.round(qty * 1000) / 1000;
    const roundedCost = Math.round(cost * 100) / 100;

    setInwardItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.productId === prod.id);
      if (existingIdx > -1) {
        const updated = [...prev];
        const prevItem = updated[existingIdx];
        const combinedQty = Math.round((prevItem.quantity + roundedQty) * 1000) / 1000;
        updated[existingIdx] = {
          ...prevItem,
          quantity: combinedQty,
          costPrice: roundedCost,
          total: Math.round(combinedQty * roundedCost * 100) / 100,
        };
        return updated;
      }
      return [
        ...prev,
        {
          productId: prod.id!,
          productName: prod.name,
          unit: prod.unit,
          quantity: roundedQty,
          costPrice: roundedCost,
          total: Math.round(roundedQty * roundedCost * 100) / 100,
        },
      ];
    });

    setSelectedProductId('');
    setItemQuantity('10');
    setItemCost('');
    setProductSearch('');
  };

  const handleUpdateInwardItem = (index: number, newQty: number, newCost: number) => {
    setInwardItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const safeQty = Math.max(0.001, Math.round((isNaN(newQty) ? item.quantity : newQty) * 1000) / 1000);
        const safeCost = Math.max(0, Math.round((isNaN(newCost) ? item.costPrice : newCost) * 100) / 100);
        return {
          ...item,
          quantity: safeQty,
          costPrice: safeCost,
          total: Math.round(safeQty * safeCost * 100) / 100,
        };
      })
    );
  };

  const handleRemoveItem = (index: number) => {
    setInwardItems((prev) => prev.filter((_, i) => i !== index));
  };

  const inwardTotalCost = useMemo(() => {
    return Math.round(inwardItems.reduce((sum, item) => sum + item.total, 0) * 100) / 100;
  }, [inwardItems]);

  // Quick Add New Product
  const handleQuickAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProdName.trim()) {
      alert('Product name is required.');
      return;
    }

    const cost = Math.max(0, parseFloat(newProdCost) || 0);
    const selling = Math.max(0, parseFloat(newProdSelling) || (cost > 0 ? Math.round(cost * 1.15) : 0));
    const minStock = Math.max(0, parseFloat(newProdMinStock) || 5);

    const newProduct: Omit<Product, 'id'> = {
      name: newProdName.trim(),
      category: newProdCategory.trim() || 'Groceries',
      brand: '',
      sku: `SKU-${Date.now().toString().slice(-6)}`,
      barcode: '',
      unit: newProdUnit,
      purchasePrice: cost,
      sellingPrice: selling,
      stockQuantity: 0,
      minStockThreshold: minStock,
      isArchived: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const newId = await db.products.add(newProduct as Product);
    setSelectedProductId(Number(newId));
    setItemCost(cost.toString());
    setItemQuantity('10');
    setIsQuickAddProductOpen(false);
    triggerBackgroundCloudSync();

    // Reset quick form
    setNewProdName('');
    setNewProdCategory('Groceries');
    setNewProdCost('');
    setNewProdSelling('');
    setNewProdMinStock('5');
  };

  // Complete Stock Inward
  const handleSaveStockInward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierId) {
      alert('Please select a supplier.');
      return;
    }
    if (inwardItems.length === 0) {
      alert('Please add at least one item to inward stock.');
      return;
    }

    const supplier = suppliers.find((s) => s.id === Number(selectedSupplierId));
    if (!supplier) return;

    const now = new Date().toISOString();
    const invoiceNum = purchaseInvoiceNo.trim() || `PUR-${Date.now().toString().slice(-6)}`;
    const finalPaid =
      paymentStatus === 'paid'
        ? inwardTotalCost
        : paymentStatus === 'pending'
        ? 0
        : Math.round(Math.min(inwardTotalCost, Math.max(0, parseFloat(paidAmount) || 0)) * 100) / 100;

    if (paymentStatus === 'partial' && (isNaN(parseFloat(paidAmount)) || parseFloat(paidAmount) <= 0)) {
      alert('Please enter the partial amount paid now (greater than ₹0), or choose Payment Pending.');
      return;
    }

    let createdPurchaseId: number | null = null;

    // Atomic transaction: add purchase, update product stock, update supplier balance, record stock movement
    await db.transaction('rw', [
      db.purchases,
      db.products,
      db.stockMovements,
      db.suppliers,
    ], async () => {
      // 1. Add Purchase record
      const newPurchase: Purchase = {
        supplierId: supplier.id!,
        supplierName: supplier.name,
        supplierPhone: supplier.phone || '',
        purchaseInvoiceNo: invoiceNum,
        date: now,
        items: inwardItems,
        totalCost: inwardTotalCost,
        paymentStatus,
        paidAmount: finalPaid,
        notes: inwardNotes.trim(),
      };

      const pId = await db.purchases.add(newPurchase);
      createdPurchaseId = Number(pId);
      newPurchase.id = createdPurchaseId;

      // 2. Increment product inventory stocks & audit trail
      for (const item of inwardItems) {
        const prod = await db.products.get(item.productId);
        if (prod) {
          const newQty = Math.round((prod.stockQuantity + item.quantity) * 1000) / 1000;
          await db.products.update(prod.id!, {
            stockQuantity: newQty,
            purchasePrice: item.costPrice > 0 ? item.costPrice : prod.purchasePrice,
            updatedAt: now,
          });

          await db.stockMovements.add({
            productId: prod.id!,
            productName: prod.name,
            type: 'purchase',
            quantityChange: item.quantity,
            quantityAfter: newQty,
            referenceId: invoiceNum,
            reason: `Stock Inward from ${supplier.name} (Bill #${invoiceNum})`,
            date: now,
          });
        }
      }

      // 3. Update supplier total purchases & pending balance
      const pendingAdded = Math.max(0, Math.round((inwardTotalCost - finalPaid) * 100) / 100);
      await db.suppliers.update(supplier.id!, {
        totalPurchases: Math.round(((supplier.totalPurchases || 0) + inwardTotalCost) * 100) / 100,
        pendingBalance: Math.round(((supplier.pendingBalance || 0) + pendingAdded) * 100) / 100,
        updatedAt: now,
      });

      // Automatically open view modal with bill message
      setViewingPurchase(newPurchase);
    });

    // Reset Form cleanly
    setIsNewInwardOpen(false);
    setSelectedSupplierId('');
    setPurchaseInvoiceNo('');
    setInwardItems([]);
    setPaymentStatus('paid');
    setPaidAmount('');
    setInwardNotes('');
    setProductSearch('');
    triggerBackgroundCloudSync();
  };

  // Add Supplier
  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) {
      alert('Supplier name is required');
      return;
    }

    const newSup: Omit<Supplier, 'id'> = {
      name: supName.trim(),
      phone: supPhone.trim(),
      address: supAddress.trim(),
      gstin: supGstin.trim(),
      totalPurchases: 0,
      pendingBalance: 0,
      createdAt: new Date().toISOString(),
    };

    await db.suppliers.add(newSup as Supplier);
    setIsSupplierModalOpen(false);
    setSupName('');
    setSupPhone('');
    setSupAddress('');
    setSupGstin('');
    triggerBackgroundCloudSync();
  };

  // Record / Update Payment on a Pending or Partial Purchase Bill
  const handleRecordPaymentOnBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingPurchase || !viewingPurchase.id) return;

    const payNow = parseFloat(paymentAmountInput);
    if (isNaN(payNow) || payNow <= 0) {
      alert('Please enter a valid payment amount.');
      return;
    }

    const currentPaid = viewingPurchase.paymentStatus === 'paid'
      ? viewingPurchase.totalCost
      : (viewingPurchase.paidAmount || 0);

    const remainingDue = Math.max(0, viewingPurchase.totalCost - currentPaid);
    const actualPayment = Math.round(Math.min(payNow, remainingDue) * 100) / 100;

    const newPaidTotal = Math.round((currentPaid + actualPayment) * 100) / 100;
    const newStatus: 'paid' | 'partial' = newPaidTotal >= viewingPurchase.totalCost - 0.01 ? 'paid' : 'partial';

    const paymentNow = new Date().toISOString();
    await db.transaction('rw', [db.purchases, db.suppliers], async () => {
      await db.purchases.update(viewingPurchase.id!, {
        paidAmount: newPaidTotal,
        paymentStatus: newStatus,
        updatedAt: paymentNow,
      });

      const sup = await db.suppliers.get(viewingPurchase.supplierId);
      if (sup) {
        await db.suppliers.update(sup.id!, {
          pendingBalance: Math.max(0, Math.round(((sup.pendingBalance || 0) - actualPayment) * 100) / 100),
          updatedAt: paymentNow,
        });
      }
    });

    // Update local state for viewing
    const updated: Purchase = {
      ...viewingPurchase,
      paidAmount: newPaidTotal,
      paymentStatus: newStatus,
    };
    setViewingPurchase(updated);
    setIsRecordPaymentOpen(false);
    setPaymentAmountInput('');
    triggerBackgroundCloudSync();
  };

  // Build the live shareable bill message for viewingPurchase
  const activeBillMessage = useMemo(() => {
    if (!viewingPurchase) return '';
    const sup = suppliers.find((s) => s.id === viewingPurchase.supplierId);
    return buildStockInwardMessage(viewingPurchase, sup, settings);
  }, [viewingPurchase, suppliers, settings]);

  const handleCopyMessage = () => {
    if (!activeBillMessage) return;
    navigator.clipboard.writeText(activeBillMessage);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleWhatsAppShare = () => {
    if (!viewingPurchase) return;
    const sup = suppliers.find((s) => s.id === viewingPurchase.supplierId);
    const phone = viewingPurchase.supplierPhone || sup?.phone || '';
    const url = getWhatsAppClickUrl(phone, activeBillMessage);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSmsShare = () => {
    if (!viewingPurchase) return;
    const sup = suppliers.find((s) => s.id === viewingPurchase.supplierId);
    const phone = viewingPurchase.supplierPhone || sup?.phone || '';
    const url = getSmsClickUrl(phone, activeBillMessage);
    window.location.href = url;
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-8">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Truck className="w-6 h-6 text-kirana-600" />
            Stock Inward &amp; Supplier Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Record wholesale purchases, update inventory stock quantities automatically, track paid / pending status, and share bill messages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('nav-tab-change', { detail: 'request-stock' }))}
            className="flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            <FileText className="w-4 h-4 text-amber-600" />
            <span>Request Stock List</span>
          </button>

          <button
            onClick={() => setIsSupplierModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            <Building className="w-4 h-4 text-slate-500" />
            <span>Add Supplier</span>
          </button>

          <button
            onClick={() => setIsNewInwardOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-kirana-700 hover:bg-kirana-800 text-white rounded-xl text-xs font-bold shadow-md shadow-kirana-700/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Stock Inward</span>
          </button>
        </div>
      </div>

      {/* Summary Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
            <span>Total Inward Bills</span>
            <FileText className="w-4 h-4 text-kirana-600" />
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
            {stats.totalBills}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Purchases recorded</div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
            <span>Total Purchases</span>
            <Truck className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
            {formatINR(stats.totalPurchasesAmt)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Wholesale inventory value</div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
            <span>Total Paid Amount</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {formatINR(stats.totalPaidAmt)}
          </div>
          <div className="text-[10px] text-emerald-600/80 mt-0.5">Settled to suppliers</div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold">
            <span>Supplier Credit Due</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1">
            {formatINR(stats.totalPendingAmt)}
          </div>
          <div className="text-[10px] text-rose-500/80 mt-0.5">Payment pending</div>
        </div>
      </div>

      {/* Tabs and Search / Filter Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
        <div className="flex items-center gap-2 text-xs font-bold">
          <button
            onClick={() => setActiveTab('inward')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeTab === 'inward'
                ? 'bg-kirana-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Purchase Bills ({purchases.length})
          </button>
          <button
            onClick={() => setActiveTab('suppliers')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer ${
              activeTab === 'suppliers'
                ? 'bg-kirana-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Suppliers Directory ({suppliers.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Search Box */}
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={activeTab === 'inward' ? 'Search bill #, supplier, item...' : 'Search supplier name, phone...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-kirana-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Payment Status Filter (for Inward tab) */}
          {activeTab === 'inward' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 font-semibold focus:outline-hidden cursor-pointer"
            >
              <option value="all">All Status</option>
              <option value="paid">✅ Paid</option>
              <option value="pending">⏳ Pending (Credit)</option>
              <option value="partial">⚠️ Partial</option>
            </select>
          )}
        </div>
      </div>

      {/* Inward Purchases Tab */}
      {activeTab === 'inward' && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            {filteredPurchases.length === 0 ? (
              <div className="py-16 text-center text-slate-400 text-xs space-y-2">
                <Truck className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                <p>No stock purchases match your search or filter.</p>
                <button
                  onClick={() => setIsNewInwardOpen(true)}
                  className="px-4 py-2 bg-kirana-700 hover:bg-kirana-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm mt-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Stock Inward</span>
                </button>
              </div>
            ) : (
              <div>
                {/* Mobile Cards Stream */}
                <div className="md:hidden space-y-2.5 p-2 bg-[#faf8ff] dark:bg-slate-900">
                  {filteredPurchases.map((pur) => {
                    const isPaid = pur.paymentStatus === 'paid';
                    const isPartial = pur.paymentStatus === 'partial';
                    const paid = isPaid ? pur.totalCost : (pur.paidAmount || 0);
                    const due = Math.max(0, pur.totalCost - paid);

                    return (
                      <div key={pur.id} className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#eaedff] dark:border-slate-700/60 shadow-xs space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#6cf8bb]/40 text-[#006c49] flex items-center justify-center shrink-0 font-bold">
                              <span className="material-symbols-outlined text-[20px]">local_shipping</span>
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">#{pur.purchaseInvoiceNo}</span>
                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase ${isPaid ? 'bg-emerald-100 text-emerald-800' : isPartial ? 'bg-orange-100 text-orange-800' : 'bg-rose-100 text-rose-800'}`}>
                                  {isPaid ? 'Paid' : isPartial ? 'Partial' : 'Credit Due'}
                                </span>
                              </div>
                              <h4 className="font-bold text-xs text-[#003820] dark:text-emerald-400 mt-0.5 truncate">{pur.supplierName}</h4>
                              <p className="text-[10px] text-slate-400 font-mono">{formatDate(pur.date)} • {pur.items.length} items</p>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono text-sm font-black text-[#003820] dark:text-emerald-400">{formatINR(pur.totalCost)}</span>
                            {due > 0 && <span className="block text-[10px] text-rose-600 font-bold">Due: {formatINR(due)}</span>}
                          </div>
                        </div>
                        <div className="pt-2 border-t border-dashed border-slate-100 dark:border-slate-700/60 flex items-center justify-between text-xs">
                          <span className="text-[10px] text-slate-400 truncate max-w-[200px]">
                            {pur.items.map((i) => i.productName).join(', ')}
                          </span>
                          <button
                            onClick={() => {
                              setViewingPurchase(pur);
                              setIsRecordPaymentOpen(false);
                            }}
                            className="px-3 py-1 bg-[#eaedff] hover:bg-[#dae2fd] text-[#003820] font-bold text-[11px] rounded-full active:scale-95 transition"
                          >
                            View &amp; Bill Message
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block">
                  <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-100 dark:border-slate-700">
                  <tr>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4">Items Received</th>
                    <th className="py-3 px-4">Payment Status</th>
                    <th className="py-3 px-4 text-right">Total Cost</th>
                    <th className="py-3 px-4 text-right">Paid / Balance</th>
                    <th className="py-3 px-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {filteredPurchases.map((pur) => {
                    const isPaid = pur.paymentStatus === 'paid';
                    const isPartial = pur.paymentStatus === 'partial';
                    const paid = isPaid ? pur.totalCost : (pur.paidAmount || 0);
                    const due = Math.max(0, pur.totalCost - paid);

                    return (
                      <tr
                        key={pur.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                          {pur.purchaseInvoiceNo}
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {formatDate(pur.date)}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-800 dark:text-slate-200">
                          <div>{pur.supplierName}</div>
                          {pur.supplierPhone && (
                            <span className="text-[10px] text-slate-400 font-mono font-normal">
                              {pur.supplierPhone}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {pur.items.length} items
                          </span>
                          <span className="text-[10px] text-slate-400 block truncate max-w-[150px]">
                            {pur.items.map((i) => i.productName).join(', ')}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold text-[10px] uppercase shadow-2xs ${
                              isPaid
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : isPartial
                                ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {isPaid ? <CheckCircle2 className="w-3 h-3" /> : isPartial ? <Clock className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                            <span>{isPaid ? 'Paid' : isPartial ? 'Partial' : 'Pending'}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-black text-slate-900 dark:text-white">
                          {formatINR(pur.totalCost)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                            Paid: {formatINR(paid)}
                          </div>
                          {due > 0 && (
                            <div className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                              Due: {formatINR(due)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => {
                              setViewingPurchase(pur);
                              setIsRecordPaymentOpen(false);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-kirana-50 hover:bg-kirana-100 dark:bg-kirana-950/60 dark:hover:bg-kirana-900/60 text-kirana-700 dark:text-kirana-300 rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
                            title="View Inward Bill & Share Message"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View &amp; Bill Message</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                </table>
              </div>
            </div>
          )}
          </div>
        </div>
      )}

      {/* Suppliers Directory Tab */}
      {activeTab === 'suppliers' && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          {filteredSuppliers.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs">
              No suppliers match your search. Click &ldquo;Add Supplier&rdquo; to register wholesale distributors.
            </div>
          ) : (
            <div>
              {/* Mobile Cards Stream for Suppliers */}
              <div className="md:hidden space-y-2.5 p-2 bg-[#faf8ff] dark:bg-slate-900">
                {filteredSuppliers.map((sup) => (
                  <div
                    key={sup.id}
                    className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#eaedff] dark:border-slate-700/60 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-[#003820] dark:text-white truncate">
                          {sup.name}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {sup.address || 'Wholesale Distributor'}
                          {sup.gstin ? ` • GSTIN: ${sup.gstin}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[10px] text-slate-400 block">Pending Due</span>
                        {(sup.pendingBalance || 0) > 0 ? (
                          <span className="font-mono text-xs font-black text-rose-600 dark:text-rose-400">
                            {formatINR(sup.pendingBalance)}
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            ₹0 (Cleared)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-dashed border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Total Bills: <strong className="text-slate-800 dark:text-white">{formatINR(sup.totalPurchases || 0)}</strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {sup.phone && (
                          <>
                            <a
                              href={`tel:${sup.phone}`}
                              className="px-2.5 py-1 rounded-full bg-[#eaedff] dark:bg-slate-700 text-[#003820] dark:text-slate-200 font-bold text-[11px] flex items-center gap-1"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Call</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                const msg = `Namaste ${sup.name} ji, this is from ${settings.shopName}.`;
                                window.open(getWhatsAppClickUrl(sup.phone, msg), '_blank', 'noopener,noreferrer');
                              }}
                              className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>WhatsApp</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View for Suppliers */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-100 dark:border-slate-700">
                    <tr>
                      <th className="py-3 px-4">Supplier Name</th>
                      <th className="py-3 px-4">Contact Phone</th>
                      <th className="py-3 px-4">Address / Godown</th>
                      <th className="py-3 px-4">GSTIN</th>
                      <th className="py-3 px-4 text-right">Lifetime Purchases</th>
                      <th className="py-3 px-4 text-right">Pending Balance (उधारी)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {filteredSuppliers.map((sup) => (
                      <tr
                        key={sup.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors"
                      >
                        <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                          {sup.name}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                          {sup.phone ? (
                            <a
                              href={`tel:${sup.phone}`}
                              className="text-kirana-600 dark:text-kirana-400 hover:underline flex items-center gap-1"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{sup.phone}</span>
                            </a>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500 max-w-[200px] truncate">
                          {sup.address || '—'}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 text-[10px]">
                          {sup.gstin || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                          {formatINR(sup.totalPurchases || 0)}
                        </td>
                        <td className="py-3 px-4 text-right font-black">
                          {(sup.pendingBalance || 0) > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded">
                              {formatINR(sup.pendingBalance)}
                            </span>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              ₹0 (Cleared)
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* New Stock Inward Modal */}
      {isNewInwardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full my-8 overflow-hidden border border-slate-200 dark:border-slate-700 flex flex-col max-h-[90vh] text-xs">
            <div className="p-4 border-b border-slate-100 dark:border-slate-700 bg-kirana-50 dark:bg-kirana-950/40 flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Truck className="w-4 h-4 text-kirana-700 dark:text-kirana-400" />
                <span>Record Stock Inward (Wholesale Purchase / माल आवक)</span>
              </h3>
              <button
                onClick={() => setIsNewInwardOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStockInward} className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Supplier *</label>
                    <button
                      type="button"
                      onClick={() => setIsSupplierModalOpen(true)}
                      className="text-[10px] text-kirana-600 dark:text-kirana-400 font-bold hover:underline"
                    >
                      + New Supplier
                    </button>
                  </div>
                    <select
                      required
                      value={selectedSupplierId}
                      onChange={(e) => setSelectedSupplierId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold"
                    >
                      <option value="">Select Supplier...</option>
                      {[...suppliers]
                        .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} {s.phone ? `(${s.phone})` : ''}
                          </option>
                        ))}
                    </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    Supplier Invoice / Bill No
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. INV-9842"
                    value={purchaseInvoiceNo}
                    onChange={(e) => setPurchaseInvoiceNo(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
              </div>

              {/* Add Items to Inward Subform */}
              <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-kirana-600" />
                    <span>Select &amp; Add Products Received:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsQuickAddProductOpen(true)}
                    className="px-2.5 py-1 bg-kirana-100 hover:bg-kirana-200 dark:bg-kirana-900/80 dark:hover:bg-kirana-800 text-kirana-800 dark:text-kirana-200 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Quick Add New Item</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-6 space-y-1">
                    <input
                      type="text"
                      placeholder="Type to filter product name / barcode..."
                      value={productSearch}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProductSearch(val);
                        const q = val.toLowerCase().trim();
                        if (q) {
                          const exactBarcode = products.find((p) => p.barcode === val.trim());
                          if (exactBarcode?.id) {
                            setSelectedProductId(exactBarcode.id);
                            setItemCost(exactBarcode.purchasePrice.toString());
                          }
                        }
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-[11px]"
                    />
                    <select
                      value={selectedProductId}
                      onChange={(e) => {
                        const id = e.target.value ? Number(e.target.value) : '';
                        setSelectedProductId(id);
                        if (id) {
                          const p = products.find((pr) => pr.id === id);
                          if (p) setItemCost(p.purchasePrice.toString());
                        }
                      }}
                      className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                    >
                      <option value="">Choose item ({filteredProducts.length} items, A–Z)...</option>
                      {filteredProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.unit}) — Stock: {p.stockQuantity}
                        </option>
                      ))}
                    </select>
                    {productSearch.trim() && filteredProducts.length > 0 && (
                      <div className="max-h-28 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 divide-y divide-slate-100 dark:divide-slate-700">
                        {filteredProducts.slice(0, 6).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSelectedProductId(p.id!);
                              setItemCost(p.purchasePrice.toString());
                              setProductSearch('');
                            }}
                            className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center justify-between hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer ${
                              selectedProductId === p.id ? 'bg-emerald-50 dark:bg-emerald-950/60 font-bold' : ''
                            }`}
                          >
                            <span className="truncate font-semibold text-slate-800 dark:text-white">{p.name}</span>
                            <span className="text-[10px] text-slate-400 shrink-0 ml-2">Stock: {p.stockQuantity} {p.unit}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[10px] font-semibold text-slate-500 block">Quantity Received</label>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      placeholder="Qty"
                      value={itemQuantity}
                      onChange={(e) => setItemQuantity(e.target.value)}
                      className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 font-bold"
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[10px] font-semibold text-slate-500 block">Purchase Cost (₹)</label>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        step="any"
                        placeholder="Cost (₹)"
                        value={itemCost}
                        onChange={(e) => setItemCost(e.target.value)}
                        className="w-full px-2.5 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 font-mono font-bold"
                      />
                      <button
                        type="button"
                        onClick={handleAddItemToInward}
                        disabled={!selectedProductId}
                        className="px-3.5 py-2 bg-kirana-700 hover:bg-kirana-800 text-white rounded-xl font-bold disabled:opacity-50 transition-all cursor-pointer shadow-xs"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Added Items List */}
              <div className="space-y-1.5">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">
                  Items in this Inward ({inwardItems.length})
                </span>
                {inwardItems.length === 0 ? (
                  <p className="text-slate-400 py-4 text-center italic bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                    No items added yet. Select a product and click &ldquo;Add&rdquo;.
                  </p>
                ) : (
                  <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-700">
                    {inwardItems.map((item, idx) => (
                      <div key={item.productId} className="p-3 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-800">
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-slate-800 dark:text-white block truncate">
                            {item.productName}
                          </span>
                          <div className="flex items-center gap-1.5 mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                            <input
                              type="number"
                              step="any"
                              min="0.001"
                              value={item.quantity}
                              onChange={(e) => handleUpdateInwardItem(idx, parseFloat(e.target.value), item.costPrice)}
                              className="w-16 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-bold text-slate-800 dark:text-white text-[11px]"
                              title="Edit quantity"
                            />
                            <span>{item.unit} × ₹</span>
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.costPrice}
                              onChange={(e) => handleUpdateInwardItem(idx, item.quantity, parseFloat(e.target.value))}
                              className="w-20 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-mono font-bold text-slate-800 dark:text-white text-[11px]"
                              title="Edit cost per unit"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-black text-slate-900 dark:text-white">
                            {formatINR(item.total)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="text-red-500 hover:text-red-700 p-1.5 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Payment Details */}
              <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <span className="font-bold text-slate-800 dark:text-slate-200 block">
                  Payment Status &amp; Settlement (भुगतान स्थिति):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Payment Status *</label>
                    <select
                      value={paymentStatus}
                      onChange={(e) => setPaymentStatus(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-bold"
                    >
                      <option value="paid">✅ Fully Paid (पूरा भुगतान कर दिया)</option>
                      <option value="pending">⏳ Payment Pending (Supplier Credit / उधारी)</option>
                      <option value="partial">⚠️ Partially Paid (कुछ भुगतान, कुछ बाकी)</option>
                    </select>
                  </div>

                  {paymentStatus === 'partial' && (
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700 dark:text-slate-300">
                        Amount Paid Now (₹) *
                      </label>
                      <input
                        type="number"
                        max={inwardTotalCost}
                        placeholder="e.g. 5000"
                        value={paidAmount}
                        onChange={(e) => setPaidAmount(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                  )}

                  {paymentStatus === 'pending' && (
                    <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-amber-800 dark:text-amber-200 text-[11px] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                      <span>The full bill amount ({formatINR(inwardTotalCost)}) will be recorded as pending credit on the supplier.</span>
                    </div>
                  )}
                </div>

                <div className="space-y-1 pt-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Notes / Vehicle No / Delivery Remarks</label>
                  <input
                    type="text"
                    placeholder="e.g. Tempo UP-14-1234, Driver Suresh"
                    value={inwardNotes}
                    onChange={(e) => setInwardNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              {/* Total Summary */}
              <div className="flex items-center justify-between p-3 bg-kirana-50 dark:bg-kirana-950/40 rounded-xl border border-kirana-200 dark:border-kirana-900 font-black text-sm">
                <span>Total Inward Bill Amount:</span>
                <span className="text-kirana-800 dark:text-kirana-300 text-base">
                  {formatINR(inwardTotalCost)}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewInwardOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inwardItems.length === 0}
                  className="px-5 py-2.5 bg-kirana-700 hover:bg-kirana-800 disabled:opacity-50 text-white font-bold rounded-xl shadow-md cursor-pointer transition-all active:scale-98"
                >
                  Confirm Inward &amp; Update Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add New Product Modal */}
      {isQuickAddProductOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-700 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-extrabold text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-kirana-600" />
                <span>Quick Add Product to Inventory</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsQuickAddProductOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickAddProduct} className="space-y-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Product Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Fortune Sunflower Oil 1L"
                  value={newProdName}
                  onChange={(e) => setNewProdName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Category</label>
                  <input
                    type="text"
                    placeholder="Groceries, Spices..."
                    value={newProdCategory}
                    onChange={(e) => setNewProdCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Unit *</label>
                  <select
                    value={newProdUnit}
                    onChange={(e) => setNewProdUnit(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-semibold"
                  >
                    <option value="packet">Packet (pkt)</option>
                    <option value="kg">Kilogram (kg)</option>
                    <option value="g">Gram (g)</option>
                    <option value="litre">Litre (L)</option>
                    <option value="ml">Millilitre (ml)</option>
                    <option value="piece">Piece (pc)</option>
                    <option value="box">Box</option>
                    <option value="bottle">Bottle</option>
                    <option value="carton">Carton</option>
                    <option value="dozen">Dozen</option>
                    <option value="pack4">Pack of 4</option>
                    <option value="patti">Patti / लड़ी</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Wholesale Cost (₹) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="e.g. 110"
                    value={newProdCost}
                    onChange={(e) => setNewProdCost(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">Customer Selling (₹)</label>
                  <input
                    type="number"
                    step="any"
                    placeholder="e.g. 125"
                    value={newProdSelling}
                    onChange={(e) => setNewProdSelling(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-bold"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsQuickAddProductOpen(false)}
                  className="px-4 py-2 text-slate-600 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-kirana-700 text-white font-bold rounded-xl shadow-md"
                >
                  Save &amp; Select Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Modal */}
      {isSupplierModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-700 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Add New Supplier (आपूर्तिकर्ता)</h3>
              <button onClick={() => setIsSupplierModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} className="space-y-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Supplier / Firm Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Shree Ram Agro Traders"
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Contact Phone (Mobile / WhatsApp)</label>
                <input
                  type="tel"
                  placeholder="e.g. 9810012345"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Address / Wholesale Mandi</label>
                <input
                  type="text"
                  placeholder="e.g. Main Anaj Mandi, Shop #4"
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 dark:text-slate-300">GSTIN</label>
                <input
                  type="text"
                  placeholder="e.g. 07AAACD1234F1Z9"
                  value={supGstin}
                  onChange={(e) => setSupGstin(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-900 font-mono uppercase"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={() => setIsSupplierModalOpen(false)}
                  className="px-4 py-2 text-slate-600 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-kirana-700 text-white font-bold rounded-xl shadow-md cursor-pointer"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Inward Modal & Live Bill Message Sharing */}
      {viewingPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl max-w-lg w-full my-6 p-5 sm:p-6 border border-slate-200 dark:border-slate-700 space-y-4 text-xs">
            {/* Header */}
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-black text-slate-900 dark:text-white text-base">
                    Bill #{viewingPurchase.purchaseInvoiceNo}
                  </h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10px] uppercase ${
                      viewingPurchase.paymentStatus === 'paid'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : viewingPurchase.paymentStatus === 'partial'
                        ? 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {viewingPurchase.paymentStatus === 'paid' ? 'PAID' : viewingPurchase.paymentStatus === 'partial' ? 'PARTIAL' : 'PENDING'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Supplier: <strong>{viewingPurchase.supplierName}</strong> • {formatDateTime(viewingPurchase.date)}
                </p>
              </div>
              <button
                onClick={() => setViewingPurchase(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Inward Items Breakdown */}
            <div className="space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">
                Items Received ({viewingPurchase.items.length}):
              </span>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl p-2 bg-slate-50/50 dark:bg-slate-900/30">
                {viewingPurchase.items.map((it, idx) => (
                  <div key={idx} className="py-1.5 flex justify-between items-center text-xs">
                    <div>
                      <span className="font-bold text-slate-800 dark:text-white">{it.productName}</span>
                      <span className="text-[10px] text-slate-400 block">
                        {it.quantity} {it.unit} @ {formatINR(it.costPrice)}
                      </span>
                    </div>
                    <span className="font-black text-slate-900 dark:text-white">
                      {formatINR(it.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Financial Summary & Payment Breakdown */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex justify-between font-bold text-xs">
                <span>Total Bill Cost:</span>
                <span className="text-slate-900 dark:text-white font-black text-sm">
                  {formatINR(viewingPurchase.totalCost)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                <span>Amount Paid:</span>
                <span>
                  {formatINR(
                    viewingPurchase.paymentStatus === 'paid'
                      ? viewingPurchase.totalCost
                      : viewingPurchase.paidAmount || 0
                  )}
                </span>
              </div>
              <div className="flex justify-between text-xs font-bold border-t border-slate-200 dark:border-slate-700 pt-1.5">
                <span>Balance Due (बाकी उधारी):</span>
                <span className={
                  viewingPurchase.paymentStatus === 'paid'
                    ? 'text-emerald-600 dark:text-emerald-400 font-black'
                    : 'text-rose-600 dark:text-rose-400 font-black'
                }>
                  {viewingPurchase.paymentStatus === 'paid'
                    ? '₹0 (Paid)'
                    : formatINR(Math.max(0, viewingPurchase.totalCost - (viewingPurchase.paidAmount || 0)))}
                </span>
              </div>

              {/* Record Payment Action if bill is pending or partial */}
              {viewingPurchase.paymentStatus !== 'paid' && (
                <div className="pt-2">
                  {!isRecordPaymentOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        const due = Math.max(0, viewingPurchase.totalCost - (viewingPurchase.paidAmount || 0));
                        setPaymentAmountInput(due.toString());
                        setIsRecordPaymentOpen(true);
                      }}
                      className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>Record Payment to Supplier (भुगतान दर्ज करें)</span>
                    </button>
                  ) : (
                    <form onSubmit={handleRecordPaymentOnBill} className="p-2.5 bg-white dark:bg-slate-800 rounded-xl border border-emerald-300 dark:border-emerald-700 space-y-2">
                      <label className="text-[10px] font-bold text-slate-700 dark:text-slate-300 block">
                        Enter Amount Paid to {viewingPurchase.supplierName} (₹):
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          step="any"
                          required
                          max={Math.max(0, viewingPurchase.totalCost - (viewingPurchase.paidAmount || 0))}
                          value={paymentAmountInput}
                          onChange={(e) => setPaymentAmountInput(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold font-mono"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-bold text-xs cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsRecordPaymentOpen(false)}
                          className="px-2 py-1.5 text-slate-500 text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Bill Message Preview & 1-Tap Share Actions */}
            <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-700">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-xs">
                  <Share2 className="w-3.5 h-3.5 text-kirana-600" />
                  <span>Stock Inward Bill Message (WhatsApp / SMS):</span>
                </span>
                <span className="text-[10px] text-slate-400">Paid / Not Paid Details Included</span>
              </div>

              {/* Message Box */}
              <div className="p-3 bg-slate-100 dark:bg-slate-900 rounded-xl font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto select-all border border-slate-200 dark:border-slate-800">
                {activeBillMessage}
              </div>

              {/* Share Buttons */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="py-2.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={handleSmsShare}
                  className="py-2.5 px-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Send SMS</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="py-2.5 px-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded-xl font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied!' : 'Copy Text'}</span>
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setViewingPurchase(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
