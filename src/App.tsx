import React, { useState, useEffect, Suspense, lazy } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, initializeDatabase, autoScanAndSyncData } from './db';
import { setupAutoOnlineSync, syncBidirectional, signOutOwnerFromSupabase } from './db/supabaseSync';
import type { Invoice, StoreSettings } from './types';
import { Navigation, type ActiveTab } from './components/Navigation';
import { StoreAuthGate, checkIsAuthenticated, clearAuthSession } from './components/StoreAuthGate';
import { safeStorage } from './utils/storage';
import { DownloadCloud, X, CheckCircle2 } from 'lucide-react';

// Lazy-load all secondary & heavy views/modals so initial boot is near-instant
const DashboardView = lazy(() => import('./views/DashboardView').then((m) => ({ default: m.DashboardView })));
const POSBillingView = lazy(() => import('./views/POSBillingView').then((m) => ({ default: m.POSBillingView })));
const InventoryView = lazy(() => import('./views/InventoryView').then((m) => ({ default: m.InventoryView })));
const CustomerManagementView = lazy(() => import('./views/CustomerManagementView').then((m) => ({ default: m.CustomerManagementView })));
const UdharKhataView = lazy(() => import('./views/UdharKhataView').then((m) => ({ default: m.UdharKhataView })));
const PurchasesView = lazy(() => import('./views/PurchasesView').then((m) => ({ default: m.PurchasesView })));
const ReportsView = lazy(() => import('./views/ReportsView').then((m) => ({ default: m.ReportsView })));
const SettingsView = lazy(() => import('./views/SettingsView').then((m) => ({ default: m.SettingsView })));
const CreditScoreView = lazy(() => import('./views/CreditScoreView').then((m) => ({ default: m.CreditScoreView })));
const ReceiptModal = lazy(() => import('./components/ReceiptModal').then((m) => ({ default: m.ReceiptModal })));
const PinLockModal = lazy(() => import('./components/PinLockModal').then((m) => ({ default: m.PinLockModal })));
const CustomerPortalView = lazy(() => import('./views/CustomerPortalView').then((m) => ({ default: m.CustomerPortalView })));

function parseCustomerPortalRoute(): { isPortal: boolean; initialUsername: string } {
  if (typeof window === 'undefined') return { isPortal: false, initialUsername: '' };
  const hash = (window.location.hash || '').trim();
  const path = (window.location.pathname || '').trim();

  if (hash.toLowerCase().startsWith('#/c/')) {
    const slug = hash.slice(4).split('/')[0].split('?')[0];
    return { isPortal: true, initialUsername: slug || '' };
  }
  if (hash.toLowerCase() === '#/c' || hash.toLowerCase().startsWith('#/customer')) {
    return { isPortal: true, initialUsername: '' };
  }
  if (path.toLowerCase().startsWith('/customer')) {
    const parts = path.split('/').filter(Boolean);
    return { isPortal: true, initialUsername: parts[1] || '' };
  }
  return { isPortal: false, initialUsername: '' };
}

