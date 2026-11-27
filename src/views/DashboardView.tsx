import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { Invoice, StoreSettings } from '../types';
import { formatINR, formatDateTime, formatDate } from '../utils/formatters';
import type { ActiveTab } from '../components/Navigation';
import {
  TrendingUp,
  ShoppingCart,
  Package,
  AlertTriangle,
  Users,
  UserCheck,
  CreditCard,
  PlusCircle,
  Truck,
  FileSpreadsheet,
  ArrowUpRight,
  Eye,
  Calendar,
  Layers,
  ChevronRight,
  RotateCcw,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar
} from 'recharts';

interface Props {
  setActiveTab: (tab: ActiveTab) => void;
  onOpenReceipt: (invoice: Invoice) => void;
  onQuickNewProduct: () => void;
  onQuickNewCustomer: () => void;
  settings: StoreSettings;
}

export const DashboardView: React.FC<Props> = ({
  setActiveTab,
  onOpenReceipt,
  onQuickNewProduct,
  onQuickNewCustomer,
  settings,
}) => {
  const [chartRange, setChartRange] = useState<'7days' | '30days' | 'months'>('7days');

  // Live queries directly from Dexie IndexedDB
  const products = useLiveQuery(() => db.products.toArray()) || [];
  const customers = useLiveQuery(() => db.customers.toArray()) || [];
  const invoices = useLiveQuery(() => db.invoices.toArray()) || [];
  const stockMovements = useLiveQuery(() => db.stockMovements.toArray()) || [];

  // Metrics calculations (Sales, Refunds & Returns, Stock Inward Entries - NO profit)
  const stats = useMemo(() => {
    const today = new Date();
    const todayDateStr = today.toISOString().slice(0, 10);

    const completedInvoices = invoices.filter((i) => i.status === 'completed');
    const refundedInvoices = invoices.filter((i) => i.status === 'refunded');

    const todayCompleted = completedInvoices.filter(
      (i) => i.date.slice(0, 10) === todayDateStr
    );
    const todayRefunded = refundedInvoices.filter(
      (i) => i.date.slice(0, 10) === todayDateStr
    );

    const todaySales = todayCompleted.reduce((sum, i) => sum + i.totalAmount, 0);
    const totalLifetimeSales = completedInvoices.reduce((sum, i) => sum + i.totalAmount, 0);

    const todayRefundAmount = todayRefunded.reduce((sum, i) => sum + i.totalAmount, 0);
    const totalRefundAmountLifetime = refundedInvoices.reduce((sum, i) => sum + i.totalAmount, 0);

    const activeProducts = products.filter((p) => !p.isArchived);
    const lowStockItems = activeProducts.filter(
      (p) => p.stockQuantity > 0 && p.stockQuantity <= p.minStockThreshold
    );
    const outOfStockItems = activeProducts.filter((p) => p.stockQuantity <= 0);

    // Stock Inward movements (manual_in, purchase, refund_restock)
    const inwardMovements = stockMovements.filter(
      (m) => m.type === 'manual_in' || m.type === 'purchase' || m.type === 'refund_restock'
    );
    const todayInward = inwardMovements.filter(
      (m) => m.date.slice(0, 10) === todayDateStr
    );

    const repeatCustomers = customers.filter((c) => c.purchaseCount >= 2);
    const totalUdhar = customers.reduce((sum, c) => sum + (c.outstandingUdhar || 0), 0);

    // Recent transactions (last 6)
    const recentInvoices = [...completedInvoices, ...refundedInvoices]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6);

    // Top selling products aggregated
    const productSalesMap: Record<string, { name: string; quantity: number; revenue: number }> = {};
    completedInvoices.forEach((inv) => {
      inv.items.forEach((item) => {
        if (!productSalesMap[item.name]) {
          productSalesMap[item.name] = { name: item.name, quantity: 0, revenue: 0 };
        }
        productSalesMap[item.name].quantity += item.quantity;
        productSalesMap[item.name].revenue += item.total;
      });
    });

    const topSelling = Object.values(productSalesMap)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const totalStockRetailValue = activeProducts.reduce(
      (sum, p) => sum + Math.max(0, p.stockQuantity || 0) * (p.sellingPrice || 0),
      0
    );
    const totalStockCostValue = activeProducts.reduce(
      (sum, p) => sum + Math.max(0, p.stockQuantity || 0) * (p.purchasePrice || 0),
      0
    );

    return {
      todaySales,
      totalLifetimeSales,
      totalBillsToday: todayCompleted.length,
      todayRefundAmount,
      todayRefundCount: todayRefunded.length,
      totalRefundsCount: refundedInvoices.length,
      totalRefundAmountLifetime,
      todayInwardCount: todayInward.length,
      totalInwardCount: inwardMovements.length,
      totalProducts: activeProducts.length,
      totalStockRetailValue,
      totalStockCostValue,
      lowStockCount: lowStockItems.length,
      lowStockItems,
      outOfStockCount: outOfStockItems.length,
      registeredCustomers: customers.length,
      repeatCustomersCount: repeatCustomers.length,
      totalUdhar,
      recentInvoices,
      topSelling,
    };
  }, [invoices, products, customers, stockMovements]);

  // Chart data based on selected range (Sales & Refunds)
  const chartData = useMemo(() => {
    const completed = invoices.filter((i) => i.status === 'completed');
    const refunded = invoices.filter((i) => i.status === 'refunded');

    if (chartRange === '7days') {
      const days: { label: string; date: string; sales: number; refunds: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().slice(0, 10);
        const dayLabel = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
        
        const daySales = completed
          .filter((inv) => inv.date.slice(0, 10) === dateStr)
          .reduce((sum, inv) => sum + inv.totalAmount, 0);

        const dayRefunds = refunded
          .filter((inv) => inv.date.slice(0, 10) === dateStr)
          .reduce((sum, inv) => sum + inv.totalAmount, 0);

        days.push({ label: dayLabel, date: dateStr, sales: daySales, refunds: dayRefunds });
      }
      return days;
    }

    if (chartRange === '30days') {
      const days: { label: string; date: string; sales: number; refunds: number }[] = [];
      for (let i = 29; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().slice(0, 10);
        const dayLabel = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

        const daySales = completed
          .filter((inv) => inv.date.slice(0, 10) === dateStr)
          .reduce((sum, inv) => sum + inv.totalAmount, 0);

        const dayRefunds = refunded
          .filter((inv) => inv.date.slice(0, 10) === dateStr)
          .reduce((sum, inv) => sum + inv.totalAmount, 0);

        days.push({ label: dayLabel, date: dateStr, sales: daySales, refunds: dayRefunds });
      }
      return days;
    }

    // Monthly aggregation (last 6 months)
    const months: { label: string; sales: number; refunds: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

      const monthSales = completed
        .filter((inv) => inv.date.startsWith(yearMonth))
        .reduce((sum, inv) => sum + inv.totalAmount, 0);

      const monthRefunds = refunded
        .filter((inv) => inv.date.startsWith(yearMonth))
        .reduce((sum, inv) => sum + inv.totalAmount, 0);

      months.push({ label: monthLabel, sales: monthSales, refunds: monthRefunds });
    }
    return months;
  }, [invoices, chartRange]);

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner / Store Header */}
      <div className="bg-gradient-to-br from-kirana-900 via-kirana-800 to-emerald-800 rounded-3xl p-6 sm:p-7 text-white shadow-xl shadow-kirana-950/20 relative overflow-hidden border border-kirana-600/30">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 text-kirana-200 text-xs font-semibold mb-1.5 flex-wrap">
              <span className="font-medium text-kirana-100">{formatDate(new Date())}</span>
              <span>•</span>
              <span className="bg-white/15 backdrop-blur-xs px-2.5 py-0.5 rounded-full text-emerald-200 text-[11px] font-bold border border-white/10">
                100% Offline Database Ready
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white drop-shadow-xs">
              {settings.shopName}
            </h2>
            <p className="text-kirana-100/90 text-xs sm:text-sm max-w-xl mt-1.5 leading-relaxed font-normal">
              {settings.tagline || 'Manage your grocery store, rapid POS billing, udhar ledger and inventory.'}
            </p>
          </div>

          {/* POS Quick Button in Banner */}
          <button
            onClick={() => setActiveTab('pos')}
            className="flex items-center justify-center gap-2.5 px-6 py-3.5 bg-white text-kirana-900 hover:bg-emerald-50 rounded-2xl font-black text-sm shadow-xl hover:shadow-2xl transition-all transform hover:-translate-y-0.5 active:scale-95 shrink-0 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <span>Open POS Billing</span>
          </button>
        </div>

        {/* Decorative subtle ambient lights */}
        <div className="absolute -right-10 -bottom-10 w-56 h-56 bg-emerald-400/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute left-1/3 -top-12 w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
      </div>

      {/* Featured Teaser Banner: Kirana Credit Score (CIBIL) - Coming Soon */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-4 sm:p-5 text-white shadow-md border border-indigo-700/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-cyan-500 p-0.5 shadow-lg shadow-emerald-500/20 shrink-0 flex items-center justify-center">
            <div className="w-full h-full rounded-[14px] bg-slate-950 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40 uppercase tracking-wider">
                New Update Coming Soon • नया अपडेट जल्द आ रहा है
              </span>
              <span className="text-[11px] text-indigo-300 font-semibold">v2.4 Beta Preview</span>
            </div>
            <h3 className="text-sm sm:text-base font-extrabold text-white mt-1">
              Customer Credit History Based Credit Score (Kirana CIBIL)
            </h3>
            <p className="text-xs text-slate-300 max-w-xl">
              Prevent udhar losses. Smart algorithm scores customer payment regularity &amp; sets safe credit limits.
            </p>
          </div>
        </div>

        <button
          onClick={() => setActiveTab('credit-score')}
          className="self-start md:self-center px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white rounded-xl font-black text-xs shadow-md transition-all flex items-center gap-2 active:scale-95 shrink-0 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-emerald-100" />
          <span>Explore Scores (Preview)</span>
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Action Shortcuts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <button
          onClick={() => setActiveTab('pos')}
          className="flex items-center gap-3 p-3.5 bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xs hover:border-kirana-500 hover:shadow-md hover:-translate-y-0.5 transition-all text-left group cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-kirana-100 dark:bg-kirana-900/60 text-kirana-700 dark:text-kirana-300 group-hover:scale-110 transition-transform">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-white">New Bill</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Fast POS</p>
          </div>
        </button>

        <button
          onClick={onQuickNewProduct}
          className="flex items-center gap-3 p-3.5 bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xs hover:border-kirana-500 hover:shadow-md hover:-translate-y-0.5 transition-all text-left group cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 group-hover:scale-110 transition-transform">
            <PlusCircle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-white">Add Product</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Inventory item</p>
          </div>
        </button>

        <button
          onClick={onQuickNewCustomer}
          className="flex items-center gap-3 p-3.5 bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xs hover:border-kirana-500 hover:shadow-md hover:-translate-y-0.5 transition-all text-left group cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 group-hover:scale-110 transition-transform">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-white">Add Customer</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">New Party</p>
          </div>
        </button>

        <button
          onClick={() => setActiveTab('purchases')}
          className="flex items-center gap-3 p-3.5 bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xs hover:border-kirana-500 hover:shadow-md hover:-translate-y-0.5 transition-all text-left group cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 group-hover:scale-110 transition-transform">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-white">Stock Inward</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Supplier bill</p>
          </div>
        </button>

        <button
          onClick={() => setActiveTab('udhar')}
          className="flex items-center gap-3 p-3.5 bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xs hover:border-kirana-500 hover:shadow-md hover:-translate-y-0.5 transition-all text-left group cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-white">Udhar Khata</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Credit ledger</p>
          </div>
        </button>

        <button
          onClick={() => setActiveTab('reports')}
          className="flex items-center gap-3 p-3.5 bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xs hover:border-kirana-500 hover:shadow-md hover:-translate-y-0.5 transition-all text-left group cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 group-hover:scale-110 transition-transform">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-white">Reports</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Export &amp; Print</p>
          </div>
        </button>

        <button
          onClick={() => setActiveTab('credit-score')}
          className="flex items-center gap-3 p-3.5 bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xs hover:border-indigo-500 hover:shadow-md hover:-translate-y-0.5 transition-all text-left group cursor-pointer"
        >
          <div className="p-2.5 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 group-hover:scale-110 transition-transform">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-1">
              <p className="text-xs font-bold text-slate-800 dark:text-white">Credit Score</p>
              <span className="text-[8px] bg-emerald-500 text-white px-1 py-0.2 rounded font-black">SOON</span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">Kirana CIBIL</p>
          </div>
        </button>
      </div>

      {/* KPI Cards Grid (Sales, Refunds/Returns, Stock Inward Entries, Udhar) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Today's Sales */}
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-md transition-all relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">Today&apos;s Gross Sales</span>
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-xl group-hover:scale-110 transition-transform">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              {formatINR(stats.todaySales)}
            </p>
            <div className="flex items-center justify-between text-xs mt-2 text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">{stats.totalBillsToday} bills today</span>
              <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                Lifetime: {formatINR(stats.totalLifetimeSales)}
              </span>
            </div>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
        </div>

        {/* Refunds & Returns */}
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-md transition-all relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">Refunds &amp; Returns</span>
            <div className="p-2.5 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-xl group-hover:scale-110 transition-transform">
              <RotateCcw className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
              {formatINR(stats.todayRefundAmount)}
            </p>
            <div className="flex items-center justify-between text-xs mt-2 text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-rose-700 dark:text-rose-300">{stats.todayRefundCount} returns today</span>
              <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                {stats.totalRefundsCount} all-time
              </span>
            </div>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r from-rose-500 to-pink-500" />
        </div>

        {/* Total Stock Value */}
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-md transition-all relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">Total Stock Value</span>
            <div className="p-2.5 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 rounded-xl group-hover:scale-110 transition-transform">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-blue-600 dark:text-blue-400 tracking-tight">
              {formatINR(stats.totalStockRetailValue)}
            </p>
            <div className="flex items-center justify-between text-xs mt-2 text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-blue-700 dark:text-blue-300">{stats.totalProducts} active SKUs</span>
              <button
                onClick={() => setActiveTab('inventory')}
                className="text-blue-600 dark:text-blue-400 font-bold hover:underline flex items-center gap-0.5 cursor-pointer text-[11px]"
              >
                Manage Stock <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500" />
        </div>

        {/* Outstanding Udhar */}
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-xs hover:shadow-md transition-all relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">Outstanding Udhar</span>
            <div className="p-2.5 bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-xl group-hover:scale-110 transition-transform">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 tracking-tight">
              {formatINR(stats.totalUdhar)}
            </p>
            <div className="flex items-center justify-between text-xs mt-2 text-slate-500 dark:text-slate-400">
              <span className="text-slate-500 dark:text-slate-400 text-[11px]">Market credit</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('credit-score')}
                  className="text-indigo-600 dark:text-indigo-400 font-bold hover:underline flex items-center gap-0.5 text-[11px] cursor-pointer"
                  title="Check Customer Credit Scores"
                >
                  Score Risk <ArrowUpRight className="w-3 h-3" />
                </button>
                <button
                  onClick={() => setActiveTab('udhar')}
                  className="text-amber-700 dark:text-amber-400 font-bold hover:underline flex items-center gap-0.5 cursor-pointer text-[11px]"
                >
                  View Khata <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r from-amber-500 to-orange-500" />
        </div>
      </div>

      {/* Low Stock Warning Banner if applicable */}
      {stats.lowStockCount > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500 text-white rounded-xl shrink-0 shadow-xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                Low Stock Alert: {stats.lowStockCount} items below threshold
              </h4>
              <p className="text-xs text-amber-700 dark:text-amber-300">
                {stats.lowStockItems.slice(0, 3).map((p) => `${p.name} (${p.stockQuantity} ${p.unit})`).join(', ')}
                {stats.lowStockItems.length > 3 ? ` and ${stats.lowStockItems.length - 3} more...` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('inventory')}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shrink-0 shadow-xs transition-colors cursor-pointer"
          >
            Manage Low Stock
          </button>
        </div>
      )}

      {/* Charts & Analytics Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sales & Returns Trend Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-xs flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-kirana-600" />
                Sales &amp; Returns Trends
              </h3>
              <p className="text-xs text-slate-400">Track gross sales and customer refunds</p>
            </div>

            {/* Range selector */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-700/80 p-1 rounded-xl text-xs font-semibold self-start sm:self-auto gap-0.5">
              <button
                onClick={() => setChartRange('7days')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  chartRange === '7days'
                    ? 'bg-white dark:bg-slate-800 text-kirana-700 dark:text-kirana-300 shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Last 7 Days
              </button>
              <button
                onClick={() => setChartRange('30days')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  chartRange === '30days'
                    ? 'bg-white dark:bg-slate-800 text-kirana-700 dark:text-kirana-300 shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Last 30 Days
              </button>
              <button
                onClick={() => setChartRange('months')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  chartRange === 'months'
                    ? 'bg-white dark:bg-slate-800 text-kirana-700 dark:text-kirana-300 shadow-xs font-bold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16a34a" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#16a34a" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorRefunds" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.5} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `₹${val}`}
                />
                <Tooltip
                  formatter={(val: any) => [formatINR(Number(val) || 0)]}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    color: '#fff',
                    borderRadius: '12px',
                    fontSize: '12px',
                    border: '1px solid #334155',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Sales Revenue"
                  stroke="#16a34a"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorSales)"
                />
                <Area
                  type="monotone"
                  dataKey="refunds"
                  name="Refunds & Returns"
                  stroke="#f43f5e"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorRefunds)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-center gap-6 mt-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-kirana-600 shadow-2xs" />
              <span className="text-slate-600 dark:text-slate-300 font-semibold">Sales Revenue</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-rose-500 shadow-2xs" />
              <span className="text-slate-600 dark:text-slate-300 font-semibold">Refunds &amp; Returns</span>
            </div>
          </div>
        </div>

        {/* Top-Selling Products */}
        <div className="bg-white dark:bg-slate-800/90 p-5 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="font-extrabold text-slate-900 dark:text-white flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-kirana-600" />
                Top-Selling Items
              </span>
              <button
                onClick={() => setActiveTab('reports')}
                className="text-xs text-kirana-700 dark:text-kirana-400 hover:underline font-bold cursor-pointer"
              >
                All Reports
              </button>
            </h3>
            <p className="text-xs text-slate-400 mb-4">Ranked by revenue</p>

            <div className="space-y-3">
              {stats.topSelling.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center italic">
                  No sales recorded yet. Start billing!
                </p>
              ) : (
                stats.topSelling.map((prod, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs pb-2 border-b border-slate-100 dark:border-slate-700/60 last:border-none">
                    <div className="flex items-center gap-2.5 truncate pr-2">
                      <span className={`w-5 h-5 rounded-full font-black text-[10px] flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 ring-1 ring-amber-400/30'
                          : idx === 1
                          ? 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200'
                          : idx === 2
                          ? 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300'
                          : 'bg-slate-100 dark:bg-slate-700 font-bold text-slate-600 dark:text-slate-300'
                      }`}>
                        {idx + 1}
                      </span>
                      <div className="truncate">
                        <p className="font-bold text-slate-800 dark:text-white truncate">{prod.name}</p>
                        <p className="text-[10px] text-slate-400 font-medium">{prod.quantity} sold</p>
                      </div>
                    </div>
                    <span className="font-black text-slate-900 dark:text-white shrink-0">
                      {formatINR(prod.revenue)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700/60 flex justify-between items-center text-xs text-slate-500">
            <span className="font-medium">Total Lifetime Sales:</span>
            <span className="font-black text-emerald-600 dark:text-emerald-400">
              {formatINR(stats.totalLifetimeSales)}
            </span>
          </div>
        </div>
      </div>

      {/* Recent Transactions List */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 shadow-xs overflow-hidden">
        <div className="p-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-700/60">
          <div>
            <h3 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-kirana-600" />
              Recent Completed Bills
            </h3>
            <p className="text-xs text-slate-400">Click receipt icon to view, print or share on WhatsApp/SMS</p>
          </div>
          <button
            onClick={() => setActiveTab('reports')}
            className="text-xs font-bold text-kirana-700 dark:text-kirana-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All Bills</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          {stats.recentInvoices.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              No bills found. Create your first bill using POS Billing.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 dark:bg-slate-700/40 text-slate-400 font-bold uppercase text-[10px] tracking-wider border-b border-slate-100 dark:border-slate-700/60">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-center">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {stats.recentInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-emerald-50/30 dark:hover:bg-slate-700/30 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-black text-slate-800 dark:text-white">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(inv.date)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">
                      {inv.customerName || 'Walk-in Customer'}
                      {inv.customerPhone && (
                        <span className="block text-[10px] text-slate-400 font-mono font-normal">
                          {inv.customerPhone}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700/60 font-semibold text-[11px]">
                        {inv.items.length} {inv.items.length === 1 ? 'item' : 'items'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full font-black text-[10px] uppercase tracking-wider ${
                        inv.paymentMethod === 'upi'
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                          : inv.paymentMethod === 'cash'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : inv.paymentMethod === 'udhar'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}>
                        {inv.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-black text-slate-900 dark:text-white text-sm">
                      {formatINR(inv.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => onOpenReceipt(inv)}
                        className="p-1.5 text-kirana-700 dark:text-kirana-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 rounded-xl transition-colors cursor-pointer"
                        title="View &amp; Print Receipt"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
