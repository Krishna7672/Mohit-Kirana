import React, { useState, useMemo, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { Product, StoreSettings, Supplier } from '../types';
import { formatDate } from '../utils/formatters';
import { getSmsClickUrl, getWhatsAppClickUrl } from '../utils/notifications';
import { safeStorage } from '../utils/storage';
import {
  Check,
  ClipboardList,
  Copy,
  MessageCircle,
  Minus,
  PackagePlus,
  Plus,
  Printer,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';

interface Props {
  settings: StoreSettings;
}

interface RequestOrderItem {
  key: string;
  productId?: number;
  name: string;
  qty: number;
  unit: string;
  currentStock?: number;
}

const ORDER_UNITS = [
  'patti',
  'box',
  'carton',
  'packet',
  'dozen',
  'kg',
  'litre',
  'tin',
  'bag',
  'piece',
  'bottle',
  'pack4',
];

const DRAFT_STORAGE_KEY = 'mohit_kirana_stock_request_draft_v1';

interface SavedDraft {
  supplierId: string;
  customSupplierName: string;
  customPhone: string;
  deliveryNote: string;
  items: RequestOrderItem[];
}

function loadDraft(): SavedDraft {
  try {
    const raw = safeStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedDraft>;
      return {
        supplierId: parsed.supplierId || 'all',
        customSupplierName: parsed.customSupplierName || '',
        customPhone: parsed.customPhone || '',
        deliveryNote: parsed.deliveryNote ?? 'Kripya aaj shaam ya kal subah tak saman bhej dein.',
        items: Array.isArray(parsed.items) ? parsed.items : [],
      };
    }
  } catch {
    // ignore corrupted draft
  }
  return {
    supplierId: 'all',
    customSupplierName: '',
    customPhone: '',
    deliveryNote: 'Kripya aaj shaam ya kal subah tak saman bhej dein.',
    items: [],
  };
}

export const RequestStockSkeleton: React.FC = () => (
  <div className="space-y-4 py-2" aria-label="Loading Request Stock">
    <div className="h-28 rounded-3xl kirana-skeleton" />
    <div className="flex gap-2 overflow-hidden">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="h-14 w-40 shrink-0 rounded-2xl kirana-skeleton" />
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div className="lg:col-span-7 space-y-2.5 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
        <div className="h-10 rounded-xl kirana-skeleton" />
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-16 rounded-xl kirana-skeleton" />
        ))}
      </div>
      <div className="lg:col-span-5 space-y-3 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
        <div className="h-8 w-1/2 rounded-lg kirana-skeleton" />
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-14 rounded-xl kirana-skeleton" />
        ))}
        <div className="h-28 rounded-xl kirana-skeleton" />
        <div className="h-11 rounded-xl kirana-skeleton" />
      </div>
    </div>
  </div>
);

