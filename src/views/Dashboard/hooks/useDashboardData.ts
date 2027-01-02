import { useState, useMemo, useEffect, useCallback } from 'react';
import { useWorkOrders } from '../../../context/WorkOrdersContext';
import { useInvoices } from '../../../context/InvoicesContext';
import { useCustomers } from '../../../context/CustomersContext';
import { useEstimates } from '../../../context/EstimatesContext';
import { useShippingOrders } from '../../../context/ShippingOrdersContext';
import { useLetters } from '../../../context/LettersContext';
import { usePurchases } from '../../../context/PurchasesContext';
import { useHR } from '../../../context/HRContext';
import { canSeeCosts } from '../../../config/tablePermissions';
import { useAuth } from '../../../context/AuthContext';
import { useAuditLog } from '../../../context/AuditLogContext';
import { useSubscription } from '../../../context/SubscriptionContext';
import { useToast } from '../../../context/ToastContext';
import { useNavigation } from '../../../context/NavigationContext';
import { useResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import type { HRDayAttendanceAnalysis, Invoice } from '../../../types';
import type { DashboardViewProps, RecentActivityItem, WorkOrderMovement } from '../types';
import {
  buildRecentActivities,
  computeAttendanceTodayStats,
  computeFinancialSummaryMetrics,
  computeWorkOrderSummaryMetrics,
  filterRecentActivities,
} from '../utils/dashboardMetrics';
import { buildLatestWorkOrderMovements } from '../utils/dashboardMovements';
import { localDateTimeISO } from '../../../utils/localDate';

export function useDashboardData({
  setActiveTab,
  setEditingInvoice,
  setTabStates,
}: DashboardViewProps) {
  const { workOrders } = useWorkOrders();
  const { invoices } = useInvoices();
  const { customers } = useCustomers();
  const { estimates } = useEstimates();
  const { shippingOrders } = useShippingOrders();
  const { letters } = useLetters();
  const { purchaseInvoices } = usePurchases();
  const { employees, shifts, transactions, fetchDayAttendanceBatch, hrRevision } = useHR();
  const { hasPermission, currentUser } = useAuth();
  const { logs } = useAuditLog();
  const { isLoading: subLoading, hasFeature } = useSubscription();
  const { navigate } = useNavigation();
  const toast = useToast();
  const hrFeatureAllowed = !subLoading && hasFeature('attendance');

  // Granular dashboard permissions
  // Quick actions need both the permission and the module in the tenant's plan/overrides.
  const moduleOn = (feature: string) => subLoading || hasFeature(feature);
  const canQaEstimates = hasPermission('dashboard', 'qa_estimates') && moduleOn('estimates');
  const canQaFinalInvoices = hasPermission('dashboard', 'qa_final_invoices') && moduleOn('invoices');
  const canQaWorkOrders = hasPermission('dashboard', 'qa_work_orders') && moduleOn('work_orders');
  const canQaShipping = hasPermission('dashboard', 'qa_shipping') && moduleOn('shipping');
  const canQaLetters = hasPermission('dashboard', 'qa_letters');
  const hasAnyQuickAction =
    canQaEstimates || canQaFinalInvoices || canQaWorkOrders || canQaShipping || canQaLetters;

  const canViewStats = hasPermission('dashboard', 'view_stats');
  const canViewInvoicesSummary = hasPermission('dashboard', 'view_invoices_summary');
  const canViewPurchasesSummary = hasPermission('dashboard', 'view_purchases_summary');
  const hasAnyFinancialSummary = canViewInvoicesSummary || canViewPurchasesSummary;

  const canViewWOMovements = hasPermission('dashboard', 'view_wo_movements');
  // The server sends no costs to someone without them, so the card would show a total of zero.
  const canViewCosts = canSeeCosts(currentUser);
  const canViewHRCard = hasPermission('dashboard', 'view_hr_card');
  const canViewHRShortcuts = hasPermission('dashboard', 'view_hr_shortcuts');
  const canViewRecentActivity = hasPermission('dashboard', 'view_recent_activity');

  const hasAnyVisibleSection =
    hasAnyQuickAction ||
    canViewStats ||
    hasAnyFinancialSummary ||
    canViewWOMovements ||
    canViewHRCard ||
    canViewRecentActivity;

  // Persistent view mode (Table vs Cards, mobile defaults to 'cards')
  const [viewMode, handleSetViewMode] = useResponsiveViewMode('shams_dashboard_view_mode', 'table');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [displayLimit, setDisplayLimit] = useState<number>(12);

  const currentYear = new Date().getFullYear();

  const woMetrics = useMemo(
    () => computeWorkOrderSummaryMetrics(workOrders, estimates, currentYear, invoices),
    [workOrders, estimates, currentYear, invoices]
  );

  const financialMetrics = useMemo(
    () => computeFinancialSummaryMetrics(invoices, purchaseInvoices, currentYear),
    [invoices, purchaseInvoices, currentYear]
  );

  const activeEmployeesCount = useMemo(
    () => (employees || []).filter((e) => e.isActive !== false).length,
    [employees]
  );

  const [todayDailyAnalysis, setTodayDailyAnalysis] = useState<HRDayAttendanceAnalysis[]>([]);

  useEffect(() => {
    if ((!canViewHRCard && !canViewHRShortcuts) || !hrFeatureAllowed) {
      setTodayDailyAnalysis([]);
      return;
    }
    const controller = new AbortController();
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate()
    ).padStart(2, '0')}`;

    fetchDayAttendanceBatch(todayStr, controller.signal).then((res) => {
      if (!controller.signal.aborted && Array.isArray(res)) {
        setTodayDailyAnalysis(res);
      }
    });

    return () => controller.abort();
  }, [hrRevision, employees.length, fetchDayAttendanceBatch, canViewHRCard, canViewHRShortcuts, hrFeatureAllowed]);

  const todayStats = useMemo(
    () => computeAttendanceTodayStats(todayDailyAnalysis),
    [todayDailyAnalysis]
  );

  const allActivities = useMemo(
    () =>
      buildRecentActivities({
        workOrders,
        invoices,
        purchaseInvoices,
        shippingOrders,
        letters,
        estimates,
      }),
    [workOrders, invoices, purchaseInvoices, shippingOrders, letters, estimates]
  );

  const filteredActivities = useMemo(
    () => filterRecentActivities(allActivities, selectedCategory, searchQuery),
    [allActivities, selectedCategory, searchQuery]
  );

  const displayedActivities = useMemo(
    () => filteredActivities.slice(0, displayLimit),
    [filteredActivities, displayLimit]
  );

  const latestWOMovements = useMemo(
    () => buildLatestWorkOrderMovements(logs, workOrders, shippingOrders, financialMetrics.finalInvoices),
    [logs, workOrders, shippingOrders, financialMetrics.finalInvoices]
  );

  const handleGoToInvoicesArchive = useCallback(
    (filter: 'نهائية' | 'الكل' = 'نهائية') => {
      navigate('invoices', { outboundTab: 'invoices', outboundFilterType: filter });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate]
  );

  const handleGoToPurchases = useCallback(() => {
    navigate('purchases', { purchasesSubTab: 'invoices' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [navigate]);

  const handleGoToHR = useCallback(
    (tab: string = 'attendance') => {
      navigate('hr', { hrTab: tab });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate]
  );

  const handleGoToAttendance = useCallback(
    (statusFilter?: string) => {
      navigate('hr', {
        hrTab: 'attendance',
        ...(statusFilter ? { hrAttendanceStatusFilter: statusFilter } : {}),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate]
  );

  const handleNavigateActivity = useCallback(
    (activity: RecentActivityItem) => {
      navigate(activity.tab, activity.subTab ? { outboundTab: activity.subTab } : undefined);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate]
  );

  const handleMovementClick = useCallback(
    (movement: WorkOrderMovement) => {
      if (movement.actionCategory === 'shipping') {
        navigate('invoices', { outboundTab: 'shipping' });
      } else if (movement.actionCategory === 'sale') {
        navigate('invoices', { outboundTab: 'invoices' });
      } else {
        navigate('workOrders');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate]
  );

  const handleCreateInvoice = useCallback(
    (type: 'مبدئية' | 'نهائية') => {
      if (!hasPermission('invoices', 'create')) {
        toast.error('ليس لديك صلاحية لإنشاء الفواتير.');
        return;
      }
      const newInvoice: Invoice = {
        id: '',
        date: localDateTimeISO(),
        isDraft: true,
        type,
        customerName: '',
        items: [],
        total: 0,
        discount: 0,
        netTotal: 0,
        notes: '',
        terms: '',
        sourceTab: 'dashboard',
        createdBy: currentUser
          ? {
              id: currentUser.id,
              name: currentUser.displayName,
              jobTitle: currentUser.jobTitle || 'مدير مبيعات',
              signature: currentUser.signature || '',
              stamp: currentUser.stamp || '',
            }
          : undefined,
      };
      // The editor is rendered on the invoices tab; `sourceTab` brings the user back here on close.
      setEditingInvoice(newInvoice);
      setTabStates((prev) => ({ ...prev, invoices: 'edit_invoice' }));
      setActiveTab('invoices');
      window.scrollTo(0, 0);
    },
    [currentUser, hasPermission, setActiveTab, setEditingInvoice, setTabStates, toast]
  );

  // «أمر تصنيع»: the Work Orders page offers "from an estimate" or "open work order".
  const handleGoToEstimates = useCallback(() => {
    navigate('workOrders', { workOrdersCreate: true });
    window.scrollTo(0, 0);
  }, [navigate]);

  const handleGoToShippingQueue = useCallback(() => {
    navigate('workOrders', {
      workOrdersFilter: {
        mfgStatus: 'جاهز',
        saleStatus: 'مباع',
        shippingStatus: 'غير منقولة',
      },
    });
    window.scrollTo(0, 0);
  }, [navigate]);

  const handleGoToCreateLetter = useCallback(() => {
    navigate('invoices', { outboundTab: 'letters', lettersCreate: true });
    window.scrollTo(0, 0);
  }, [navigate]);

  const handleGoToWorkOrders = useCallback(() => {
    setActiveTab('workOrders');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [setActiveTab]);

  return {
    currentYear,
    invoicesCount: invoices.length,
    customersCount: customers.filter((c) => !c.isCash).length,
    employeesCount: employees.length,
    activeEmployeesCount,
    shiftsCount: shifts.length,
    transactionsCount: transactions.length,
    hasPermission,
    permissions: {
      canQaEstimates,
      canQaFinalInvoices,
      canQaWorkOrders,
      canQaShipping,
      canQaLetters,
      hasAnyQuickAction,
      canViewStats,
      canViewInvoicesSummary,
      canViewPurchasesSummary,
      hasAnyFinancialSummary,
      canViewWOMovements,
      canViewCosts,
      canViewHRCard,
      canViewHRShortcuts,
      canViewRecentActivity,
      hasAnyVisibleSection,
    },
    woMetrics,
    financialMetrics,
    todayStats,
    latestWOMovements,
    viewMode,
    handleSetViewMode,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    displayLimit,
    setDisplayLimit,
    filteredActivities,
    displayedActivities,
    actions: {
      handleCreateInvoice,
      handleGoToEstimates,
      handleGoToShippingQueue,
      handleGoToCreateLetter,
      handleGoToInvoicesArchive,
      handleGoToPurchases,
      handleGoToWorkOrders,
      handleGoToHR,
      handleGoToAttendance,
      handleNavigateActivity,
      handleMovementClick,
    },
  };
}
