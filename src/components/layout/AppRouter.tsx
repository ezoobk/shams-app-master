import React, { Suspense, lazy } from 'react';
import { FileText, Tags, LayoutTemplate, Building2, Users, BookOpen, LayoutDashboard, Package, Layers, ShieldOff } from 'lucide-react';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { SubTabNav } from '../ui/SubTabNav';
import { LoadingSkeleton } from '../ui/LoadingSkeleton';
import { useSubscription } from '../../context/SubscriptionContext';
import { useNavigation } from '../../context/NavigationContext';

import { DashboardView } from '../../views/Dashboard/DashboardView';
import { EstimatesView } from '../../views/Estimates/EstimatesView';
import { EstimateCategoriesView } from '../../views/Estimates/EstimateCategoriesView';
import { WorkTemplatesView } from '../../views/WorkTemplates/WorkTemplatesView';
import { CostCalculatorView } from '../../views/Estimates/CostCalculatorView';
import { WorkOrdersView } from '../../views/WorkOrders/WorkOrdersView';
import { OutboundLogView } from '../../views/Invoices/OutboundLogView';
import { InvoiceEditorView } from '../../views/Invoices/InvoiceEditorView';
import { PosView } from '../../views/Pos/PosView';
import { PurchasesView } from '../../views/Purchases/PurchasesView';
import { SuppliersView } from '../../views/Suppliers/SuppliersView';
import { CustomersView } from '../../views/Customers/CustomersView';
import { PaymentsView } from '../../views/Payments/PaymentsView';
import { GeneralAccountsView } from '../../views/GeneralAccounts/GeneralAccountsView';
import { AccountsOverview } from '../../views/Accounts/AccountsOverview';
import { MaterialsView } from '../../views/Materials/MaterialsView';
import { WorksOfView } from '../../views/WorksOf/WorksOfView';
import { SettingsView } from '../../views/Settings/SettingsView';
import { UsersView } from '../../views/Auth/UsersView';
import { AuditLogView } from '../../views/Audit/AuditLogView';
import { SubscriptionBillingView } from '../../views/Billing/SubscriptionBillingView';

const HRView = lazy(() => import('../../views/HR/HRView').then((m) => ({ default: m.HRView })));
const PublicRequestsView = lazy(() =>
  import('../../views/PublicRequests/PublicRequestsView').then((m) => ({ default: m.PublicRequestsView }))
);
const ReportsView = lazy(() => import('../../views/Reports/ReportsView').then((m) => ({ default: m.ReportsView })));
const SuperAdminDashboardView = lazy(() =>
  import('../../views/SuperAdmin/SuperAdminDashboardView').then((m) => ({ default: m.SuperAdminDashboardView })),
);

import { useCustomers } from '../../context/CustomersContext';
import { useSuppliers } from '../../context/SuppliersContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useEstimates } from '../../context/EstimatesContext';
import type { PrintStatsRecord } from '../../hooks/usePrintManager';
import type { Invoice } from '../../types';
import { resolveViewFeature } from '../../config/featureMap';
import { resolveEstimatesSubTab, type AccountsSubTab, type EstimatesSubTab } from '../../context/navigationHelpers';
import { PlanLockedScreen } from './PlanLockedScreen';

export interface AppRouterProps {
  isPermitted: boolean;
  hasPermission: (resource: string, action: string) => boolean;
  viewState: string;
  setViewState: (state: string, targetTab?: string) => void;
  setTabStates: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  editingInvoice: import('../../types').Invoice | null;
  setEditingInvoice: (inv: import('../../types').Invoice | null) => void;
  selectedWorkId: string | null;
  setSelectedWorkId: (id: string | null) => void;
  hrRefreshKey: number;
  printStats: Record<string, PrintStatsRecord>;
}

