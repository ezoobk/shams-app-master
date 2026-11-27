import React, { Suspense, lazy } from 'react';
import {
  FileText,
  Tags,
  ShoppingBag,
  Building2,
  Users,
  Truck,
  Package,
  Layers,
  ShieldOff,
  Lock,
} from 'lucide-react';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { SubTabNav } from '../ui/SubTabNav';
import { LoadingSkeleton } from '../ui/LoadingSkeleton';
import { useSubscription } from '../../context/SubscriptionContext';

import { DashboardView } from '../../views/Dashboard/DashboardView';
import { EstimatesView } from '../../views/Estimates/EstimatesView';
import { EstimateCategoriesView } from '../../views/Estimates/EstimateCategoriesView';
import { CostCalculatorView } from '../../views/Estimates/CostCalculatorView';
import { WorkOrdersView } from '../../views/WorkOrders/WorkOrdersView';
import { OutboundLogView } from '../../views/Invoices/OutboundLogView';
import { InvoiceEditorView } from '../../views/Invoices/InvoiceEditorView';
import { PurchasesView } from '../../views/Purchases/PurchasesView';
import { SuppliersView } from '../../views/Suppliers/SuppliersView';
import { CustomersView } from '../../views/Customers/CustomersView';
import { DriversView } from '../../views/Drivers/DriversView';
import { MaterialsView } from '../../views/Materials/MaterialsView';
import { WorksOfView } from '../../views/WorksOf/WorksOfView';
import { SettingsView } from '../../views/Settings/SettingsView';
import { UsersView } from '../../views/Auth/UsersView';
import { AuditLogView } from '../../views/Audit/AuditLogView';
import { SubscriptionBillingView } from '../../views/Billing/SubscriptionBillingView';

const HRView = lazy(() => import('../../views/HR/HRView').then((m) => ({ default: m.HRView })));
const ReportsView = lazy(() => import('../../views/Reports/ReportsView').then((m) => ({ default: m.ReportsView })));
const SuperAdminDashboardView = lazy(() =>
  import('../../views/SuperAdmin/SuperAdminDashboardView').then((m) => ({ default: m.SuperAdminDashboardView }))
);

import { useCustomers } from '../../context/CustomersContext';
import { useDrivers } from '../../context/DriversContext';
import { useSuppliers } from '../../context/SuppliersContext';
import { usePurchases } from '../../context/PurchasesContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useEstimates } from '../../context/EstimatesContext';
import type { PrintStatsRecord } from '../../hooks/usePrintManager';
import type { Invoice } from '../../types';

export interface AppRouterProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isPermitted: boolean;
  hasPermission: (resource: string, action: string) => boolean;
  viewState: string;
  setViewState: (state: string, targetTab?: string) => void;
  setTabStates: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  editingInvoice: import('../../types').Invoice | null;
  setEditingInvoice: (inv: import('../../types').Invoice | null) => void;
  selectedWorkId: string | null;
  setSelectedWorkId: (id: string | null) => void;
  purchasesSubTab: 'invoices' | 'suppliers';
  setPurchasesSubTab: (sub: 'invoices' | 'suppliers') => void;
  customersSubTab: 'customers' | 'drivers';
  setCustomersSubTab: (sub: 'customers' | 'drivers') => void;
  estimatesSubTab: 'estimates' | 'categories';
  setEstimatesSubTab: (sub: 'estimates' | 'categories') => void;
  materialsSubTab: 'materials' | 'worksOf';
  setMaterialsSubTab: (sub: 'materials' | 'worksOf') => void;
  purchasesSupplierFilter: string;
  setPurchasesSupplierFilter: (filter: string) => void;
  hrRefreshKey: number;
  printStats: Record<string, PrintStatsRecord>;
}

