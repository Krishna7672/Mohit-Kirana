import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { Invoice, StoreSettings } from '../types';
import { formatINR, formatDateTime, formatDate } from '../utils/formatters';
import type { ActiveTab } from '../components/Navigation';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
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

  // Metrics calculations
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

    // Top selling products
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

  // Chart data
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

    // Monthly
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
    <div className="space-y-5 pb-8 font-sans">
      {/* 1. Verified Live Sync Status Banner */}
      <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#6cf8bb]/40 text-[#00714d] border border-[#006c49]/20 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-[#006c49] text-[20px] fill-icon">check_circle</span>
          <span className="text-xs font-bold">
            Verified: {stats.totalProducts} products, {stats.registeredCustomers} parties, {stats.totalBillsToday} bills active
          </span>
        </div>
        <span className="material-symbols-outlined text-[18px] opacity-80 text-[#006c49]">cloud_done</span>
      </div>

      {/* 2. Storefront Hero Card (Stitch Kirana POS Redesign) */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#003820] via-[#0f5132] to-[#2d6a48] p-6 text-white shadow-lg">
        {/* Decorative backdrop light */}
        <div className="absolute -right-6 -bottom-8 w-44 h-44 rounded-full bg-[#006c49]/25 blur-2xl pointer-events-none" />
        <div className="absolute right-4 top-4 opacity-10 pointer-events-none">
          <span className="material-symbols-outlined text-[110px]">storefront</span>
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[#b0f1c7] text-xs font-bold border border-white/10">
                <span className="w-2 h-2 rounded-full bg-[#6ffbbe] animate-ping" />
                <span>100% Offline Ready</span>
              </span>
              <span className="text-xs text-[#95d4ac] font-medium flex items-center gap-1">
                <span className="material-symbols-outlined text-[15px]">calendar_today</span>
                <span>{formatDate(new Date())}</span>
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white drop-shadow-xs">
              {settings.shopName || 'Mohit Kirana'}
            </h1>
            <p className="text-[#95d4ac] text-xs sm:text-sm mt-1 font-medium">
              {settings.tagline || 'Aapki Apni Vishwasniya Kirana Dukan (आपकी अपनी विश्वसनीय किराना दुकान)'}
            </p>
          </div>

          <button
            onClick={() => setActiveTab('pos')}
            className="h-13 min-h-[48px] px-6 bg-[#006c49] hover:bg-[#005236] text-white font-bold text-sm flex items-center justify-center gap-2.5 shadow-xl hover:shadow-2xl transition-all rounded-full cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">point_of_sale</span>
            <span>⚡ Open POS Billing (नया बिल)</span>
          </button>
        </div>
      </div>

      {/* 3. Featured Teaser: Kirana CIBIL Customer Credit Score */}
      <div
        onClick={() => setActiveTab('credit-score')}
        className="cursor-pointer relative overflow-hidden rounded-2xl bg-[#283044] text-[#eef0ff] p-4 shadow-sm hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-indigo-900/40"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#006c49] to-[#6cf8bb] p-0.5 shrink-0 flex items-center justify-center shadow-sm">
            <div className="w-full h-full rounded-[14px] bg-[#131b2e] flex items-center justify-center text-[#6cf8bb]">
              <span className="material-symbols-outlined text-[20px] fill-icon">verified_user</span>
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white">Kirana CIBIL Customer Credit Score</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-[#ffdcc3] text-[#6e3900]">
                PREVIEW
              </span>
            </div>
            <p className="text-[11px] text-[#dae2fd]">
              Prevent udhar losses. Algorithmic trustworthiness rating for every store customer.
            </p>
          </div>
        </div>

        <button className="inline-flex items-center gap-1 text-xs font-bold text-[#6cf8bb] hover:underline self-start sm:self-auto cursor-pointer">
          <span>Check Score</span>
          <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
        </button>
      </div>

      {/* 4. Quick Action Shortcuts Launchpad */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'New Bill', sub: 'Fast POS', icon: 'point_of_sale', color: 'bg-[#6cf8bb]/30 text-[#006c49]', action: () => setActiveTab('pos') },
          { label: 'Add Product', sub: 'Inventory item', icon: 'add_circle', color: 'bg-emerald-50 text-[#006c49]', action: onQuickNewProduct },
          { label: 'Add Customer', sub: 'New Party', icon: 'person_add', color: 'bg-blue-50 text-blue-700', action: onQuickNewCustomer },
          { label: 'Stock Inward', sub: 'Supplier bill', icon: 'move_to_inbox', color: 'bg-amber-50 text-amber-700', action: () => setActiveTab('purchases') },
          { label: 'Udhar Khata', sub: 'Credit ledger', icon: 'menu_book', color: 'bg-purple-50 text-purple-700', action: () => setActiveTab('udhar') },
          { label: 'Reports', sub: 'Export & Print', icon: 'insights', color: 'bg-rose-50 text-rose-700', action: () => setActiveTab('reports') },
          { label: 'Credit Score', sub: 'Kirana CIBIL', icon: 'verified_user', color: 'bg-indigo-50 text-indigo-700', action: () => setActiveTab('credit-score') },
        ].map((btn, idx) => (
          <button
            key={idx}
            onClick={btn.action}
            className="flex items-center gap-3 p-3 bg-white border border-[#c0c9c0]/40 rounded-2xl shadow-xs hover:shadow-md hover:border-[#006c49] transition-all text-left cursor-pointer"
          >
            <div className={`p-2 rounded-xl shrink-0 ${btn.color}`}>
              <span className="material-symbols-outlined text-[20px]">{btn.icon}</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#131b2e] truncate">{btn.label}</p>
              <p className="text-[10px] text-[#707971] truncate">{btn.sub}</p>
            </div>
          </button>
        ))}
      </div>

      {/* 5. 4 KPI Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Today's Sales */}
        <div className="bg-white p-5 rounded-2xl border border-[#c0c9c0]/40 shadow-xs hover:shadow-md transition-all relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#707971]">Today&apos;s Sales (बिक्री)</span>
            <div className="p-2 bg-[#6cf8bb]/40 text-[#006c49] rounded-xl">
              <span className="material-symbols-outlined text-[18px]">trending_up</span>
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-[#003820] tracking-tight">
              {formatINR(stats.todaySales)}
            </p>
            <div className="flex items-center justify-between text-xs mt-2 text-[#707971]">
              <span className="font-bold text-[#006c49]">{stats.totalBillsToday} bills today</span>
              <span className="text-[11px]">Lifetime: {formatINR(stats.totalLifetimeSales)}</span>
            </div>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r from-[#006c49] to-[#6cf8bb]" />
        </div>

        {/* Total Bills / Customer Footfall */}
        <div className="bg-white p-5 rounded-2xl border border-[#c0c9c0]/40 shadow-xs hover:shadow-md transition-all relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#707971]">Bills (ग्राहक बिल)</span>
            <div className="p-2 bg-blue-50 text-blue-700 rounded-xl">
              <span className="material-symbols-outlined text-[18px]">receipt_long</span>
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-blue-700 tracking-tight">
              {stats.totalBillsToday}
            </p>
            <div className="flex items-center justify-between text-xs mt-2 text-[#707971]">
              <span className="font-bold text-blue-800">{stats.registeredCustomers} parties</span>
              <button
                onClick={() => setActiveTab('pos')}
                className="text-blue-700 font-bold hover:underline text-[11px] cursor-pointer"
              >
                + New Bill
              </button>
            </div>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-400" />
        </div>

        {/* Stock Value & Low Stock */}
        <div className="bg-white p-5 rounded-2xl border border-[#c0c9c0]/40 shadow-xs hover:shadow-md transition-all relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#707971]">Stock Value (कुल माल)</span>
            <div className="p-2 bg-emerald-50 text-emerald-700 rounded-xl">
              <span className="material-symbols-outlined text-[18px]">inventory_2</span>
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-emerald-800 tracking-tight">
              {formatINR(stats.totalStockRetailValue)}
            </p>
            <div className="flex items-center justify-between text-xs mt-2 text-[#707971]">
              <span className="font-bold text-emerald-900">{stats.totalProducts} active items</span>
              <button
                onClick={() => setActiveTab('inventory')}
                className="text-emerald-700 font-bold hover:underline text-[11px] cursor-pointer"
              >
                Manage Stock
              </button>
            </div>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-400" />
        </div>

        {/* Outstanding Udhar */}
        <div className="bg-white p-5 rounded-2xl border border-[#c0c9c0]/40 shadow-xs hover:shadow-md transition-all relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#707971]">Outstanding Udhar (उधारी)</span>
            <div className="p-2 bg-rose-50 text-[#ba1a1a] rounded-xl">
              <span className="material-symbols-outlined text-[18px]">menu_book</span>
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-[#ba1a1a] tracking-tight">
              {formatINR(stats.totalUdhar)}
            </p>
            <div className="flex items-center justify-between text-xs mt-2 text-[#707971]">
              <span className="text-[11px]">Market credit</span>
              <button
                onClick={() => setActiveTab('udhar')}
                className="text-[#ba1a1a] font-bold hover:underline text-[11px] cursor-pointer"
              >
                View Ledger
              </button>
            </div>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r from-[#ba1a1a] to-rose-400" />
        </div>
      </div>

      {/* 6. Low Stock Warning Pill Banner */}
      {stats.lowStockCount > 0 && (
        <div className="bg-[#ffdcc3]/60 border border-[#ffb77d] p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#6e3900] text-white rounded-xl shrink-0">
              <span className="material-symbols-outlined text-[20px]">warning</span>
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#2f1500]">
                Low Stock Alert: {stats.lowStockCount} items below threshold
              </h4>
              <p className="text-[11px] text-[#6e3900]">
                {stats.lowStockItems.slice(0, 3).map((p) => `${p.name} (${p.stockQuantity} ${p.unit})`).join(', ')}
                {stats.lowStockItems.length > 3 ? ` and ${stats.lowStockItems.length - 3} more...` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('inventory')}
            className="px-4 py-2 bg-[#6e3900] hover:bg-[#4d2600] text-white rounded-xl text-xs font-bold shrink-0 transition-colors cursor-pointer"
          >
            Manage Low Stock
          </button>
        </div>
      )}

      {/* 7. Charts & Top Selling Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Sales & Returns Trend Chart */}
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-[#c0c9c0]/40 shadow-xs flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-extrabold text-[#003820] flex items-center gap-2 text-sm">
                <span className="material-symbols-outlined text-[18px] text-[#006c49]">trending_up</span>
                <span>Sales &amp; Returns Trends</span>
              </h3>
              <p className="text-xs text-[#707971]">Gross sales and customer refunds</p>
            </div>

            {/* Range selector */}
            <div className="flex items-center bg-[#eaedff] p-1 rounded-xl text-xs font-bold gap-0.5">
              <button
                onClick={() => setChartRange('7days')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  chartRange === '7days' ? 'bg-[#006c49] text-white shadow-xs' : 'text-[#404942]'
                }`}
              >
                Last 7 Days
              </button>
              <button
                onClick={() => setChartRange('30days')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  chartRange === '30days' ? 'bg-[#006c49] text-white shadow-xs' : 'text-[#404942]'
                }`}
              >
                Last 30 Days
              </button>
              <button
                onClick={() => setChartRange('months')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  chartRange === 'months' ? 'bg-[#006c49] text-white shadow-xs' : 'text-[#404942]'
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
                    <stop offset="5%" stopColor="#006c49" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#006c49" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorRefunds" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ba1a1a" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#ba1a1a" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#c0c9c0" opacity={0.3} />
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
                    backgroundColor: '#131b2e',
                    color: '#fff',
                    borderRadius: '12px',
                    fontSize: '12px',
                    border: '1px solid #707971',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Sales Revenue"
                  stroke="#006c49"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#colorSales)"
                />
                <Area
                  type="monotone"
                  dataKey="refunds"
                  name="Refunds & Returns"
                  stroke="#ba1a1a"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorRefunds)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top-Selling Products */}
        <div className="bg-white p-5 rounded-2xl border border-[#c0c9c0]/40 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="font-extrabold text-[#003820] flex items-center justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-[#006c49]">inventory_2</span>
                <span>Top-Selling Items</span>
              </span>
              <button
                onClick={() => setActiveTab('reports')}
                className="text-xs text-[#006c49] hover:underline font-bold cursor-pointer"
              >
                All Reports
              </button>
            </h3>
            <p className="text-xs text-[#707971] mb-3">Ranked by revenue</p>

            <div className="space-y-3">
              {stats.topSelling.length === 0 ? (
                <p className="text-xs text-[#707971] py-8 text-center italic">
                  No sales recorded yet. Start billing!
                </p>
              ) : (
                stats.topSelling.map((prod, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs pb-2 border-b border-slate-100 last:border-none">
                    <div className="flex items-center gap-2.5 truncate pr-2">
                      <span className={`w-5 h-5 rounded-full font-black text-[10px] flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-[#6cf8bb] text-[#003820]'
                          : idx === 1
                          ? 'bg-slate-200 text-slate-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {idx + 1}
                      </span>
                      <div className="truncate">
                        <p className="font-bold text-[#131b2e] truncate">{prod.name}</p>
                        <p className="text-[10px] text-[#707971] font-medium">{prod.quantity} sold</p>
                      </div>
                    </div>
                    <span className="font-black text-[#003820] shrink-0">
                      {formatINR(prod.revenue)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center text-xs text-[#707971]">
            <span className="font-medium">Total Lifetime Sales:</span>
            <span className="font-black text-[#006c49]">
              {formatINR(stats.totalLifetimeSales)}
            </span>
          </div>
        </div>
      </div>

      {/* 8. Recent Completed Bills */}
      <div className="bg-white rounded-2xl border border-[#c0c9c0]/40 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 flex items-center justify-between border-b border-[#c0c9c0]/30">
          <div>
            <h3 className="font-extrabold text-[#003820] flex items-center gap-2 text-sm">
              <span className="material-symbols-outlined text-[18px] text-[#006c49]">receipt_long</span>
              <span>Recent Completed Bills</span>
            </h3>
            <p className="text-xs text-[#707971]">Click receipt icon to view, print or share bill</p>
          </div>
          <button
            onClick={() => setActiveTab('reports')}
            className="text-xs font-bold text-[#006c49] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All Bills</span>
            <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          {stats.recentInvoices.length === 0 ? (
            <div className="p-8 text-center text-[#707971] text-xs">
              No bills found. Create your first bill using POS Billing.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#faf8ff] text-[#707971] font-bold uppercase text-[10px] tracking-wider border-b border-[#c0c9c0]/30">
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
              <tbody className="divide-y divide-[#c0c9c0]/20">
                {stats.recentInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-[#6cf8bb]/10 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-bold text-[#003820]">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3 px-4 text-[#707971] whitespace-nowrap">
                      {formatDateTime(inv.date)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#131b2e]">
                      {inv.customerName || 'Walk-in Customer'}
                      {inv.customerPhone && (
                        <span className="block text-[10px] text-[#707971] font-mono">
                          {inv.customerPhone}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[#404942]">
                      <span className="px-2 py-0.5 rounded-full bg-[#eaedff] font-semibold text-[11px]">
                        {inv.items.length} {inv.items.length === 1 ? 'item' : 'items'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full font-black text-[10px] uppercase tracking-wider ${
                        inv.paymentMethod === 'upi'
                          ? 'bg-indigo-100 text-indigo-700'
                          : inv.paymentMethod === 'cash'
                          ? 'bg-[#6cf8bb]/40 text-[#006c49]'
                          : inv.paymentMethod === 'udhar'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {inv.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-black text-[#003820] text-sm">
                      {formatINR(inv.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => onOpenReceipt(inv)}
                        className="p-1.5 text-[#006c49] hover:bg-[#6cf8bb]/30 rounded-xl transition-colors cursor-pointer"
                        title="View &amp; Print Receipt"
                      >
                        <span className="material-symbols-outlined text-[18px]">receipt</span>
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