export const AppRouter: React.FC<AppRouterProps> = ({
  isPermitted,
  hasPermission,
  viewState,
  setViewState,
  setTabStates,
  editingInvoice,
  setEditingInvoice,
  selectedWorkId,
  setSelectedWorkId,
  hrRefreshKey,
  printStats,
}) => {
  const { activeTab, navParams, navigate, updateNavParams } = useNavigation();
  const setActiveTab = React.useCallback((tab: string) => navigate(tab), [navigate]);
  const customersSubTab = navParams.customersSubTab ?? 'overview';
  const estimatesActiveSubTab = resolveEstimatesSubTab(navParams.estimatesSubTab, hasPermission);
  const materialsSubTab = navParams.materialsSubTab ?? 'materials';
  const purchasesSupplierFilter = navParams.supplierFilter ?? '';

  const { customers } = useCustomers();
  const { suppliers } = useSuppliers();
  const { masterMaterials, worksOf } = useMaterials();
  const { estimates, estimateCategories, workTemplates } = useEstimates();
  const { hasFeature, isLoading: subLoading, subscription } = useSubscription();

  if (!isPermitted) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center animate-in fade-in zoom-in-95 duration-300">
        <div className="bg-danger-soft p-6 rounded-full mb-6">
          <ShieldOff className="w-16 h-16 text-danger-ink" aria-hidden="true" />
        </div>
        <h2 className="text-3xl font-bold text-ink mb-3">عذراً، غير مصرح بالدخول</h2>
        <p className="text-ink-muted text-lg max-w-md">
          ليس لديك الصلاحيات الكافية لعرض هذه الصفحة. تواصل مع مدير النظام لتعديل صلاحياتك.
        </p>
      </div>
    );
  }

  const tabFeature = resolveViewFeature(activeTab);
  if (tabFeature && !subLoading && !hasFeature(tabFeature)) {
    return (
      <PlanLockedScreen
        feature={tabFeature}
        planNameAr={subscription?.planNameAr}
        onUpgrade={() => setActiveTab('billing')}
      />
    );
  }
  const purchasesAllowed = subLoading || hasFeature('purchases');
  // Accounts page: customers, suppliers (purchases module) and general accounts (treasury).
  const accountTabs = [
    ...(hasPermission('payments', 'view') ? [{ id: 'overview', label: 'نظرة عامة', icon: LayoutDashboard }] : []),
    ...(hasPermission('customers', 'view')
      ? [{ id: 'customers', label: 'العملاء', icon: Users, count: customers?.length }]
      : []),
    ...(purchasesAllowed && hasPermission('suppliers', 'view')
      ? [{ id: 'suppliers', label: 'الموردون', icon: Building2, count: suppliers?.length }]
      : []),
    ...(hasPermission('payments', 'view') ? [{ id: 'accounts', label: 'الحسابات العامة', icon: BookOpen }] : []),
  ];
  const activeAccountsTab = accountTabs.some((t) => t.id === customersSubTab) ? customersSubTab : accountTabs[0]?.id;

  return (
    <ErrorBoundary>
      <>
        {/* 1. Dashboard */}
        {activeTab === 'dashboard' && (
          <DashboardView
            setActiveTab={setActiveTab}
            setEditingInvoice={setEditingInvoice}
            setTabStates={setTabStates}
          />
        )}

        {/* 2. Estimates & Categories */}
        {activeTab === 'estimates' && viewState !== 'calculator' && (
          <div>
            <SubTabNav
              tabs={[
                ...(hasPermission('estimates', 'view')
                  ? [{ id: 'estimates', label: 'عروض الأسعار والتقديرات', icon: FileText, count: estimates?.length }]
                  : []),
                ...(hasPermission('estimateCategories', 'view')
                  ? [{ id: 'categories', label: 'تصنيفات التقديرات', icon: Tags, count: estimateCategories?.length }]
                  : []),
                ...(hasPermission('workTemplates', 'view')
                  ? [{ id: 'templates', label: 'قوالب الأعمال', icon: LayoutTemplate, count: workTemplates?.length }]
                  : []),
              ]}
              activeTab={estimatesActiveSubTab}
              onChange={(id) => updateNavParams({ estimatesSubTab: id as EstimatesSubTab })}
              title="التقديرات والعروض"
              description="إدارة عروض الأسعار والتصنيفات وقوالب الأعمال"
            />
            {estimatesActiveSubTab === 'templates' ? (
              <WorkTemplatesView />
            ) : estimatesActiveSubTab === 'categories' ? (
              <EstimateCategoriesView />
            ) : (
              <EstimatesView
                setViewState={setViewState}
                setActiveTab={setActiveTab}
                setTabStates={setTabStates}
                setEditingInvoice={setEditingInvoice}
              />
            )}
          </div>
        )}
        {(activeTab === 'estimates' || activeTab === 'workOrders') && viewState === 'calculator' && (
          <CostCalculatorView setViewState={setViewState} />
        )}

        {/* 3. Work Orders */}
        {activeTab === 'workOrders' && viewState !== 'calculator' && (
          <WorkOrdersView
            setViewState={setViewState}
            setEditingInvoice={(inv: unknown) => setEditingInvoice(inv as Invoice | null)}
            setActiveTab={setActiveTab}
            setTabStates={setTabStates}
          />
        )}

        {/* 4. Invoices */}
        {activeTab === 'invoices' && viewState !== 'edit_invoice' && (
          <OutboundLogView
            setEditingInvoice={setEditingInvoice}
            setActiveTab={setActiveTab}
            setViewState={setViewState}
          />
        )}
        {activeTab === 'invoices' && viewState === 'edit_invoice' && editingInvoice && (
          <InvoiceEditorView
            editingInvoice={editingInvoice}
            setEditingInvoice={setEditingInvoice}
            setViewState={setViewState}
            setActiveTab={setActiveTab}
          />
        )}

        {/* 4b. Quick sale */}
        {activeTab === 'pos' && <PosView />}

        {/* 5. Purchases */}
        {activeTab === 'purchases' && (
          <PurchasesView
            initialSupplierFilter={purchasesSupplierFilter}
            onClearSupplierFilter={() => updateNavParams({ supplierFilter: '' })}
          />
        )}

        {/* 5b. Public purchase requests (published on the landing site) */}
        {activeTab === 'publicRequests' && (
          <Suspense fallback={<LoadingSkeleton />}>
            <PublicRequestsView />
          </Suspense>
        )}

        {/* 6. Accounts: customers, suppliers, general accounts */}
        {activeTab === 'customers' && (
          <div>
            <SubTabNav
              tabs={accountTabs}
              activeTab={activeAccountsTab ?? 'customers'}
              onChange={(id) => updateNavParams({ customersSubTab: id as AccountsSubTab })}
              title="الحسابات"
              description="أرصدة وكشوف حسابات العملاء والموردين والحسابات العامة"
            />
            {activeAccountsTab === 'suppliers' ? (
              <SuppliersView
                onViewSupplierInvoices={
                  hasPermission('purchases', 'view')
                    ? (supplierIdOrName: string) => {
                        navigate('purchases', { purchasesSubTab: 'invoices', supplierFilter: supplierIdOrName });
                        window.scrollTo(0, 0);
                      }
                    : undefined
                }
              />
            ) : activeAccountsTab === 'overview' ? (
              <AccountsOverview
                canSeeCustomers={hasPermission('customers', 'view')}
                canSeeSuppliers={purchasesAllowed && hasPermission('suppliers', 'view')}
                onOpenTab={(id) => updateNavParams({ customersSubTab: id })}
              />
            ) : activeAccountsTab === 'accounts' ? (
              <GeneralAccountsView />
            ) : activeAccountsTab === 'customers' ? (
              <CustomersView />
            ) : null}
          </div>
        )}

        {/* 6b. Treasury: receipt & payment vouchers */}
        {activeTab === 'payments' && <PaymentsView />}

        {/* 7. Materials & Works */}
        {activeTab === 'materials' && viewState !== 'edit_invoice' && (
          <div>
            <SubTabNav
              tabs={[
                ...(hasPermission('materials', 'view')
                  ? [{ id: 'materials', label: 'قائمة المواد والتسعير', icon: Package, count: masterMaterials?.length }]
                  : []),
                ...(hasPermission('worksOf', 'view')
                  ? [{ id: 'worksOf', label: 'أنواع الأعمال والبنود الرئيسية', icon: Layers, count: worksOf?.length }]
                  : []),
              ]}
              activeTab={!hasPermission('materials', 'view') ? 'worksOf' : materialsSubTab}
              onChange={(id) => updateNavParams({ materialsSubTab: id as 'materials' | 'worksOf' })}
              title="المواد والأصناف"
              description="تسعير المواد وتهيئة أقسام وبنود الأعمال"
            />
            {(!hasPermission('materials', 'view') || materialsSubTab === 'worksOf') &&
            hasPermission('worksOf', 'view') ? (
              <WorksOfView selectedWorkId={selectedWorkId} setSelectedWorkId={setSelectedWorkId} />
            ) : (
              <MaterialsView
                setActiveTab={setActiveTab}
                setViewState={setViewState}
                setEditingInvoice={setEditingInvoice}
              />
            )}
          </div>
        )}
        {activeTab === 'materials' && viewState === 'edit_invoice' && editingInvoice && (
          <InvoiceEditorView
            editingInvoice={editingInvoice}
            setEditingInvoice={setEditingInvoice}
            setViewState={setViewState}
            setActiveTab={setActiveTab}
          />
        )}

        {/* 8. Human Resources (HR) */}
        {activeTab === 'hr' && (
          <Suspense fallback={<LoadingSkeleton />}>
            <HRView refreshKey={hrRefreshKey} />
          </Suspense>
        )}

        {/* 9. Reports & Performance Analytics */}
        {activeTab === 'reports' && (
          <Suspense fallback={<LoadingSkeleton />}>
            <ReportsView setActiveTab={setActiveTab} printStats={printStats} />
          </Suspense>
        )}

        {/* 10. Admin: Settings, Users, Billing, AuditLog, SuperAdmin */}
        {activeTab === 'superAdmin' && (
          <Suspense fallback={<LoadingSkeleton />}>
            <SuperAdminDashboardView />
          </Suspense>
        )}
        {activeTab === 'settings' && <SettingsView />}
        {activeTab === 'users' && <UsersView />}
        {activeTab === 'billing' && <SubscriptionBillingView />}
        {activeTab === 'auditLog' && <AuditLogView />}
      </>
    </ErrorBoundary>
  );
};