const ViewLoader = () => (
  <div className="space-y-4 animate-pulse py-4">
    <div className="h-28 rounded-3xl bg-emerald-900/10 dark:bg-slate-800" />
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80" />
      <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80" />
      <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80" />
      <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80" />
    </div>
    <div className="h-48 rounded-2xl bg-slate-200/60 dark:bg-slate-800/60" />
  </div>
);

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isDarkMode, setIsDarkMode] = useState(() => {
    try {
      const saved = safeStorage.getItem('kirana_theme');
      if (saved !== null) return saved === 'dark';
    } catch {}
    return false; // Default to Light Mode
  });
  const [activeReceiptInvoice, setActiveReceiptInvoice] = useState<Invoice | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);

  // Auto-scan & Data Sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  // Quick navigation helpers
  const [openProductModalOnNav, setOpenProductModalOnNav] = useState(false);
  const [openCustomerModalOnNav, setOpenCustomerModalOnNav] = useState(false);
  const [posPreselectedCustomerId, setPosPreselectedCustomerId] = useState<number | null>(null);
  const [creditScoreCustomerId, setCreditScoreCustomerId] = useState<number | null>(null);

  // Live App Store Authentication (Mohit Kirana Private Access)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => checkIsAuthenticated());
  const [portalRoute, setPortalRoute] = useState<{ isPortal: boolean; initialUsername: string }>(() =>
    parseCustomerPortalRoute()
  );

  // Security Lock
  const [isAppLocked, setIsAppLocked] = useState(false);

  // Track hash/path changes for Customer Self-Service Portal route (#/c/... or #/customer)
  useEffect(() => {
    const syncRoute = () => setPortalRoute(parseCustomerPortalRoute());
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const handleLogout = () => {
    clearAuthSession();
    signOutOwnerFromSupabase().catch(() => {});
    setIsAuthenticated(false);
  };

  // PWA Install prompt event
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);

  const handleTriggerSync = async () => {
    if (!isAuthenticated) return;
    setIsSyncing(true);
    try {
      const res = await autoScanAndSyncData();
      if (res.success) {
        setSyncStatus(res.message);
        setTimeout(() => setSyncStatus(null), 3500);
      }
    } catch (err) {
      console.error('Data sync failed:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  // 1. Initialize local offline IndexedDB schema on mount
  useEffect(() => {
    initializeDatabase().catch(console.error);

    // Listen for beforeinstallprompt for PWA
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstallBanner(true);
    };
    const handleNavTabChange = (e: Event) => {
      const targetTab = (e as CustomEvent<ActiveTab>).detail;
      if (targetTab) {
        setActiveTab(targetTab);
      }
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('nav-tab-change', handleNavTabChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('nav-tab-change', handleNavTabChange);
    };
  }, []);

  // 2. Cloud Sync, Idle Prefetch & Realtime Listeners: ONLY runs when user is verified/authenticated AND NOT in Customer Portal route
  useEffect(() => {
    if (!isAuthenticated || portalRoute.isPortal) return;

    // Defer cloud sync slightly so UI & IndexedDB paint first with zero main-thread stutter
    const initialSyncTimer = setTimeout(async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          const res = await syncBidirectional();
          if (res.success && res.syncedCounts) {
            setSyncStatus(`Cloud sync: ${res.syncedCounts.products} items & ${res.syncedCounts.customers} parties synced!`);
            setTimeout(() => setSyncStatus(null), 3500);
          }
        } catch (e) {
          console.warn('Initial cloud sync warning:', e);
        }
      }
    }, 450);

    // Pre-warm primary POS & Inventory views quietly in the background after initial paint
    const prefetchTimer = setTimeout(() => {
      import('./views/POSBillingView').catch(() => {});
      import('./views/InventoryView').catch(() => {});
    }, 1200);

    // Setup automatic background sync & realtime listeners to Supabase
    setupAutoOnlineSync((status) => {
      if (status.message) {
        setSyncStatus(status.message);
        setTimeout(() => setSyncStatus(null), 4000);
      }
    });

    // Periodic 45-second heartbeat cloud sync when online & authenticated
    const syncInterval = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        syncBidirectional().catch(() => {});
      }
    }, 45 * 1000);

    return () => {
      clearTimeout(initialSyncTimer);
      clearTimeout(prefetchTimer);
      clearInterval(syncInterval);
    };
  }, [isAuthenticated, portalRoute.isPortal]);

  // Theme effect: persist & update root <html> class
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      safeStorage.setItem('kirana_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      safeStorage.setItem('kirana_theme', 'light');
    }
  }, [isDarkMode]);

  // Live Query Store Settings & lightweight nav badges (skip scanning while on login screen)
  const settingsArray = useLiveQuery(
    (): Promise<StoreSettings[]> =>
      isAuthenticated ? db.storeSettings.toArray() : Promise.resolve([] as StoreSettings[]),
    [isAuthenticated]
  ) || [];
  const settings: StoreSettings = settingsArray[0] || DEFAULT_SETTINGS;

  const lowStockCount = useLiveQuery(
    (): Promise<number> =>
      isAuthenticated
        ? db.products.filter((p) => !p.isArchived && p.stockQuantity <= p.minStockThreshold).count()
        : Promise.resolve(0),
    [isAuthenticated]
  ) ?? 0;

  const totalUdhar = useLiveQuery(
    async () => {
      if (!isAuthenticated) return 0;
      const list = await db.customers.toArray();
      return list.reduce((sum, c) => sum + (c.outstandingUdhar || 0), 0);
    },
    [isAuthenticated]
  ) ?? 0;

  const handleOpenReceipt = (invoice: Invoice) => {
    setActiveReceiptInvoice(invoice);
    setIsReceiptOpen(true);
  };

  const handlePwaInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setShowInstallBanner(false);
      }
      setDeferredPrompt(null);
    }
  };

  if (portalRoute.isPortal) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#faf8ff] flex items-center justify-center text-sm font-bold text-[#003820]">Loading Customer Portal...</div>}>
        <CustomerPortalView
          initialUsername={portalRoute.initialUsername}
          onExitPortal={() => {
            window.location.hash = '';
            if (window.location.pathname.toLowerCase().startsWith('/customer')) {
              window.history.replaceState(null, '', '/');
            }
            setPortalRoute({ isPortal: false, initialUsername: '' });
          }}
        />
      </Suspense>
    );
  }

  if (!isAuthenticated) {
    return <StoreAuthGate onSuccess={() => setIsAuthenticated(true)} />;
  }

  const isForcedMobile = Boolean(settings.forceMobileLayout);

  return (
    <div className={`min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased ${
      isForcedMobile
        ? 'flex justify-center p-0 sm:py-4'
        : 'flex flex-col lg:flex-row'
    }`}>
      <div className={`w-full min-h-screen flex ${
        isForcedMobile
          ? 'max-w-md bg-slate-50 dark:bg-slate-900 shadow-2xl border-x border-slate-200 dark:border-slate-800 flex-col relative pb-16'
          : 'flex-col lg:flex-row'
      }`}>
        {/* Navigation (Sidebar on Desktop, Bottom bar on mobile) */}
        <Navigation
          activeTab={activeTab}
          setActiveTab={(tab) => {
            setActiveTab(tab);
            setOpenProductModalOnNav(false);
            setOpenCustomerModalOnNav(false);
          }}
          shopName={settings.shopName}
          isDarkMode={isDarkMode}
          setIsDarkMode={setIsDarkMode}
          onLockApp={() => setIsAppLocked(true)}
          isPinConfigured={Boolean(settings.pinEnabled && settings.ownerPin)}
          lowStockCount={lowStockCount}
          totalUdhar={totalUdhar}
          onTriggerSync={handleTriggerSync}
          isSyncing={isSyncing}
          forceMobileLayout={isForcedMobile}
          onLogout={handleLogout}
        />

        {/* Main Content Area */}
        <main className={`flex-1 flex flex-col min-w-0 overflow-x-hidden ${isForcedMobile ? 'pt-16' : 'pt-16 lg:pt-0'} pb-28 lg:pb-8 bg-[#faf8ff] dark:bg-slate-950 text-[#131b2e] dark:text-slate-100 transition-colors duration-200`}>
          {/* Nahata Software Fees Notice Banner (Stitch Kirana POS style) */}
          <div className="no-print bg-[#ffdcc3] text-[#2f1500] px-3.5 py-2 text-xs font-medium shadow-xs flex flex-wrap items-center justify-between gap-2 border-b border-[#ffb77d]/40">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-[#6e3900] shrink-0">report_problem</span>
              <span className="leading-snug text-[11px] sm:text-xs">
                <strong className="text-[#6e3900]">Notice / सूचना:</strong> Please pay the software fees to our company <strong>Nahata Software</strong> (Owner: <strong>Krushna Jain</strong>) by contacting them.
                <span className="hidden md:inline text-[#6e3900]/80 ml-1.5 font-normal">
                  (कृपया सॉफ्टवेयर फीस के लिए नाहटा सॉफ्टवेयर के मालिक कृष्णा जैन से संपर्क करें।)
                </span>
              </span>
            </div>
            <a
              href="mailto:krushnajain79@gmail.com?subject=Mohit%20Kirana%20-%20Software%20Fees%20Payment&body=Hello%20Krushna%20Jain%2C%0A%0AI%20am%20contacting%20you%20regarding%20the%20software%20fees%20payment%20for%20Mohit%20Kirana."
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-white text-[#2f1500] hover:bg-amber-50 rounded-full font-bold text-[11px] shadow-xs shrink-0 transition-all cursor-pointer ml-auto border border-[#ffb77d]/40"
            >
              <span className="material-symbols-outlined text-[14px] text-[#6e3900]">call</span>
              <span>Contact Owner</span>
            </a>
          </div>

          {/* Sync Status Banner */}
          {syncStatus && (
            <div className="no-print bg-emerald-600 text-white px-4 py-2 flex items-center justify-between text-xs font-semibold shadow-md animate-in fade-in duration-150">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
                <span>{syncStatus}</span>
              </div>
              <button
                onClick={() => setSyncStatus(null)}
                className="p-1 text-emerald-200 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* PWA Install Banner */}
          {showInstallBanner && (
            <div className="no-print bg-kirana-800 text-white px-4 py-2.5 flex items-center justify-between text-xs font-medium shadow-md">
              <div className="flex items-center gap-2">
                <DownloadCloud className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>Install <strong>Mohit Kirana</strong> app for 1-tap offline desktop/mobile access!</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePwaInstall}
                  className="px-3 py-1 bg-white text-kirana-900 rounded-lg font-bold text-[11px] shadow-sm hover:bg-kirana-50"
                >
                  Install App
                </button>
                <button
                  onClick={() => setShowInstallBanner(false)}
                  className="p-1 text-kirana-200 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Tab Views */}
          <div className={`flex-1 w-full mx-auto ${isForcedMobile ? 'p-3' : 'p-4 sm:p-6 lg:p-8 max-w-7xl'}`}>
            <Suspense fallback={<ViewLoader />}>
              {activeTab === 'dashboard' && (
                <DashboardView
                  setActiveTab={setActiveTab}
                  onOpenReceipt={handleOpenReceipt}
                  onQuickNewProduct={() => {
                    setOpenProductModalOnNav(true);
                    setActiveTab('inventory');
                  }}
                  onQuickNewCustomer={() => {
                    setOpenCustomerModalOnNav(true);
                    setActiveTab('customers');
                  }}
                  settings={settings}
                />
              )}

              {activeTab === 'pos' && (
                <POSBillingView
                  settings={settings}
                  onOpenReceipt={handleOpenReceipt}
                  preselectedCustomerId={posPreselectedCustomerId}
                />
              )}

              {activeTab === 'inventory' && (
                <InventoryView
                  settings={settings}
                  openNewProductModalOnMount={openProductModalOnNav}
                />
              )}

              {activeTab === 'customers' && (
                <CustomerManagementView
                  settings={settings}
                  onOpenReceipt={handleOpenReceipt}
                  onStartPosWithCustomer={(customerId) => {
                    setPosPreselectedCustomerId(customerId);
                    setActiveTab('pos');
                  }}
                  openNewCustomerModalOnMount={openCustomerModalOnNav}
                  setActiveTab={setActiveTab}
                  onInspectCreditScore={(customerId) => {
                    setCreditScoreCustomerId(customerId);
                    setActiveTab('credit-score');
                  }}
                />
              )}

              {activeTab === 'udhar' && (
                <UdharKhataView
                  settings={settings}
                  setActiveTab={setActiveTab}
                  onInspectCreditScore={(customerId) => {
                    setCreditScoreCustomerId(customerId);
                    setActiveTab('credit-score');
                  }}
                />
              )}

              {activeTab === 'credit-score' && (
                <CreditScoreView
                  settings={settings}
                  setActiveTab={setActiveTab}
                  preselectedCustomerId={creditScoreCustomerId}
                />
              )}

              {activeTab === 'purchases' && <PurchasesView settings={settings} />}

              {activeTab === 'reports' && (
                <ReportsView
                  settings={settings}
                  onOpenReceipt={handleOpenReceipt}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  settings={settings}
                  isDarkMode={isDarkMode}
                  setIsDarkMode={setIsDarkMode}
                  onSettingsUpdated={() => {
                    // Settings auto-update via Dexie live query
                  }}
                />
              )}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Global Receipt Print / Share Modal */}
      {isReceiptOpen && (
        <Suspense fallback={null}>
          <ReceiptModal
            isOpen={isReceiptOpen}
            onClose={() => setIsReceiptOpen(false)}
            invoice={activeReceiptInvoice}
            settings={settings}
            onInvoiceUpdated={(updated) => setActiveReceiptInvoice(updated)}
          />
        </Suspense>
      )}

      {/* PIN Lock Screen Modal */}
      {isAppLocked && (
        <Suspense fallback={null}>
          <PinLockModal
            isLocked={isAppLocked}
            correctPin={settings.ownerPin || ''}
            shopName={settings.shopName}
            onUnlock={() => setIsAppLocked(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
