import { useCallback, useEffect, useState } from 'react';
import { getEstimateAttachments } from '../../../api/client';
import { logAudit } from '../../../context/AuditLogContext';
import { useAuth } from '../../../context/AuthContext';
import { useConfirm } from '../../../context/ConfirmContext';
import { useCustomers } from '../../../context/CustomersContext';
import { useEstimates } from '../../../context/EstimatesContext';
import { useCostMaterials } from '../../../hooks/useCostMaterials';
import { useNavigation } from '../../../context/NavigationContext';
import { usePrint } from '../../../context/PrintContext';
import { useSettings } from '../../../context/SettingsContext';
import { useToast } from '../../../context/ToastContext';
import { useWorkOrders } from '../../../context/WorkOrdersContext';
import { useLocalStorage } from '../../../hooks/useLocalStorage';
import { useResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import type { AttachmentItem, Estimate, Invoice } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import {
  buildProformaInvoiceFromCart,
  buildWorkOrdersFromCart,
  workOrdersFromCartMessage,
  filterAndSortEstimates,
} from '../utils/estimatesViewHelpers';
import { useProductFields } from '../../../hooks/useProductFields';
import { formatProductSpecs } from '../../../config/industryProfiles';
import { copyEstimateForNew } from '../CostCalculator/utils/estimateStart';

interface UseEstimatesViewParams {
  setViewState: (state: string, targetTab?: string) => void;
  setActiveTab: (tab: string) => void;
  setTabStates: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setEditingInvoice: (inv: Invoice | null) => void;
}

const ROWS_PER_PAGE = 15;

/** Manages Estimates filtering, sorting, pagination, attachments viewer, cart, and responsive view mode. */
export function useEstimatesView({
  setViewState,
  setActiveTab,
  setTabStates,
  setEditingInvoice,
}: UseEstimatesViewParams) {
  const { estimates, setEstimates, estimateCategories, cart, setCart, setEditingEstimate, calculatorDraftRef } =
    useEstimates();
  const masterMaterials = useCostMaterials();
  const { generateId } = useSettings();
  const { fields: productFields } = useProductFields();
  const { workOrders, setWorkOrders } = useWorkOrders();
  const { customers } = useCustomers();
  const { hasPermission, currentUser } = useAuth();
  const { setPrintData } = usePrint();
  const toast = useToast();
  const confirm = useConfirm();
  const { activeTab } = useNavigation();

  const [viewMode, setViewMode] = useResponsiveViewMode('shams_estimates_view_mode', 'cards');
  const [viewingAttachmentsFor, setViewingAttachmentsFor] = useState<Estimate | null>(null);
  const [activeAttachmentIndex, setActiveAttachmentIndex] = useState<number>(0);
  const [isLoadingAttachments, setIsLoadingAttachments] = useState(false);

  const [searchTerm, setSearchTerm] = useLocalStorage('est_searchTerm', '');
  const [filterCategory, setFilterCategory] = useLocalStorage('est_filterCat', '');
  const [filterDesc, setFilterDesc] = useLocalStorage('est_filterDesc', '');
  const [filterLength, setFilterLength] = useLocalStorage('est_filterLen', '');
  const [filterWidth, setFilterWidth] = useLocalStorage('est_filterWid', '');
  const [filterHeight, setFilterHeight] = useLocalStorage('est_filterHei', '');
  const [proformaCustomer, setProformaCustomer] = useLocalStorage('est_profCust', '');
  const [sortBy, setSortBy] = useLocalStorage('est_sortBy', 'date');
  const [currentPage, setCurrentPage] = useState(1);

  const uniqueDescriptions = Array.from(new Set(estimates.map((e) => e.desc).filter(Boolean)));

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (viewingAttachmentsFor) {
        const list = viewingAttachmentsFor.attachments || [];
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setViewingAttachmentsFor(null);
          setActiveAttachmentIndex(0);
        } else if (e.key === 'ArrowRight' && list.length > 1) {
          e.preventDefault();
          setActiveAttachmentIndex((prev) => (prev < list.length - 1 ? prev + 1 : 0));
        } else if (e.key === 'ArrowLeft' && list.length > 1) {
          e.preventDefault();
          setActiveAttachmentIndex((prev) => (prev > 0 ? prev - 1 : list.length - 1));
        }
        return;
      }

      if (e.key === 'Escape' && activeTab === 'estimates' && cart.length > 0) {
        setCart([]);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [cart.length, setCart, viewingAttachmentsFor, activeTab]);

  const handleOpenAttachments = useCallback(
    async (est: Estimate) => {
      setActiveAttachmentIndex(0);
      setViewingAttachmentsFor(est);
      const atts = est.attachments || [];
      if (atts.length > 0 && atts.some((a: AttachmentItem) => a.hasData && !a.data)) {
        setIsLoadingAttachments(true);
        try {
          const res = await getEstimateAttachments(est.id);
          if (res.success && res.data) {
            const fullAtts = res.data;
            const updatedEst = { ...est, attachments: fullAtts };
            setViewingAttachmentsFor(updatedEst);
            setEstimates((prev) => prev.map((item) => (item.id === est.id ? updatedEst : item)));
          }
        } catch (err) {
          console.error('Failed to load full attachments:', err);
        } finally {
          setIsLoadingAttachments(false);
        }
      }
    },
    [setEstimates],
  );

  const handleEditEstimate = useCallback(
    async (est: Estimate) => {
      const atts = est.attachments || [];
      let targetEst: Estimate = est;
      if (atts.length > 0 && atts.some((a: AttachmentItem) => a.hasData && !a.data)) {
        try {
          const res = await getEstimateAttachments(est.id);
          if (res.success && res.data) {
            targetEst = { ...est, attachments: res.data };
          }
        } catch (e) {
          console.error(e);
        }
      }
      setEditingEstimate(targetEst);
      setViewState('calculator');
      window.scrollTo(0, 0);
    },
    [setEditingEstimate, setViewState],
  );

  /** Opens the calculator on a new estimate copied from this one, at today's material prices. */
  const handleCopyEstimate = useCallback(
    (est: Estimate) => {
      const copy = copyEstimateForNew(est, masterMaterials);
      calculatorDraftRef.current = {
        estimateId: null,
        specs: copy.specs,
        materials: copy.materials,
        sellPrice: '',
        profitPercentage: copy.profitPercentage,
        attachments: [],
        initialStateStr: '',
        sectionIds: copy.sectionIds,
        startPicked: true,
        pricingBasis: { driver: 'profitPercentage', exactPercentage: copy.exactPercentage },
      };
      setEditingEstimate(null);
      setViewState('calculator');
      window.scrollTo(0, 0);
      toast.info(
        copy.repricedCount > 0
          ? `نُسخ التقدير بأسعار المواد الحالية (تغيّر سعر ${copy.repricedCount} من المواد). غيّر المواصفات قبل الحفظ.`
          : 'نُسخ التقدير بأسعار المواد الحالية. غيّر المواصفات قبل الحفظ.',
      );
    },
    [calculatorDraftRef, masterMaterials, setEditingEstimate, setViewState, toast],
  );

  const filteredEstimates = filterAndSortEstimates(estimates, {
    searchTerm,
    filterCategory,
    filterDesc,
    filterLength,
    filterWidth,
    filterHeight,
    sortBy,
  });

  const totalPages = Math.ceil(filteredEstimates.length / ROWS_PER_PAGE) || 1;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterCategory, filterDesc, filterLength, filterWidth, filterHeight, sortBy]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [totalPages, currentPage]);

  const paginatedEstimates = filteredEstimates.slice(
    (currentPage - 1) * ROWS_PER_PAGE,
    currentPage * ROWS_PER_PAGE,
  );

  const addToCart = useCallback(
    (estimate: Estimate) => {
      const existing = cart.find((c) => c.id === estimate.id);
      if (existing) {
        setCart(cart.map((c) => (c.id === estimate.id ? { ...c, requestedQty: c.requestedQty + 1 } : c)));
      } else {
        setCart([...cart, { ...JSON.parse(JSON.stringify(estimate)), requestedQty: 1 }]);
      }
    },
    [cart, setCart],
  );

  const handleDeleteEstimate = useCallback(
    async (est: Estimate) => {
      if (!hasPermission('estimates', 'delete')) {
        toast.error('ليس لديك صلاحية للحذف');
        return;
      }
      const ok = await confirm({
        title: 'حذف التقدير',
        message: 'هل أنت متأكد من حذف هذا التقدير؟',
        confirmLabel: 'حذف',
        variant: 'danger',
      });
      if (!ok) return;
      setEstimates(estimates.filter((e) => e.id !== est.id));
      logAudit({
        actionType: 'delete',
        entityType: 'التقديرات',
        entityId: String(est.id),
        title: `حذف تقدير: ${est.desc || est.id}`,
        details: `سعر البيع: ${formatCurrency(est.sellPrice)} | ${formatProductSpecs(est, productFields) || '--'}`,
        targetCollection: 'estimates',
        previousState: est,
      });
      toast.success('تم حذف التقدير');
    },
    [confirm, estimates, hasPermission, productFields, setEstimates, toast],
  );

  const handleCreateWorkOrder = useCallback(async () => {
    if (!hasPermission('workOrders', 'create')) {
      toast.error('ليس لديك صلاحية لإنشاء أوامر تصنيع.');
      return;
    }
    if (cart.length === 0) return;
    const ok = await confirm({
      title: 'إنشاء أوامر تصنيع للمصنع',
      message: workOrdersFromCartMessage(cart),
      confirmLabel: 'إنشاء أوامر التصنيع',
      variant: 'primary',
    });
    if (!ok) return;
    const newWOs = buildWorkOrdersFromCart(cart, generateId);
    setWorkOrders([...newWOs, ...workOrders]);
    newWOs.forEach((wo) => {
      logAudit({
        actionType: 'create',
        entityType: 'أوامر التصنيع',
        entityId: wo.id,
        title: `إنشاء أمر تصنيع: ${wo.id} من التقدير`,
        details: `المنتج: ${wo.items[0]?.desc} (${wo.items[0]?.serialNumber})`,
        targetCollection: 'work_orders',
        nextState: wo,
      });
    });
    setCart([]);
    setActiveTab('workOrders');
  }, [cart, confirm, generateId, hasPermission, setActiveTab, setCart, setWorkOrders, toast, workOrders]);

  const handleCreateProforma = useCallback(() => {
    if (!hasPermission('invoices', 'create')) {
      toast.error('ليس لديك صلاحية لإصدار فواتير مبدئية.');
      return;
    }
    if (cart.length === 0) {
      toast.warning('السلة فارغة.');
      return;
    }
    if (!proformaCustomer) {
      toast.warning('الرجاء اختيار العميل.');
      return;
    }

    const newInvoice = buildProformaInvoiceFromCart(cart, proformaCustomer, customers, currentUser);
    setEditingInvoice(newInvoice);
    setCart([]);
    setProformaCustomer('');
    setActiveTab('invoices');
    setTabStates((prev) => ({ ...prev, invoices: 'edit_invoice' }));
  }, [
    cart,
    currentUser,
    customers,
    hasPermission,
    proformaCustomer,
    setActiveTab,
    setCart,
    setEditingInvoice,
    setProformaCustomer,
    setTabStates,
    toast,
  ]);

  const clearAllFilters = useCallback(() => {
    setSearchTerm('');
    setFilterCategory('');
    setFilterDesc('');
    setFilterLength('');
    setFilterWidth('');
    setFilterHeight('');
    setSortBy('date');
  }, [
    setFilterCategory,
    setFilterDesc,
    setFilterHeight,
    setFilterLength,
    setFilterWidth,
    setSearchTerm,
    setSortBy,
  ]);

  return {
    estimateCategories,
    cart,
    setCart,
    setEditingEstimate,
    hasPermission,
    setPrintData,
    toast,
    viewMode,
    setViewMode,
    viewingAttachmentsFor,
    setViewingAttachmentsFor,
    activeAttachmentIndex,
    setActiveAttachmentIndex,
    isLoadingAttachments,
    searchTerm,
    setSearchTerm,
    filterCategory,
    setFilterCategory,
    filterDesc,
    setFilterDesc,
    filterLength,
    setFilterLength,
    filterWidth,
    setFilterWidth,
    filterHeight,
    setFilterHeight,
    proformaCustomer,
    setProformaCustomer,
    sortBy,
    setSortBy,
    uniqueDescriptions,
    filteredEstimates,
    paginatedEstimates,
    currentPage,
    setCurrentPage,
    rowsPerPage: ROWS_PER_PAGE,
    totalPages,
    handleOpenAttachments,
    handleEditEstimate,
    handleCopyEstimate,
    addToCart,
    handleDeleteEstimate,
    handleCreateWorkOrder,
    handleCreateProforma,
    clearAllFilters,
  };
}