export const RequestStockView: React.FC<Props> = ({ settings }) => {
  const products = useLiveQuery(() => db.products.filter((p) => !p.isArchived).toArray());
  const suppliers = useLiveQuery(() => db.suppliers.toArray());

  const initialDraft = useMemo(() => loadDraft(), []);
  const [selectedSupplierKey, setSelectedSupplierKey] = useState<string>(initialDraft.supplierId);
  const [customSupplierName, setCustomSupplierName] = useState<string>(initialDraft.customSupplierName);
  const [customPhone, setCustomPhone] = useState<string>(initialDraft.customPhone);
  const [deliveryNote, setDeliveryNote] = useState<string>(initialDraft.deliveryNote);
  const [orderItems, setOrderItems] = useState<RequestOrderItem[]>(initialDraft.items);

  // UI filters & responsive controls
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all');
  const [mobileSection, setMobileSection] = useState<'pick' | 'order'>('pick');
  const [customItemInput, setCustomItemInput] = useState('');
  const [includeStockNote, setIncludeStockNote] = useState(true);
  const [copied, setCopied] = useState(false);
  const [orderDateLabel] = useState(() => formatDate(new Date()));

  // Persist active draft safely so shopkeeper never loses the order list on tab switch
  useEffect(() => {
    try {
      const payload: SavedDraft = {
        supplierId: selectedSupplierKey,
        customSupplierName,
        customPhone,
        deliveryNote,
        items: orderItems,
      };
      safeStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage failures
    }
  }, [selectedSupplierKey, customSupplierName, customPhone, deliveryNote, orderItems]);

  const sortedSuppliers = useMemo(() => {
    if (!suppliers) return [];
    return [...suppliers].sort((a, b) =>
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true })
    );
  }, [suppliers]);

  const activeSupplier: Supplier | undefined = useMemo(() => {
    if (selectedSupplierKey === 'all' || selectedSupplierKey === 'custom') return undefined;
    return sortedSuppliers.find((s) => String(s.id) === selectedSupplierKey);
  }, [selectedSupplierKey, sortedSuppliers]);

  // Extract distributor/brand suggestions from products if not saved as supplier yet
  const sortedProducts = useMemo(() => {
    if (!products) return [];
    const q = searchQuery.trim().toLowerCase();

    return products
      .filter((p) => {
        const isLow = p.stockQuantity <= p.minStockThreshold;
        if (stockFilter === 'low' && !isLow) return false;

        if (activeSupplier) {
          const supNameLower = activeSupplier.name.toLowerCase();
          const pSup = (p.supplierName || '').toLowerCase();
          const pBrand = (p.brand || '').toLowerCase();
          const matchesSupplier =
            (p.supplierId && p.supplierId === activeSupplier.id) ||
            (pSup && (pSup.includes(supNameLower) || supNameLower.includes(pSup))) ||
            (pBrand && supNameLower.includes(pBrand));
          // When searching explicitly, allow searching all inventory so items aren't hidden
          if (!q && !matchesSupplier) return false;
        }

        if (q) {
          const hay = `${p.name} ${p.brand} ${p.category} ${p.supplierName || ''}`.toLowerCase();
          return hay.includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        // Put Out-of-Stock & Low-Stock items at the top, then alphabetical order
        const aUrgent = a.stockQuantity <= 0 ? 0 : a.stockQuantity <= a.minStockThreshold ? 1 : 2;
        const bUrgent = b.stockQuantity <= 0 ? 0 : b.stockQuantity <= b.minStockThreshold ? 1 : 2;
        if (aUrgent !== bUrgent) return aUrgent - bUrgent;
        return a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });
      });
  }, [products, searchQuery, stockFilter, activeSupplier]);

  const lowStockTotalCount = useMemo(() => {
    if (!products) return 0;
    return products.filter((p) => p.stockQuantity <= p.minStockThreshold).length;
  }, [products]);

  // Show smooth Skeleton Loader while live data initializes
  if (products === undefined || suppliers === undefined) {
    return <RequestStockSkeleton />;
  }

  const effectiveSupplierName =
    activeSupplier?.name ||
    (customSupplierName.trim() ? customSupplierName.trim() : 'Distributor / Supplier');

  const effectivePhone = customPhone.trim() || activeSupplier?.phone || '';

  const suggestOrderQty = (p: Product): number => {
    const gap = Math.max(1, Math.ceil((p.minStockThreshold || 5) - p.stockQuantity));
    return p.unit === 'kg' || p.unit === 'litre' ? Math.max(5, gap) : Math.max(2, gap);
  };

  const handleAddProduct = (p: Product) => {
    const key = `prod-${p.id}`;
    setOrderItems((prev) => {
      const idx = prev.findIndex((x) => x.key === key);
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          key,
          productId: p.id,
          name: p.name,
          qty: suggestOrderQty(p),
          unit: p.unit || 'packet',
          currentStock: p.stockQuantity,
        },
      ];
    });
  };

  const handleAddCustomItem = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanName = customItemInput.trim() || searchQuery.trim();
    if (!cleanName) return;
    setOrderItems((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        qty: 5,
        unit: 'patti',
      },
    ]);
    setCustomItemInput('');
    if (!customItemInput.trim()) setSearchQuery('');
  };

  const handleAutoFillLowStock = () => {
    const lowList = sortedProducts.filter((p) => p.stockQuantity <= p.minStockThreshold);
    if (lowList.length === 0) {
      alert('No low-stock items found in the current view!');
      return;
    }
    setOrderItems((prev) => {
      const existingKeys = new Set(prev.map((x) => x.key));
      const additions: RequestOrderItem[] = [];
      for (const p of lowList) {
        const key = `prod-${p.id}`;
        if (!existingKeys.has(key)) {
          additions.push({
            key,
            productId: p.id,
            name: p.name,
            qty: suggestOrderQty(p),
            unit: p.unit || 'packet',
            currentStock: p.stockQuantity,
          });
        }
      }
      return [...prev, ...additions];
    });
  };

  const buildOrderMessage = (): string => {
    if (orderItems.length === 0) {
      return 'Add products on the left to build your supplier order message.';
    }

    const lines = orderItems
      .map((it, idx) => {
        const urgentNote =
          includeStockNote && it.currentStock !== undefined && it.currentStock <= 0
            ? ' (Urgent)'
            : '';
        return `${idx + 1}. ${it.name} — *${it.qty} ${it.unit}*${urgentNote}`;
      })
      .join('\n');

    return (
      `📦 *STOCK ORDER — ${settings.shopName.toUpperCase()}*\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      `Namaste *${effectiveSupplierName}* ji,\n` +
      `Date: ${orderDateLabel}\n` +
      `Kripya neeche diya gaya saman bhej dein:\n\n` +
      `${lines}\n` +
      `━━━━━━━━━━━━━━━━━━━━\n` +
      (deliveryNote.trim() ? `📝 *Note:* ${deliveryNote.trim()}\n` : '') +
      `🏪 *${settings.shopName}*${settings.address ? `, ${settings.address}` : ''}\n` +
      `${settings.phone ? `📞 ${settings.phone}` : ''}`
    );
  };

  const orderMessage = buildOrderMessage();

  const handleWhatsAppSend = () => {
    if (orderItems.length === 0) {
      alert('Please add at least 1 product to your order list.');
      return;
    }
    const url = getWhatsAppClickUrl(effectivePhone, orderMessage);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSmsSend = () => {
    if (orderItems.length === 0) {
      alert('Please add at least 1 product to your order list.');
      return;
    }
    window.location.href = getSmsClickUrl(effectivePhone, orderMessage);
  };

  const handleCopyList = () => {
    navigator.clipboard?.writeText(orderMessage).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-8 font-sans">
      {/* Header Banner */}
      <div className="no-print bg-gradient-to-r from-[#003820] to-[#0f5132] text-white p-5 rounded-3xl shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-emerald-200 text-[10px] font-black uppercase tracking-wider mb-1.5">
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Supplier Order List</span>
          </div>
          <h1 className="text-xl font-black tracking-tight">
            Request Stock (माल ऑर्डर लिस्ट)
          </h1>
          <p className="text-xs text-emerald-100/90 mt-0.5">
            Make a quick order list (e.g. Balaji Wafers, Oil, Grains) &amp; send directly on WhatsApp without altering current stock.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="bg-white/10 border border-white/15 rounded-2xl px-3.5 py-2 text-center">
            <span className="text-lg font-black text-amber-300 block leading-tight">
              {lowStockTotalCount}
            </span>
            <span className="text-[10px] text-emerald-100 font-semibold">Low Stock</span>
          </div>
          <div className="bg-white/10 border border-white/15 rounded-2xl px-3.5 py-2 text-center">
            <span className="text-lg font-black text-white block leading-tight">
              {orderItems.length}
            </span>
            <span className="text-[10px] text-emerald-100 font-semibold">In Order</span>
          </div>
        </div>
      </div>

      {/* Mobile View Switcher */}
      <div className="no-print flex lg:hidden bg-[#eaedff] dark:bg-slate-800 p-1 rounded-full gap-1">
        <button
          type="button"
          onClick={() => setMobileSection('pick')}
          className={`flex-1 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
            mobileSection === 'pick'
              ? 'bg-[#003820] text-white shadow-xs'
              : 'text-[#404942] dark:text-slate-300'
          }`}
        >
          1. Select Items ({sortedProducts.length})
        </button>
        <button
          type="button"
          onClick={() => setMobileSection('order')}
          className={`flex-1 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
            mobileSection === 'order'
              ? 'bg-[#006c49] text-white shadow-xs'
              : 'text-[#404942] dark:text-slate-300'
          }`}
        >
          2. Order List ({orderItems.length})
        </button>
      </div>

      {/* Responsive 2-Column Desktop / Switchable Mobile Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Distributor Picker + Low-Stock Suggestions + Product Search */}
        <section
          className={`no-print lg:col-span-7 bg-white dark:bg-slate-800 p-4 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xs space-y-3.5 ${
            mobileSection === 'pick' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-sm font-black text-[#003820] dark:text-emerald-300 flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-emerald-600" />
              <span>Select Distributor / Supplier</span>
            </h2>
            <span className="text-[11px] text-slate-500">
              Low &amp; out-of-stock items shown first
            </span>
          </div>

          {/* Supplier Filter Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedSupplierKey('all')}
              className={`px-3.5 py-2 rounded-2xl border text-left shrink-0 transition-all cursor-pointer ${
                selectedSupplierKey === 'all'
                  ? 'bg-[#003820] text-white border-[#003820] shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-500'
              }`}
            >
              <div className="text-xs font-extrabold">All Inventory</div>
              <div className="text-[10px] opacity-80">{products.length} items</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedSupplierKey('custom');
                if (!customSupplierName.trim()) {
                  setCustomSupplierName('Balaji Wafers Distributor');
                }
              }}
              className={`px-3.5 py-2 rounded-2xl border text-left shrink-0 transition-all cursor-pointer ${
                selectedSupplierKey === 'custom'
                  ? 'bg-[#003820] text-white border-[#003820] shadow-xs'
                  : 'bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800 hover:border-amber-500'
              }`}
            >
              <div className="text-xs font-extrabold">+ Custom Supplier</div>
              <div className="text-[10px] opacity-80">e.g. Balaji / Agency</div>
            </button>

            {sortedSuppliers.map((sup) => {
              const isSelected = selectedSupplierKey === String(sup.id);
              return (
                <button
                  key={sup.id}
                  type="button"
                  onClick={() => {
                    setSelectedSupplierKey(String(sup.id));
                    if (sup.phone) setCustomPhone('');
                  }}
                  className={`px-3.5 py-2 rounded-2xl border text-left shrink-0 transition-all cursor-pointer max-w-[190px] ${
                    isSelected
                      ? 'bg-[#003820] text-white border-[#003820] shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                  }`}
                >
                  <div className="text-xs font-extrabold truncate">{sup.name}</div>
                  <div className="text-[10px] opacity-75 truncate">{sup.phone || 'No mobile'}</div>
                </button>
              );
            })}
          </div>

          {/* Search & Auto-Fill Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item (e.g. Balaji, Oil, Atta)..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs font-semibold outline-none focus:bg-white focus:border-emerald-600"
              />
            </div>

            <button
              type="button"
              onClick={() => setStockFilter((f) => (f === 'all' ? 'low' : 'all'))}
              className={`px-3 py-2.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                stockFilter === 'low'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800'
              }`}
            >
              {stockFilter === 'low' ? 'Showing Low Only' : `Low Stock Only (${lowStockTotalCount})`}
            </button>

            <button
              type="button"
              onClick={handleAutoFillLowStock}
              className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-Fill Low</span>
            </button>
          </div>

          {/* Add Any Unlisted / New Item Directly */}
          <form onSubmit={handleAddCustomItem} className="flex gap-2">
            <input
              type="text"
              value={customItemInput}
              onChange={(e) => setCustomItemInput(e.target.value)}
              placeholder="Add new unlisted item (e.g. Balaji Wafers Masala Masti ₹10)..."
              className="flex-1 px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50/70 dark:bg-slate-900 text-xs outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-[#003820] hover:bg-[#064e3b] text-white text-xs font-extrabold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              <span>+ Add Custom</span>
            </button>
          </form>

          {/* Product Picker List */}
          <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
            {sortedProducts.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                No matching products in inventory. Use <strong>+ Add Custom</strong> above to request any new product!
              </div>
            ) : (
              sortedProducts.map((p) => {
                const isOut = p.stockQuantity <= 0;
                const isLow = p.stockQuantity > 0 && p.stockQuantity <= p.minStockThreshold;
                const inOrder = orderItems.find((o) => o.key === `prod-${p.id}`);

                return (
                  <div
                    key={p.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 transition-all ${
                      inOrder
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-400'
                        : isOut || isLow
                          ? 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/70'
                          : 'bg-white dark:bg-slate-900/40 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {p.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                            isOut
                              ? 'bg-rose-100 text-rose-700'
                              : isLow
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isOut ? 'Out of Stock' : isLow ? `Low: ${p.stockQuantity}` : `${p.stockQuantity} ${p.unit}`}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {p.brand ? `${p.brand} • ` : ''}
                        {p.supplierName ? `Supplier: ${p.supplierName}` : p.category}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddProduct(p)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-transform active:scale-95 cursor-pointer ${
                        inOrder
                          ? 'bg-[#003820] text-white'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {inOrder ? `✓ ${inOrder.qty} ${inOrder.unit}` : `+ Add (${suggestOrderQty(p)})`}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Ready-to-Send Order List + WhatsApp / Print */}
        <section
          id="print-section"
          className={`lg:col-span-5 bg-white dark:bg-slate-800 p-4 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-xs space-y-3.5 lg:sticky lg:top-4 ${
            mobileSection === 'order' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-[#003820] dark:text-emerald-300">
                Order List ({orderItems.length} Items)
              </h2>
              <p className="text-[11px] text-slate-500">
                To: <strong>{effectiveSupplierName}</strong>
              </p>
            </div>
            {orderItems.length > 0 && (
              <button
                type="button"
                onClick={() => setOrderItems([])}
                className="no-print text-xs font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          {/* Distributor Name / WhatsApp Override */}
          <div className="no-print grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={activeSupplier ? activeSupplier.name : customSupplierName}
              disabled={Boolean(activeSupplier)}
              onChange={(e) => setCustomSupplierName(e.target.value)}
              placeholder="Distributor Name (e.g. Balaji)"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs font-bold outline-none disabled:opacity-75"
            />
            <input
              type="tel"
              value={customPhone || activeSupplier?.phone || ''}
              onChange={(e) => setCustomPhone(e.target.value)}
              placeholder="Supplier WhatsApp Mobile"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs font-mono outline-none"
            />
          </div>

          {/* Order Items List */}
          <div className="space-y-2 max-h-[270px] overflow-y-auto pr-1">
            {orderItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                No items in order list yet. Tap items on left or click <strong>Auto-Fill Low</strong>!
              </div>
            ) : (
              orderItems.map((item, idx) => (
                <div
                  key={item.key}
                  className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {idx + 1}. {item.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setOrderItems((prev) => prev.filter((x) => x.key !== item.key))
                      }
                      className="no-print p-1 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 overflow-hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setOrderItems((prev) =>
                            prev
                              .map((x) =>
                                x.key === item.key ? { ...x, qty: x.qty - 1 } : x
                              )
                              .filter((x) => x.qty > 0)
                          )
                        }
                        className="no-print px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={item.qty}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!isNaN(v) && v > 0) {
                            setOrderItems((prev) =>
                              prev.map((x) =>
                                x.key === item.key ? { ...x, qty: v } : x
                              )
                            );
                          }
                        }}
                        className="w-12 text-center text-xs font-black bg-transparent outline-none py-1"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setOrderItems((prev) =>
                            prev.map((x) =>
                              x.key === item.key ? { ...x, qty: x.qty + 1 } : x
                            )
                          )
                        }
                        className="no-print px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <select
                      value={item.unit}
                      onChange={(e) =>
                        setOrderItems((prev) =>
                          prev.map((x) =>
                            x.key === item.key ? { ...x, unit: e.target.value } : x
                          )
                        )
                      }
                      className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-extrabold text-[#003820] dark:text-emerald-300 outline-none cursor-pointer"
                    >
                      {ORDER_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Delivery Note */}
          <input
            type="text"
            value={deliveryNote}
            onChange={(e) => setDeliveryNote(e.target.value)}
            placeholder="Delivery instruction / note..."
            className="no-print w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-xs outline-none focus:border-emerald-600"
          />

          {/* Live WhatsApp Message Preview */}
          <div className="no-print space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-slate-500 uppercase tracking-wider">
                WhatsApp Order Preview
              </span>
              <label className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeStockNote}
                  onChange={(e) => setIncludeStockNote(e.target.checked)}
                />
                <span>Mark Urgent</span>
              </label>
            </div>
            <pre className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-[11px] whitespace-pre-wrap font-sans text-slate-800 dark:text-slate-100 max-h-40 overflow-y-auto">
              {orderMessage}
            </pre>
          </div>

          {/* Direct Send Actions */}
          <div className="no-print space-y-2 pt-1">
            <button
              type="button"
              onClick={handleWhatsAppSend}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#059669] to-[#003820] hover:from-[#047857] hover:to-[#002816] text-white font-black text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Send Order Directly on WhatsApp</span>
            </button>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={handleSmsSend}
                className="py-2 px-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>SMS</span>
              </button>

              <button
                type="button"
                onClick={handleCopyList}
                className="py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="py-2 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Mobile Floating Order Dock */}
      {orderItems.length > 0 && mobileSection === 'pick' && (
        <div className="no-print fixed bottom-20 left-3 right-3 z-40 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileSection('order')}
            className="w-full p-3 bg-gradient-to-r from-[#003820] to-[#006c49] text-white rounded-2xl shadow-xl flex items-center justify-between cursor-pointer border border-emerald-400/30"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center font-black text-xs">
                {orderItems.length}
              </span>
              <span className="text-xs font-bold">
                {orderItems.length} Items Ready for {effectiveSupplierName}
              </span>
            </div>
            <span className="px-3 py-1 rounded-full bg-white text-[#003820] font-black text-xs">
              Send Order →
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