export const AppRouter: React.FC<AppRouterProps> = ({
  activeTab,
  setActiveTab,
  isPermitted,
  hasPermission,
  viewState,
  setViewState,
  setTabStates,
  editingInvoice,
  setEditingInvoice,
  selectedWorkId,
  setSelectedWorkId,
  purchasesSubTab,
  setPurchasesSubTab,
  customersSubTab,
  setCustomersSubTab,
  estimatesSubTab,
  setEstimatesSubTab,
  materialsSubTab,
  setMaterialsSubTab,
  purchasesSupplierFilter,
  setPurchasesSupplierFilter,
  hrRefreshKey,
  printStats,
}) => {
  const { customers } = useCustomers();
  const { drivers } = useDrivers();
  const { suppliers } = useSuppliers();
  const { purchaseInvoices } = usePurchases();
  const { masterMaterials, worksOf } = useMaterials();
  const { estimates, estimateCategories } = useEstimates();
  const { hasFeature, isLoading: subLoading, subscription } = useSubscription();

  if (!isPermitted) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center animate-in fade-in zoom-in-95 duration-300">
        <div className="bg-red-50 p-6 rounded-full mb-6">
          <ShieldOff className="w-16 h-16 text-red-500" />
        </div>
        <h2 className="text-3xl font-black text-slate-800 mb-3">عذراً، غير مصرح بالدخول</h2>
        <p className="text-slate-500 text-lg max-w-md">
          ليس لديك الصلاحيات الكافية لعرض هذه الصفحة. تواصل مع مدير النظام لتعديل صلاحياتك.
        </p>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <>
        {/* 1. Dashboard */}
        {activeTab === 'dashboard' && <DashboardView setActiveTab={setActiveTab} />}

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
              ]}
              activeTab={!hasPermission('estimates', 'view') ? 'categories' : estimatesSubTab}
              onChange={(id) => setEstimatesSubTab(id as 'estimates' | 'categories')}
              title="التقديرات والعروض"
              description="إدارة عروض الأسعار والتصنيفات"
            />
            {(!hasPermission('estimates', 'view') || estimatesSubTab === 'categories') &&
            hasPermission('estimateCategories', 'view') ? (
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

        {/* 5. Purchases & Suppliers */}
        {activeTab === 'purchases' && (
          <div>
            <SubTabNav
              tabs={[
                ...(hasPermission('purchases', 'view')
                  ? [{ id: 'invoices', label: 'فواتير المشتريات', icon: ShoppingBag, count: purchaseInvoices?.length }]
                  : []),
                ...(hasPermission('suppliers', 'view')
                  ? [{ id: 'suppliers', label: 'دليل الموردين', icon: Building2, count: suppliers?.length }]
                  : []),
              ]}
              activeTab={!hasPermission('purchases', 'view') ? 'suppliers' : purchasesSubTab}
              onChange={(id) => setPurchasesSubTab(id as 'invoices' | 'suppliers')}
              title="المشتريات والتوريد"
              description="سجل فواتير المشتريات ودليل الموردين والشركات"
            />
            {(!hasPermission('purchases', 'view') || purchasesSubTab === 'suppliers') &&
            hasPermission('suppliers', 'view') ? (
              <SuppliersView
                onViewSupplierInvoices={(supplierIdOrName: string) => {
                  setPurchasesSupplierFilter(supplierIdOrName);
                  setPurchasesSubTab('invoices');
                  window.scrollTo(0, 0);
                }}
              />
            ) : (
              <PurchasesView
                initialSupplierFilter={purchasesSupplierFilter}
                onClearSupplierFilter={() => setPurchasesSupplierFilter('')}
              />
            )}
          </div>
        )}

        {/* 6. Customers & Drivers */}
        {activeTab === 'customers' && (
          <div>
            <SubTabNav
              tabs={[
                ...(hasPermission('customers', 'view')
                  ? [{ id: 'customers', label: 'دليل العملاء', icon: Users, count: customers?.length }]
                  : []),
                ...(hasPermission('drivers', 'view')
                  ? [{ id: 'drivers', label: 'إدارة السائقين والمركبات', icon: Truck, count: drivers?.length }]
                  : []),
              ]}
              activeTab={!hasPermission('customers', 'view') ? 'drivers' : customersSubTab}
              onChange={(id) => setCustomersSubTab(id as 'customers' | 'drivers')}
              title="العملاء والنقل"
              description="دليل العملاء وبيانات السائقين ووسائل النقل"
            />
            {(!hasPermission('customers', 'view') || customersSubTab === 'drivers') &&
            hasPermission('drivers', 'view') ? (
              <DriversView />
            ) : (
              <CustomersView />
            )}
          </div>
        )}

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
              onChange={(id) => setMaterialsSubTab(id as 'materials' | 'worksOf')}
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
        {activeTab === 'hr' &&
          (subLoading || hasFeature('hr') ? (
            <Suspense fallback={<LoadingSkeleton />}>
              <HRView refreshKey={hrRefreshKey} />
            </Suspense>
          ) : (
            <div className="flex flex-col items-center justify-center h-[60vh] text-center animate-in fade-in zoom-in-95 duration-300">
              <div className="bg-amber-50 p-6 rounded-full mb-6 border border-amber-200">
                <Lock className="w-16 h-16 text-amber-600" />
              </div>
              <h2 className="text-2xl font-black text-slate-800 mb-3">
                وحدة الموارد البشرية والرواتب تتطلب الترقية
              </h2>
              <p className="text-slate-600 text-base max-w-md mb-5">
                هذه الميزة متاحة بدءاً من الباقة الاحترافية (Pro). باقتك الحالية هي{' '}
                <span className="font-bold">{subscription?.planNameAr ?? 'الأساسية'}</span>.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('billing')}
                className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 text-sm transition-colors shadow-sm"
              >
                الترقية الآن في صفحة الاشتراك والفوترة
              </button>
            </div>
          ))}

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
