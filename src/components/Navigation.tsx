import React, { useState } from 'react';
import { AppLogo } from './AppLogo';

export type ActiveTab =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'customers'
  | 'udhar'
  | 'credit-score'
  | 'purchases'
  | 'request-stock'
  | 'reports'
  | 'settings';

interface NavItem {
  id: ActiveTab;
  label: string;
  hindiLabel: string;
  iconName: string;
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
  const [isSideMenuOpen, setIsSideMenuOpen] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', hindiLabel: 'होम', iconName: 'storefront' },
    { id: 'pos', label: 'POS Billing', hindiLabel: 'बिलिंग', iconName: 'point_of_sale', highlight: true },
    { id: 'inventory', label: 'Inventory', hindiLabel: 'सामान सूची', iconName: 'inventory_2', badge: lowStockCount > 0 ? lowStockCount : undefined },
    { id: 'purchases', label: 'Stock Inward', hindiLabel: 'आवक माल', iconName: 'move_to_inbox' },
    { id: 'request-stock', label: 'Request Stock', hindiLabel: 'माल ऑर्डर लिस्ट', iconName: 'playlist_add_check' },
    { id: 'customers', label: 'Customers', hindiLabel: 'ग्राहक विवरण', iconName: 'contacts' },
    { id: 'udhar', label: 'Udhar Khata', hindiLabel: 'उधार खाता', iconName: 'menu_book' },
    { id: 'reports', label: 'Reports', hindiLabel: 'दैनिक रिपोर्ट', iconName: 'insights' },
    { id: 'credit-score', label: 'Kirana CIBIL', hindiLabel: 'क्रेडिट स्कोर', iconName: 'verified_user', badgeSoon: 'SOON' },
    { id: 'settings', label: 'Settings', hindiLabel: 'दुकान व प्रिंटर', iconName: 'settings' },
  ];

  const currentItem = navItems.find((n) => n.id === activeTab) || navItems[0];

  const handleSelectTab = (id: ActiveTab) => {
    setActiveTab(id);
    setIsSideMenuOpen(false);
  };

  return (
    <>
      {/* 1. Desktop Left Sidebar (Visible on large screens when not forceMobile) */}
      <aside className={`no-print ${forceMobileLayout ? 'hidden' : 'hidden lg:flex'} flex-col w-64 bg-white dark:bg-slate-900 text-[#131b2e] dark:text-slate-100 shrink-0 shadow-lg border-r border-[#c0c9c0]/30 dark:border-slate-800 z-30 transition-colors duration-200 select-none`}>
        {/* Brand Header */}
        <div className="p-4 flex items-center gap-3 border-b border-[#c0c9c0]/30 dark:border-slate-800 bg-[#faf8ff] dark:bg-slate-900/90">
          <div className="w-11 h-11 rounded-2xl overflow-hidden shadow-sm ring-1 ring-[#c0c9c0]/40 shrink-0">
            <AppLogo className="w-full h-full object-cover" />
          </div>
          <div className="overflow-hidden min-w-0">
            <h1 className="font-extrabold text-base tracking-tight text-[#003820] dark:text-emerald-400 truncate">
              {shopName || 'Mohit Kirana'}
            </h1>
            <p className="text-[11px] text-[#006c49] dark:text-emerald-300 font-bold truncate">Kirana Flow POS • Offline</p>
          </div>
        </div>

        {/* 9 Navigation Modules */}
        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#707971]">
            Store Navigation (10 Modules)
          </div>
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl font-bold text-xs transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#006c49] text-white shadow-md shadow-[#006c49]/30'
                    : item.highlight
                    ? 'bg-[#6cf8bb]/30 text-[#003820] hover:bg-[#6cf8bb]/50'
                    : 'text-[#404942] hover:bg-[#eaedff] hover:text-[#131b2e]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`material-symbols-outlined text-[20px] shrink-0 ${
                      isActive ? 'text-white fill-icon' : item.highlight ? 'text-[#006c49]' : 'text-[#707971]'
                    }`}
                  >
                    {item.iconName}
                  </span>
                  <span className="truncate">{item.label}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.badgeSoon && (
                    <span className="px-1.5 py-0.5 text-[9px] font-black rounded-md bg-[#6e3900] text-[#ff9e47]">
                      {item.badgeSoon}
                    </span>
                  )}
                  {item.badge !== undefined && (
                    <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-[#ba1a1a] text-white shadow-xs">
                      {item.badge}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </nav>

        {/* Desktop Sidebar Footer */}
        <div className="p-4 border-t border-[#c0c9c0]/30 bg-[#faf8ff] space-y-2.5">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setShowSupportModal(true)}
              className="text-[11px] text-[#006c49] font-bold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">support_agent</span>
              <span>Nahata Support</span>
            </button>
            <div className="flex items-center gap-1">
              {onTriggerSync && (
                <button
                  onClick={onTriggerSync}
                  className={`w-8 h-8 rounded-xl bg-white border border-[#c0c9c0]/40 flex items-center justify-center text-[#006c49] hover:bg-[#eaedff] cursor-pointer ${
                    isSyncing ? 'animate-spin' : ''
                  }`}
                  title="Auto-Scan &amp; Verify Data"
                >
                  <span className="material-symbols-outlined text-[18px]">sync</span>
                </button>
              )}
              {isPinConfigured && onLockApp && (
                <button
                  onClick={onLockApp}
                  className="w-8 h-8 rounded-xl bg-white border border-[#c0c9c0]/40 flex items-center justify-center text-[#707971] hover:text-[#131b2e] hover:bg-[#eaedff] cursor-pointer"
                  title="Lock Application"
                >
                  <span className="material-symbols-outlined text-[18px]">lock</span>
                </button>
              )}
            </div>
          </div>

          {onLogout && (
            <button
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-[#ba1a1a] hover:bg-[#ffdad6] border border-[#ffdad6] transition-colors cursor-pointer"
              title="Logout and Lock Store Data"
            >
              <span className="material-symbols-outlined text-[16px]">logout</span>
              <span>Logout Store (लॉगआउट)</span>
            </button>
          )}
        </div>
      </aside>

      {/* 2. Top App Bar (Header in Stitch Kirana POS Style) */}
      <header className={`no-print ${forceMobileLayout ? 'fixed top-0 max-w-md inset-x-0 mx-auto' : 'fixed top-0 inset-x-0 lg:hidden'} h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl text-[#131b2e] dark:text-slate-100 flex items-center justify-between px-4 z-40 border-b border-[#c0c9c0]/30 dark:border-slate-800 shadow-xs transition-colors duration-200 select-none`}>
        <div className="flex items-center gap-3 min-w-0">
          {/* Hamburger Drawer Button */}
          <button
            onClick={() => setIsSideMenuOpen(true)}
            className="w-10 h-10 -ml-1.5 flex items-center justify-center rounded-xl text-[#404942] hover:text-[#131b2e] hover:bg-[#eaedff] active:scale-95 transition-all cursor-pointer"
            aria-label="Open Side Menu"
          >
            <span className="material-symbols-outlined text-[24px]">menu</span>
          </button>

          {/* Store Logo & Title */}
          <div
            className="flex items-center gap-2.5 cursor-pointer"
            onClick={() => handleSelectTab('dashboard')}
          >
            <div className="w-9 h-9 rounded-xl overflow-hidden ring-1 ring-[#c0c9c0]/30 shrink-0 shadow-xs">
              <AppLogo className="w-full h-full object-cover" />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-black text-sm text-[#003820] leading-tight tracking-tight truncate max-w-[130px] sm:max-w-[200px]">
                  {shopName || 'Mohit Kirana'}
                </span>
              </div>
              <span className="text-[11px] font-bold text-[#006c49] leading-tight truncate">
                {currentItem.label} ({currentItem.hindiLabel})
              </span>
            </div>
          </div>
        </div>

        {/* Header Right Action Buttons */}
        <div className="flex items-center gap-1 shrink-0">
          {onTriggerSync && (
            <button
              onClick={onTriggerSync}
              className={`w-9 h-9 flex items-center justify-center rounded-xl text-[#404942] hover:text-[#131b2e] hover:bg-[#eaedff] active:scale-95 transition-all cursor-pointer ${
                isSyncing ? 'animate-spin text-[#006c49]' : ''
              }`}
              title="Sync Database"
            >
              <span className="material-symbols-outlined text-[20px]">sync</span>
            </button>
          )}

          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-[#404942] hover:text-[#131b2e] hover:bg-[#eaedff] active:scale-95 transition-all cursor-pointer"
            title={isDarkMode ? 'Light Mode' : 'Dark Mode'}
          >
            <span className="material-symbols-outlined text-[20px]">
              {isDarkMode ? 'light_mode' : 'dark_mode'}
            </span>
          </button>

          <button
            onClick={() => handleSelectTab('settings')}
            className={`w-9 h-9 flex items-center justify-center rounded-xl active:scale-95 transition-all cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-[#006c49] text-white shadow-sm'
                : 'text-[#404942] hover:text-[#131b2e] hover:bg-[#eaedff]'
            }`}
            title="Settings"
          >
            <span className="material-symbols-outlined text-[20px]">settings</span>
          </button>

          <button
            onClick={() => handleSelectTab('settings')}
            className="w-8 h-8 rounded-full bg-[#003820] text-white flex items-center justify-center ml-1 shadow-xs cursor-pointer font-bold"
            title="Store Account"
          >
            <span className="material-symbols-outlined text-[17px]">person</span>
          </button>
        </div>
      </header>

      {/* 3. Mobile Side Navigation Drawer (Full 9-Page Suite + Support + Lock) */}
      {isSideMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs select-none lg:hidden"
          onClick={() => setIsSideMenuOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] bg-white dark:bg-slate-900 text-[#131b2e] dark:text-slate-100 min-h-screen p-5 space-y-4 shadow-2xl flex flex-col justify-between animate-in slide-in-from-left duration-200 border-r border-[#c0c9c0]/30 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#c0c9c0]/30">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl overflow-hidden shadow-xs ring-1 ring-[#c0c9c0]/30">
                    <AppLogo className="w-full h-full object-cover" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-[#003820]">Mohit Kirana</h3>
                    <p className="text-[11px] text-[#006c49] font-bold">Verified Store Outlet</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsSideMenuOpen(false)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="space-y-1 text-xs font-bold overflow-y-auto max-h-[60vh]">
                <span className="text-[10px] uppercase tracking-wider text-[#707971] px-2 block mb-1">
                  Store Navigation (10 Modules)
                </span>
                {navItems.map((item, idx) => {
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectTab(item.id)}
                      className={`w-full p-2.5 rounded-2xl flex items-center justify-between text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#006c49] text-white shadow-md'
                          : item.highlight
                          ? 'bg-[#6cf8bb]/30 text-[#003820]'
                          : 'text-[#131b2e] hover:bg-[#eaedff]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`material-symbols-outlined text-[20px] ${
                            isActive ? 'text-white fill-icon' : item.highlight ? 'text-[#006c49]' : 'text-[#006c49]'
                          }`}
                        >
                          {item.iconName}
                        </span>
                        <span>
                          {idx + 1}. {item.label} ({item.hindiLabel})
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {item.badgeSoon && (
                          <span className="px-1.5 py-0.5 text-[9px] font-black rounded-md bg-[#6e3900] text-[#ff9e47]">
                            {item.badgeSoon}
                          </span>
                        )}
                        {item.badge !== undefined && (
                          <span className="px-1.5 py-0.2 text-[10px] font-black rounded-full bg-[#ba1a1a] text-white">
                            {item.badge}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[#c0c9c0]/30 space-y-2">
              <button
                onClick={() => {
                  setIsSideMenuOpen(false);
                  setShowSupportModal(true);
                }}
                className="w-full p-2.5 rounded-2xl bg-[#ffdcc3] text-[#2f1500] font-bold text-xs flex items-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">support_agent</span>
                <span>Nahata Software Support</span>
              </button>

              {onLockApp && (
                <button
                  onClick={() => {
                    setIsSideMenuOpen(false);
                    onLockApp();
                  }}
                  className="w-full p-2.5 rounded-2xl bg-[#ffdad6] text-[#ba1a1a] font-bold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">lock</span>
                  <span>Lock POS Gate (स्क्रीन लॉक करें)</span>
                </button>
              )}

              {onLogout && (
                <button
                  onClick={() => {
                    setIsSideMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full p-2.5 rounded-2xl bg-rose-50 text-rose-700 font-bold text-xs flex items-center gap-2 cursor-pointer border border-rose-200"
                >
                  <span className="material-symbols-outlined text-[18px]">logout</span>
                  <span>Logout Store (लॉगआउट)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. Stitch Kirana Floating Bottom Dock (Mobile & Tablet) */}
      <nav
        id="bottomNavDock"
        className={`no-print ${forceMobileLayout ? 'fixed bottom-3 inset-x-3 max-w-md mx-auto' : 'fixed bottom-3 inset-x-3 max-w-md mx-auto lg:hidden'} z-40 select-none pb-safe`}
      >
        <div className="flex justify-around items-center h-16 px-1 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-xl border border-[#c0c9c0]/30 dark:border-slate-800">
          {/* Tab 1: Home / Dashboard */}
          <button
            onClick={() => handleSelectTab('dashboard')}
            className={`nav-tab-item flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] py-1 transition-all cursor-pointer ${
              activeTab === 'dashboard' ? 'text-[#006c49]' : 'text-[#707971] hover:text-[#006c49]'
            }`}
          >
            <div
              className={`tab-icon-wrap flex items-center justify-center px-3 py-1 rounded-full transition-colors ${
                activeTab === 'dashboard' ? 'bg-[#6cf8bb]/40 text-[#006c49]' : ''
              }`}
            >
              <span className={`material-symbols-outlined text-[22px] ${activeTab === 'dashboard' ? 'fill-icon' : ''}`}>
                storefront
              </span>
            </div>
            <span className={`text-[11px] mt-0.5 ${activeTab === 'dashboard' ? 'font-bold' : 'font-medium'}`}>
              Home
            </span>
          </button>

          {/* Tab 2: POS Billing */}
          <button
            onClick={() => handleSelectTab('pos')}
            className={`nav-tab-item flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] py-1 transition-all cursor-pointer ${
              activeTab === 'pos' ? 'text-[#006c49]' : 'text-[#707971] hover:text-[#006c49]'
            }`}
          >
            <div
              className={`tab-icon-wrap relative flex items-center justify-center px-3 py-1 rounded-full transition-colors ${
                activeTab === 'pos' ? 'bg-[#6cf8bb]/40 text-[#006c49]' : ''
              }`}
            >
              <span className={`material-symbols-outlined text-[22px] ${activeTab === 'pos' ? 'fill-icon' : ''}`}>
                point_of_sale
              </span>
            </div>
            <span className={`text-[11px] mt-0.5 ${activeTab === 'pos' ? 'font-bold' : 'font-medium'}`}>
              POS Bill
            </span>
          </button>

          {/* Tab 3: Stock Inventory */}
          <button
            onClick={() => handleSelectTab('inventory')}
            className={`nav-tab-item flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] py-1 transition-all cursor-pointer ${
              activeTab === 'inventory' ? 'text-[#006c49]' : 'text-[#707971] hover:text-[#006c49]'
            }`}
          >
            <div
              className={`tab-icon-wrap relative flex items-center justify-center px-3 py-1 rounded-full transition-colors ${
                activeTab === 'inventory' ? 'bg-[#6cf8bb]/40 text-[#006c49]' : ''
              }`}
            >
              <span className={`material-symbols-outlined text-[22px] ${activeTab === 'inventory' ? 'fill-icon' : ''}`}>
                inventory_2
              </span>
              {lowStockCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 py-0.2 min-w-[16px] text-center rounded-full bg-[#ba1a1a] text-white text-[10px] font-bold">
                  {lowStockCount}
                </span>
              )}
            </div>
            <span className={`text-[11px] mt-0.5 ${activeTab === 'inventory' ? 'font-bold' : 'font-medium'}`}>
              Stock
            </span>
          </button>

          {/* Tab 4: Udhar Khata */}
          <button
            onClick={() => handleSelectTab('udhar')}
            className={`nav-tab-item flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] py-1 transition-all cursor-pointer ${
              activeTab === 'udhar' ? 'text-[#006c49]' : 'text-[#707971] hover:text-[#006c49]'
            }`}
          >
            <div
              className={`tab-icon-wrap flex items-center justify-center px-3 py-1 rounded-full transition-colors ${
                activeTab === 'udhar' ? 'bg-[#6cf8bb]/40 text-[#006c49]' : ''
              }`}
            >
              <span className={`material-symbols-outlined text-[22px] ${activeTab === 'udhar' ? 'fill-icon' : ''}`}>
                menu_book
              </span>
            </div>
            <span className={`text-[11px] mt-0.5 ${activeTab === 'udhar' ? 'font-bold' : 'font-medium'}`}>
              Udhar
            </span>
          </button>

          {/* Tab 5: More Menu (Opens Drawer with All 9 Pages) */}
          <button
            onClick={() => setIsSideMenuOpen(true)}
            className="nav-tab-item flex-1 flex flex-col items-center justify-center min-w-[44px] min-h-[44px] py-1 transition-all text-[#707971] hover:text-[#006c49] cursor-pointer"
          >
            <div className="tab-icon-wrap relative flex items-center justify-center px-3 py-1 rounded-full">
              <span className="material-symbols-outlined text-[22px]">apps</span>
            </div>
            <span className="text-[11px] font-medium mt-0.5">More (10)</span>
          </button>
        </div>
      </nav>

      {/* 5. Support / Contact Modal */}
      {showSupportModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl text-[#131b2e] border border-[#c0c9c0]/40">
            <div className="flex items-center justify-between pb-3 border-b border-[#c0c9c0]/30">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[22px] text-[#6e3900]">support_agent</span>
                <h3 className="font-bold text-base text-[#003820]">Nahata Software</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSupportModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed">
              <div className="p-3.5 rounded-2xl bg-[#ffdcc3]/50 text-[#2f1500] border border-[#ffb77d]/40">
                <p className="font-bold">Software Development &amp; Licensing Support</p>
                <p className="text-[11px] text-[#6e3900] mt-0.5">
                  Owner: <strong>Krushna Jain</strong>
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <a
                  href="mailto:krushnajain79@gmail.com?subject=Mohit%20Kirana%20-%20Software%20Support"
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#006c49] hover:bg-[#005236] text-white font-bold transition-all shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">mail</span>
                  <span>Email: krushnajain79@gmail.com</span>
                </a>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => setShowSupportModal(false)}
                className="text-xs text-slate-500 font-bold hover:text-slate-800 cursor-pointer"
              >
                Close (बंद करें)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
