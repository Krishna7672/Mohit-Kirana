import React, { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  BookOpen,
  Truck,
  BarChart3,
  Settings,
  Store,
  Moon,
  Sun,
  Lock,
  RefreshCw,
  Cloud,
  ShieldCheck,
  Menu,
  X,
  Sparkles,
  ChevronRight,
  LogOut
} from 'lucide-react';

export type ActiveTab =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'customers'
  | 'udhar'
  | 'credit-score'
  | 'purchases'
  | 'reports'
  | 'settings';

interface NavItem {
  id: ActiveTab;
  label: string;
  icon: LucideIcon;
  highlight?: boolean;
  badge?: number;
  badgeSoon?: string;
}

interface Props {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  shopName: string;
  isDarkMode: boolean;
  setIsDarkMode: (val: boolean) => void;
  onLockApp?: () => void;
  isPinConfigured: boolean;
  lowStockCount: number;
  totalUdhar: number;
  onTriggerSync?: () => void;
  isSyncing?: boolean;
  forceMobileLayout?: boolean;
  onLogout?: () => void;
}

export const Navigation: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  shopName,
  isDarkMode,
  setIsDarkMode,
  onLockApp,
  isPinConfigured,
  lowStockCount,
  onTriggerSync,
  isSyncing,
  forceMobileLayout = false,
  onLogout,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'pos', label: 'POS Billing', icon: ShoppingCart, highlight: true },
    { id: 'inventory', label: 'Inventory', icon: Package, badge: lowStockCount > 0 ? lowStockCount : undefined },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'udhar', label: 'Udhar Khata', icon: BookOpen },
    { id: 'credit-score', label: 'Credit Score', icon: ShieldCheck, badgeSoon: 'SOON' },
    { id: 'purchases', label: 'Stock Inward', icon: Truck },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleSelectTab = (id: ActiveTab) => {
    setActiveTab(id);
    setIsMobileMenuOpen(false);
  };

  return (
    <>
      {/* Desktop Sidebar (Left) - Fully reactive to Light/Dark Mode */}
      <aside className={`no-print ${forceMobileLayout ? 'hidden' : 'hidden lg:flex'} flex-col w-64 bg-white dark:bg-kirana-950 text-slate-800 dark:text-white shrink-0 shadow-xl border-r border-slate-200 dark:border-kirana-900 z-30 transition-colors duration-200`}>
        {/* Brand Header with New App Logo */}
        <div className="p-4 flex items-center gap-3 border-b border-slate-200 dark:border-kirana-900/60 bg-slate-50/90 dark:bg-kirana-900/40 transition-colors">
          <div className="w-11 h-11 rounded-xl overflow-hidden shadow-xs ring-1 ring-slate-200 dark:ring-emerald-500/30 shrink-0 bg-white">
            <img src="/logo.png" alt="Mohit Kirana Logo" className="w-full h-full object-cover" />
          </div>
          <div className="overflow-hidden min-w-0">
            <h1 className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white truncate">
              {shopName || 'Mohit Kirana'}
            </h1>
            <p className="text-[11px] text-kirana-700 dark:text-emerald-400 font-semibold truncate">Smart Grocery &amp; Khata</p>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-xs transition-all ${
                  isActive
                    ? 'bg-kirana-600 text-white shadow-md shadow-kirana-600/30 font-bold'
                    : item.highlight
                    ? 'bg-kirana-50 text-kirana-800 hover:bg-kirana-100 hover:text-kirana-900 border border-kirana-200 dark:bg-kirana-900/80 dark:text-kirana-200 dark:hover:bg-kirana-800 dark:hover:text-white dark:border-kirana-700/50'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-kirana-200/80 dark:hover:bg-kirana-900/50 dark:hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? 'text-white'
                        : item.highlight
                        ? 'text-kirana-600 dark:text-kirana-400'
                        : 'text-slate-500 dark:text-kirana-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.badgeSoon && (
                    <span className="px-1.5 py-0.5 text-[9px] font-black rounded-md bg-gradient-to-r from-amber-500 to-emerald-500 text-white shadow-xs">
                      {item.badgeSoon}
                    </span>
                  )}
                  {item.badge !== undefined && (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-white shadow-sm">
                      {item.badge}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Desktop Sidebar Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-kirana-900/80 bg-slate-50/80 dark:bg-kirana-900/30 space-y-3 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-500 dark:text-kirana-300">Offline-First Engine</span>
            <div className="flex items-center gap-1.5" title="Local Offline Database with Encrypted Cloud Sync">
              <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Cloud Sync</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsDarkMode(!isDarkMode)}
                className="p-1.5 rounded-lg bg-slate-200/80 hover:bg-slate-300 text-slate-700 dark:bg-kirana-900/70 dark:hover:bg-kirana-800 dark:text-kirana-200 transition-colors"
                title={isDarkMode ? 'Switch to Light Theme (लाइट थीम)' : 'Switch to Dark Theme (डार्क थीम)'}
              >
                {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
              </button>

              {onTriggerSync && (
                <button
                  onClick={onTriggerSync}
                  className={`p-1.5 rounded-lg bg-slate-200/80 hover:bg-slate-300 text-slate-700 dark:bg-kirana-900/70 dark:hover:bg-kirana-800 dark:text-kirana-200 transition-colors ${
                    isSyncing ? 'animate-spin text-emerald-600 dark:text-emerald-300' : ''
                  }`}
                  title="Auto-Scan &amp; Verify Data"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}
            </div>

            {isPinConfigured && onLockApp && (
              <button
                onClick={onLockApp}
                className="flex items-center gap-1 text-[11px] text-slate-700 hover:text-slate-900 bg-slate-200/80 hover:bg-slate-300 dark:text-kirana-300 dark:hover:text-white dark:bg-kirana-900/70 dark:hover:bg-kirana-800 px-2.5 py-1 rounded-lg transition-colors font-medium"
                title="Lock Application"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock POS</span>
              </button>
            )}
          </div>

          {onLogout && (
            <button
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 dark:text-rose-400 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-900/50 transition-colors cursor-pointer"
              title="Logout and Lock Store Data"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout Store (लॉगआउट)</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top App Bar - Fully reactive to Light/Dark Mode */}
      <header className={`no-print ${forceMobileLayout ? 'fixed top-0 max-w-md inset-x-0 mx-auto' : 'fixed top-0 inset-x-0 lg:hidden'} h-14 bg-white dark:bg-kirana-950 text-slate-900 dark:text-white flex items-center justify-between px-3.5 z-40 border-b border-slate-200 dark:border-kirana-900 shadow-xs transition-colors duration-200`}>
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Hamburger Drawer Button */}
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="p-1.5 -ml-1 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 dark:text-kirana-200 dark:hover:text-white dark:hover:bg-kirana-900/60 transition-colors"
            title="Open Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="w-8 h-8 rounded-lg overflow-hidden ring-1 ring-slate-200 dark:ring-white/20 shrink-0 shadow-xs bg-white">
            <img src="/logo.png" alt="Mohit Kirana Logo" className="w-full h-full object-cover" />
          </div>

          <span className="font-extrabold text-sm tracking-tight truncate max-w-[130px] sm:max-w-[200px] text-slate-900 dark:text-white">
            {shopName || 'Mohit Kirana'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {/* Credit score quick shortcut badge for mobile */}
          <button
            onClick={() => handleSelectTab('credit-score')}
            className={`px-2 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 transition-all ${
              activeTab === 'credit-score'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-700/60'
            }`}
            title="Customer Credit Score (Kirana CIBIL)"
          >
            <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden xs:inline">CIBIL</span>
            <span className="text-[9px] text-amber-600 dark:text-amber-300">SOON</span>
          </button>

          {onTriggerSync && (
            <button
              onClick={onTriggerSync}
              className={`p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-kirana-300 dark:hover:text-white dark:hover:bg-kirana-900/60 transition-colors ${
                isSyncing ? 'animate-spin text-emerald-600 dark:text-emerald-400' : ''
              }`}
              title="Auto-Scan &amp; Sync Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}

          {isPinConfigured && onLockApp && (
            <button
              onClick={onLockApp}
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-kirana-300 dark:hover:text-white dark:hover:bg-kirana-900/60"
              title="Lock Application"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-kirana-300 dark:hover:text-white dark:hover:bg-kirana-900/60 transition-colors"
            title={isDarkMode ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>

          <button
            onClick={() => handleSelectTab('settings')}
            className={`p-1.5 rounded-lg transition-colors ${
              activeTab === 'settings'
                ? 'bg-kirana-700 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-kirana-300 dark:hover:text-white dark:hover:bg-kirana-900/60'
            }`}
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Slide-out Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={() => setIsMobileMenuOpen(false)}
          />

          {/* Drawer content */}
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white dark:bg-kirana-950 text-slate-800 dark:text-white shadow-2xl flex flex-col z-50 animate-in slide-in-from-left duration-200 border-r border-slate-200 dark:border-kirana-900">
            {/* Drawer Header */}
            <div className="p-4 flex items-center justify-between border-b border-slate-200 dark:border-kirana-900/70 bg-slate-50/90 dark:bg-kirana-900/40">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl overflow-hidden shadow-xs ring-1 ring-slate-200 dark:ring-white/20 shrink-0 bg-white">
                  <img src="/logo.png" alt="Mohit Kirana Logo" className="w-full h-full object-cover" />
                </div>
                <div className="overflow-hidden">
                  <h3 className="font-extrabold text-sm tracking-tight truncate text-slate-900 dark:text-white">
                    {shopName || 'Mohit Kirana'}
                  </h3>
                  <p className="text-[10px] text-kirana-700 dark:text-emerald-400 font-semibold">Store Management POS</p>
                </div>
              </div>

              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-kirana-300 dark:hover:text-white dark:hover:bg-kirana-900 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Navigation List */}
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl font-medium text-xs transition-all ${
                      isActive
                        ? 'bg-kirana-600 text-white shadow-md font-bold'
                        : item.highlight
                        ? 'bg-kirana-50 text-kirana-800 hover:bg-kirana-100 dark:bg-kirana-900/80 dark:text-kirana-200 dark:hover:bg-kirana-800'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-kirana-200 dark:hover:bg-kirana-900/60 dark:hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        className={`w-4 h-4 ${
                          isActive
                            ? 'text-white'
                            : item.highlight
                            ? 'text-kirana-600 dark:text-kirana-400'
                            : 'text-slate-500 dark:text-kirana-400'
                        }`}
                      />
                      <span>{item.label}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.badgeSoon && (
                        <span className="px-1.5 py-0.5 text-[9px] font-black rounded-md bg-gradient-to-r from-amber-500 to-emerald-500 text-white">
                          {item.badgeSoon}
                        </span>
                      )}
                      {item.badge !== undefined && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-500 text-white">
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-kirana-500" />
                    </div>
                  </button>
                );
              })}
            </nav>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-kirana-900/80 bg-slate-50/80 dark:bg-kirana-900/30 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-kirana-300">
                <span>Cloud Sync</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <Cloud className="w-3.5 h-3.5" />
                  Active
                </span>
              </div>

              {onLogout && (
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 dark:text-rose-400 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-900/50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout Store (लॉगआउट)</span>
                </button>
              )}

              <p className="text-[10px] text-slate-400 dark:text-kirana-400 text-center">Mohit Kirana v2.4 • Offline Ready</p>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (5 core shortcuts + quick drawer) */}
      <nav className={`no-print ${forceMobileLayout ? 'fixed bottom-0 max-w-md inset-x-0 mx-auto' : 'fixed bottom-0 inset-x-0 lg:hidden'} h-16 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 z-40 shadow-lg transition-colors duration-200`}>
        {[
          { id: 'dashboard' as const, label: 'Home', icon: LayoutDashboard },
          { id: 'pos' as const, label: 'Bill', icon: ShoppingCart, highlight: true },
          { id: 'inventory' as const, label: 'Stock', icon: Package, badge: lowStockCount > 0 ? lowStockCount : undefined },
          { id: 'udhar' as const, label: 'Udhar', icon: BookOpen },
          { id: 'credit-score' as const, label: 'CIBIL', icon: ShieldCheck, badgeSoon: 'SOON' },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelectTab(item.id)}
              className={`flex flex-col items-center justify-center relative transition-colors ${
                isActive
                  ? 'text-kirana-700 dark:text-kirana-400 font-extrabold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${item.highlight && !isActive ? 'text-kirana-600' : ''}`} />
                {item.badge !== undefined && (
                  <span className="absolute -top-1 -right-2 px-1 py-0.2 bg-amber-500 text-white text-[9px] rounded-full font-bold">
                    {item.badge}
                  </span>
                )}
                {item.badgeSoon && (
                  <span className="absolute -top-1.5 -right-3 px-1 py-0.2 bg-gradient-to-r from-amber-500 to-emerald-500 text-white text-[8px] rounded-full font-black">
                    {item.badgeSoon}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-1">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
