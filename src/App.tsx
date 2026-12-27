import { useState, useCallback, useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { useSettings } from './context/SettingsContext';
import { useMaterials } from './context/MaterialsContext';
import { useAuditLog } from './context/AuditLogContext';
import { useNavigation, isTabPermittedForNavigation } from './context/NavigationContext';
import { PublicEntry } from './views/Landing/PublicEntry';
import { markReturningUser } from './views/Landing/landingVisibility';
import { AppHeader } from './components/layout/AppHeader';
import { AppSidebar } from './components/layout/AppSidebar';
import { AppTopbar } from './components/layout/AppTopbar';
import { CommandPalette } from './components/layout/CommandPalette';
import { useAppNav } from './components/layout/useAppNav';
import { AppRouter } from './components/layout/AppRouter';
import { PunchAlertBanner } from './components/layout/PunchAlertBanner';
import { TrialStatusBanner } from './components/layout/TrialStatusBanner';
import { PrintPreviewModal } from './components/print';
import { useRealtimeSync } from './hooks/useRealtimeSync';
import { usePrintManager } from './hooks/usePrintManager';
import { useBadgeCounters } from './hooks/useBadgeCounters';
import { useUIPreferences } from './hooks/useUIPreferences';
import { GuideHost } from './components/guide/GuideHost';
import { useGuideState } from './components/guide/useGuideState';
import { useNoSections } from './components/guide/useNoSections';
import { resolveGuideKey } from './config/pageGuides';
import { resolveViewFeature } from './config/featureMap';
import { resolveEstimatesSubTab } from './context/navigationHelpers';
import { useSubscription } from './context/SubscriptionContext';

export default function App() {
  const { currentUser, logout, hasPermission, users, tenantProfile } = useAuth();
  const { appSettings, setAppSettings } = useSettings();
  useUIPreferences(appSettings?.brandAccent);
  const { worksOf } = useMaterials();
  const { logs } = useAuditLog();

  const { activeTab, navParams, navigate } = useNavigation();
  const { hasFeature, isLoading: subLoading } = useSubscription();
  const [hrRefreshKey, setHrRefreshKey] = useState(0);
  const [tabStates, setTabStates] = useState<Record<string, string>>({});
  const viewState = tabStates[activeTab] || 'list';
  const setViewState = (state: string, targetTab?: string) =>
    setTabStates((prev) => ({ ...prev, [targetTab || activeTab]: state }));

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const refreshHr = useCallback(() => setHrRefreshKey((prev) => prev + 1), []);
  const navUserKey = currentUser ? `${currentUser.tenantId ?? 'platform'}:${currentUser.id}` : null;
  const nav = useAppNav({ hasPermission, role: currentUser?.role, userKey: navUserKey, onRefreshHr: refreshHr });
  const guide = useGuideState(navUserKey);
  const sections = useNoSections(navUserKey, worksOf.length, hasPermission('estimates', 'create'));
  const [selectedWorkId, setSelectedWorkId] = useState<string | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<import('./types').Invoice | null>(null);

  const handleSetActiveTab = useCallback((tab: string) => navigate(tab), [navigate]);

  const { getNewCount } = useBadgeCounters(activeTab);
  const realtime = useRealtimeSync();
  const printMgr = usePrintManager({
    onSilentExportComplete: () => {
      if (activeTab === 'invoices') {
        setEditingInvoice(null);
      }
    },
  });

  useEffect(() => {
    if (!currentUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentUser]);

  useEffect(() => {
    // Next time this browser is signed out it opens the login form instead of the landing page.
    if (currentUser) markReturningUser();
  }, [currentUser]);

  const isPermitted = isTabPermittedForNavigation(activeTab, hasPermission, true);
  const pageFeature = resolveViewFeature(activeTab);
  const isPageOpen = isPermitted && !subLoading && (!pageFeature || hasFeature(pageFeature));
  const guideKey = isPageOpen
    ? resolveGuideKey(activeTab, viewState, resolveEstimatesSubTab(navParams.estimatesSubTab, hasPermission))
    : null;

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

  if (!currentUser) return <PublicEntry />;

  return (
    <div className="min-h-screen bg-surface-app text-ink font-sans flex print:hidden">
      <AppHeader
        migrationToast={realtime.migrationToast}
        setMigrationToast={realtime.setMigrationToast}
        syncErrorMessage={realtime.syncErrorMessage}
        setSyncErrorMessage={realtime.setSyncErrorMessage}
        serverOnline={realtime.serverOnline}
        onRetryConnection={realtime.retryConnection}
        onOpenSidebar={() => setIsSidebarOpen(true)}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenHelp={() => setIsHelpOpen(true)}
      />

      <AppSidebar
        isSidebarOpen={isSidebarOpen}
        setIsSidebarOpen={setIsSidebarOpen}
        currentUser={currentUser}
        logout={logout}
        getNewCount={getNewCount}
        nav={nav}
      />

      <CommandPalette
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        items={nav.commands}
        onSelect={(item) => nav.openTab(item.id, item.params)}
      />

      <GuideHost
        guide={guide}
        pageKey={guideKey}
        context={{ can: hasPermission, noSections: sections.noSections }}
        contextReady={sections.checked}
        displayName={currentUser.displayName}
        helpOpen={isHelpOpen}
        onCloseHelp={() => setIsHelpOpen(false)}
        onOpenTab={handleSetActiveTab}
      />

      <main data-app-main className="flex-1 min-w-0 md:ms-64 min-h-screen pt-16 md:pt-0">
        <AppTopbar
          currentUser={currentUser}
          serverOnline={realtime.serverOnline}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenHelp={() => setIsHelpOpen(true)}
        />
        <div className="w-full xl:max-w-[1400px] 2xl:max-w-[1800px] mx-auto p-4 md:p-8">
          <TrialStatusBanner
            tenantProfile={tenantProfile}
            onOpenSettings={() => handleSetActiveTab('settings')}
            onOpenBilling={currentUser.role === 'admin' ? () => handleSetActiveTab('billing') : undefined}
          />
          <PunchAlertBanner onOpenSettings={() => nav.openTab('hr', { hrTab: 'zk_settings' })} />
          <AppRouter
            isPermitted={isPermitted}
            hasPermission={hasPermission}
            viewState={viewState}
            setViewState={setViewState}
            setTabStates={setTabStates}
            editingInvoice={editingInvoice}
            setEditingInvoice={setEditingInvoice}
            selectedWorkId={selectedWorkId}
            setSelectedWorkId={setSelectedWorkId}
            hrRefreshKey={hrRefreshKey}
            printStats={printMgr.printStats}
          />
        </div>
      </main>
    </div>
  );
}
