import { useState, useEffect } from 'react';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useAuth } from './context/AuthContext';
import { useSettings } from './context/SettingsContext';
import { useMaterials } from './context/MaterialsContext';
import { useAuditLog } from './context/AuditLogContext';
import { LoginView } from './views/Auth/LoginView';
import { AppHeader } from './components/layout/AppHeader';
import { AppSidebar } from './components/layout/AppSidebar';
import { AppRouter } from './components/layout/AppRouter';
import { TrialStatusBanner } from './components/layout/TrialStatusBanner';
import { PrintPreviewModal } from './components/print';
import { useRealtimeSync } from './hooks/useRealtimeSync';
import { usePrintManager } from './hooks/usePrintManager';
import { useBadgeCounters } from './hooks/useBadgeCounters';
import { useUIPreferences } from './hooks/useUIPreferences';

export default function App() {
  const { currentUser, logout, hasPermission, users, tenantProfile } = useAuth();
  const { appSettings, setAppSettings } = useSettings();
  useUIPreferences(appSettings?.brandAccent);
  const { worksOf } = useMaterials();
  const { logs } = useAuditLog();

  const [activeTab, setActiveTab] = useLocalStorage('shams_activeTab', 'dashboard');
  const [hrRefreshKey, setHrRefreshKey] = useState(0);
  const [tabStates, setTabStates] = useState<Record<string, string>>({});
  const viewState = tabStates[activeTab] || 'list';
  const setViewState = (state: string, targetTab?: string) =>
    setTabStates((prev) => ({ ...prev, [targetTab || activeTab]: state }));

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [selectedWorkId, setSelectedWorkId] = useState<string | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<import('./types').Invoice | null>(null);
  const [purchasesSupplierFilter, setPurchasesSupplierFilter] = useState('');

  // Sub-tabs
  const [purchasesSubTab, setPurchasesSubTab] = useLocalStorage<'invoices' | 'suppliers'>(
    'shams_purchases_subtab',
    'invoices'
  );
  const [customersSubTab, setCustomersSubTab] = useLocalStorage<'customers' | 'drivers'>(
    'shams_customers_subtab',
    'customers'
  );
  const [estimatesSubTab, setEstimatesSubTab] = useLocalStorage<'estimates' | 'categories'>(
    'shams_estimates_subtab',
    'estimates'
  );
  const [materialsSubTab, setMaterialsSubTab] = useLocalStorage<'materials' | 'worksOf'>(
    'shams_materials_subtab',
    'materials'
  );

  // Backward-compatibility redirect for legacy stored tabs
  useEffect(() => {
    if (activeTab === 'suppliers') {
      setActiveTab('purchases');
      setPurchasesSubTab('suppliers');
    } else if (activeTab === 'drivers') {
      setActiveTab('customers');
      setCustomersSubTab('drivers');
    } else if (activeTab === 'estimateCategories') {
      setActiveTab('estimates');
      setEstimatesSubTab('categories');
    } else if (activeTab === 'worksOf') {
      setActiveTab('materials');
      setMaterialsSubTab('worksOf');
    }
  }, [activeTab]);

  const { getNewCount } = useBadgeCounters(activeTab);
  const realtime = useRealtimeSync();
  const printMgr = usePrintManager({
    onSilentExportComplete: () => {
      if (activeTab === 'invoices') {
        setEditingInvoice(null);
      }
    },
  });

  const isTabPermitted = (tab: string) => {
    if (tab === 'purchases') return hasPermission('purchases', 'view') || hasPermission('suppliers', 'view');
    if (tab === 'customers') return hasPermission('customers', 'view') || hasPermission('drivers', 'view');
    if (tab === 'estimates') return hasPermission('estimates', 'view') || hasPermission('estimateCategories', 'view');
    if (tab === 'materials') return hasPermission('materials', 'view') || hasPermission('worksOf', 'view');
    return hasPermission(tab, 'view');
  };

  const isPermitted = isTabPermitted(activeTab);

  if (printMgr.printData) {
    return (
      <PrintPreviewModal
        printData={printMgr.printData}
        setPrintData={printMgr.setPrintData}
        appSettings={appSettings}
        setAppSettings={setAppSettings}
        worksOf={worksOf}
        users={users}
        currentUser={currentUser}
        logs={logs}
        printStats={printMgr.printStats}
        excludedPages={printMgr.excludedPages}
        setExcludedPages={printMgr.setExcludedPages}
        isExportingPDF={printMgr.isExportingPDF}
        showPrintScaleSettings={printMgr.showPrintScaleSettings}
        setShowPrintScaleSettings={printMgr.setShowPrintScaleSettings}
        mobileFitWidth={printMgr.mobileFitWidth}
        setMobileFitWidth={printMgr.setMobileFitWidth}
        isMobileDevice={printMgr.isMobileDevice}
        handleExportPDFBrowser={printMgr.handleExportPDFBrowser}
        handlePrintDirect={printMgr.handlePrintDirect}
      />
    );
  }

  if (!currentUser) return <LoginView />;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex print:hidden" dir="rtl">
      <AppHeader
        migrationToast={realtime.migrationToast}
        setMigrationToast={realtime.setMigrationToast}
        syncErrorMessage={realtime.syncErrorMessage}
        setSyncErrorMessage={realtime.setSyncErrorMessage}
        serverOnline={realtime.serverOnline}
        onRetryConnection={realtime.retryConnection}
        onOpenSidebar={() => setIsSidebarOpen(true)}
      />

      <AppSidebar
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
        logout={logout}
        hasPermission={hasPermission}
        getNewCount={getNewCount}
        onRefreshHr={() => setHrRefreshKey((prev) => prev + 1)}
      />

      <main className="flex-1 p-4 md:p-8 md:mr-64 min-h-screen pt-20 md:pt-8 w-full">
        <div className="w-full xl:max-w-[1400px] 2xl:max-w-[1800px] mx-auto">
          <TrialStatusBanner
            tenantProfile={tenantProfile}
            onOpenSettings={() => setActiveTab('settings')}
            onOpenBilling={currentUser.role === 'admin' ? () => setActiveTab('billing') : undefined}
          />
          <AppRouter
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            isPermitted={isPermitted}
            hasPermission={hasPermission}
            viewState={viewState}
            setViewState={setViewState}
            setTabStates={setTabStates}
            editingInvoice={editingInvoice}
            setEditingInvoice={setEditingInvoice}
            selectedWorkId={selectedWorkId}
            setSelectedWorkId={setSelectedWorkId}
            purchasesSubTab={purchasesSubTab}
            setPurchasesSubTab={setPurchasesSubTab}
            customersSubTab={customersSubTab}
            setCustomersSubTab={setCustomersSubTab}
            estimatesSubTab={estimatesSubTab}
            setEstimatesSubTab={setEstimatesSubTab}
            materialsSubTab={materialsSubTab}
            setMaterialsSubTab={setMaterialsSubTab}
            purchasesSupplierFilter={purchasesSupplierFilter}
            setPurchasesSupplierFilter={setPurchasesSupplierFilter}
            hrRefreshKey={hrRefreshKey}
            printStats={printMgr.printStats}
          />
        </div>
      </main>
    </div>
  );
}
