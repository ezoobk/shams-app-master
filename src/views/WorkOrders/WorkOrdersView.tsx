import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useWorkOrders } from '../../context/WorkOrdersContext';
import { useEstimates } from '../../context/EstimatesContext';
import { useCustomers } from '../../context/CustomersContext';
import { useDrivers } from '../../context/DriversContext';
import { useSettings } from '../../context/SettingsContext';
import { usePrint } from '../../context/PrintContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useShippingOrders } from '../../context/ShippingOrdersContext';
import { useInvoices } from '../../context/InvoicesContext';
import { useInventory } from '../../context/InventoryContext';
import { useToast } from '../../context/ToastContext';
import { useNavigation } from '../../context/NavigationContext';
import { PageContainer } from '../../components/ui/PageContainer';

import type { ExportFilters } from '../../components/ui/ExportFilterModal';
import type { FlattenedWorkOrderItem } from './types';
import { exportWorkOrdersToExcel } from './utils/workOrderExport';
import { useWorkOrdersFilter } from './hooks/useWorkOrdersFilter';
import { useWorkOrdersSelection } from './hooks/useWorkOrdersSelection';
import { useShippingModal } from './hooks/useShippingModal';
import { useLegacyImport } from './hooks/useLegacyImport';
import { useWorkOrderPrint } from './hooks/useWorkOrderPrint';
import { useWorkOrderStatusActions } from './hooks/useWorkOrderStatusActions';

import { ProductStockModal } from './ProductStockModal';
import { ReadyStockModal } from './ReadyStockModal';
import { WorkOrdersHeader } from './components/WorkOrdersHeader';
import { WorkOrdersFilterBar } from './components/WorkOrdersFilterBar';
import { WorkOrdersTable } from './components/WorkOrdersTable';
import { WorkOrdersGrid } from './components/WorkOrdersGrid';
import { WorkOrdersPagination } from './components/WorkOrdersPagination';
import { WorkOrdersSelectionBar } from './components/WorkOrdersSelectionBar';
import { WorkOrdersModalsHost } from './components/WorkOrdersModalsHost';
import { isBatchLine } from '../../config/productionBatch';
import { useProductFields } from '../../hooks/useProductFields';
import { useSubscription } from '../../context/SubscriptionContext';
import { SubTabNav } from '../../components/ui/SubTabNav';
import { ClipboardList, Factory } from 'lucide-react';
import { NewWorkOrderChoiceModal } from './open/NewWorkOrderChoiceModal';
import { OpenWorkOrdersPanel } from './open/OpenWorkOrdersPanel';

export interface WorkOrdersViewProps {
  setViewState?: (state: string, targetTab?: string) => void;
  setEditingInvoice?: (inv: unknown) => void;
  setActiveTab?: (tab: string) => void;
  setTabStates?: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}

export const WorkOrdersView: React.FC<WorkOrdersViewProps> = ({
  setViewState,
  setEditingInvoice = () => {},
  setActiveTab = () => {},
  setTabStates = () => {},
}) => {
  const { invoices, setInvoices } = useInvoices();
  const { workOrders, setWorkOrders } = useWorkOrders();
  const { worksOf } = useMaterials();
  const { generateId, generateIdAsync } = useSettings();
  const { fields: productFields } = useProductFields();
  const { drivers } = useDrivers();
  const { shippingOrders, setShippingOrders } = useShippingOrders();
  const { setPrintData } = usePrint();
  const { customers } = useCustomers();
  const { setEditingEstimate, setEditingContext } = useEstimates();
  const { hasPermission, currentUser } = useAuth();
  const toast = useToast();
  const { enabled: stockOn } = useInventory();
  const [issuing, setIssuing] = useState<FlattenedWorkOrderItem | null>(null);

  const [showExportModal, setShowExportModal] = useState(false);
  const [showTechnicianInvoiceModal, setShowTechnicianInvoiceModal] = useState(false);

  // Filter Hook
  const filterState = useWorkOrdersFilter({ workOrders, invoices, shippingOrders });

  // Selection Hook
  const selectionState = useWorkOrdersSelection({
    workOrders,
    invoices,
    shippingOrders,
    customers,
    currentUser,
    hasPermission,
    setEditingInvoice,
    setActiveTab,
    setTabStates,
  });

  // Status Actions Hook
  const statusActions = useWorkOrderStatusActions({
    workOrders,
    setWorkOrders,
    invoices,
    shippingOrders,
    hasPermission,
    setSelectedItemsForInvoice: selectionState.setSelectedItemsForInvoice,
  });

  // Shipping Modal Hook
  const shippingModal = useShippingModal({
    workOrders,
    setWorkOrders,
    shippingOrders,
    setShippingOrders,
    drivers,
    currentUser,
    generateIdAsync,
    setPrintData,
    hasPermission,
    clearSelection: selectionState.clearSelection,
    invoices,
  });

  // Legacy Import Hook
  const legacyImport = useLegacyImport({
    setWorkOrders,
    setInvoices,
    generateId,
    hasPermission,
  });

  // Print & Gallery Hook
  const { activeTab, navParams, navigate, updateNavParams } = useNavigation();
  const printState = useWorkOrderPrint({ setPrintData });
  const { hasFeature } = useSubscription();

  // Products made from estimates, or open work orders (no estimate, no template).
  // Without estimates (contractors on Starter) the work is all in open orders.
  const section = navParams.workOrdersSection ?? (hasFeature('estimates') || workOrders.length > 0 ? 'products' : 'open');
  const [showNewChoice, setShowNewChoice] = useState(false);
  const [openCreateRequest, setOpenCreateRequest] = useState(0);
  const canCreate = hasPermission('workOrders', 'create');
  const canFromEstimate = hasFeature('estimates') && hasPermission('estimates', 'view');
  useEffect(() => {
    // Dashboard «أمر تصنيع» arrives with workOrdersCreate.
    if (navParams.workOrdersCreate) {
      if (canCreate) setShowNewChoice(true);
      updateNavParams({ workOrdersCreate: undefined });
    }
  }, [navParams.workOrdersCreate, canCreate, updateNavParams]);

  // Escape key handler
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeTab !== 'workOrders') return;

        if (statusActions.statusModalData) statusActions.setStatusModalData(null);
        else if (printState.isGalleryOpen) printState.closeGallery();
        else if (printState.woPrintPrompt) printState.setWoPrintPrompt(null);
        else if (shippingModal.showShippingModal) shippingModal.setShowShippingModal(false);
        else if (legacyImport.showLegacyImportModal) legacyImport.setShowLegacyImportModal(false);
        else if (selectionState.selectedItemsForInvoice.length > 0) selectionState.clearSelection();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [
    printState,
    shippingModal,
    legacyImport,
    selectionState,
    statusActions,
    activeTab,
  ]);

  const handleOpenMaterials = (item: FlattenedWorkOrderItem) => {
    setEditingEstimate(item);
    setEditingContext({ type: 'workOrder', woId: item._woId });
    setViewState?.('calculator');
    window.scrollTo(0, 0);
  };

  const handlePrepareShippingModal = () => {
    if (selectionState.selectedItemsFull.some((i) => (isBatchLine(i) ? i.readyQty <= i.shippedQty : i.mfgStatus !== 'جاهز'))) {
      toast.warning('لا يمكن نقل المنتجات إلا بعد أن تصبح جاهزة.');
      return;
    }
    const uniqueCustomers = new Set(
      selectionState.selectedItemsFull
        // A batch may be sold to several customers: whoever takes this load is chosen in the window.
        .flatMap((i) => (isBatchLine(i) && i.invs.length > 1 ? [] : [i.inv?.customerName || i.customerName]))
        .filter(Boolean)
    );
    if (uniqueCustomers.size > 1) {
      toast.warning('لا يمكن إنشاء أمر نقل واحد لمنتجات تابعة لزبائن مختلفين.');
      return;
    }
    const detectedCustomer = Array.from(uniqueCustomers)[0] || '';
    shippingModal.setShippingQty({});
    shippingModal.setShippingCustomerName(detectedCustomer);
    shippingModal.setShowShippingModal(true);
  };

  const handleExportExcel = (filters: ExportFilters) => {
    exportWorkOrdersToExcel(filterState.sortedFlattenedItems, filters, productFields);
    setShowExportModal(false);
  };

  const commonViewProps = {
    paginatedItems: filterState.paginatedItems,
    selectedItemsForInvoice: selectionState.selectedItemsForInvoice,
    hasPrintPermission: hasPermission('workOrders', 'print'),
    hasDeletePermission: false,
    hasChangeStatusPermission: hasPermission('workOrders', 'change_status'),
    hasEditPermission: hasPermission('workOrders', 'edit'),
    onSelectForInvoice: selectionState.handleSelectForInvoice,
    onPrintWorkOrder: printState.handlePrintWorkOrder,
    onDeleteWorkOrder: () => {},
    onToggleStatus: statusActions.toggleStatus,
    onOpenGallery: printState.openGallery,
    onCancelShippingForProduct: shippingModal.handleCancelShippingForProduct,
    onPrintShippingOrder: (so: unknown) => setPrintData({ type: 'SHIPPING_ORDER', data: so }),
    onOpenMaterials: handleOpenMaterials,
    onIssueMaterials: stockOn ? setIssuing : undefined,
  };

  return (
    <PageContainer className="relative pb-40">
      <WorkOrdersHeader
        viewMode={filterState.viewMode}
        onViewModeChange={filterState.setViewMode}
        onOpenLegacyImportModal={() => legacyImport.setShowLegacyImportModal(true)}
        showProductTools={section === 'products'}
        onCreate={canCreate ? () => setShowNewChoice(true) : undefined}
      />

      <SubTabNav
        ariaLabel="أقسام أوامر التصنيع"
        tabs={[
          { id: 'products', label: 'منتجات أوامر التصنيع', icon: Factory },
          { id: 'open', label: 'أوامر العمل المفتوحة', icon: ClipboardList },
        ]}
        activeTab={section}
        onChange={(id) => updateNavParams({ workOrdersSection: id as 'products' | 'open' })}
      />

      <NewWorkOrderChoiceModal
        isOpen={showNewChoice}
        onClose={() => setShowNewChoice(false)}
        onOpenOrder={() => {
          setShowNewChoice(false);
          updateNavParams({ workOrdersSection: 'open' });
          setOpenCreateRequest((n) => n + 1);
        }}
        onFromEstimate={
          canFromEstimate
            ? () => {
                setShowNewChoice(false);
                navigate('estimates');
              }
            : null
        }
      />

      {section === 'open' ? (
        <OpenWorkOrdersPanel createRequest={openCreateRequest} />
      ) : (
        <>
          <WorkOrdersFilterBar
            searchTerm={filterState.searchTerm}
            filterMfgStatus={filterState.filterMfgStatus}
            filterSaleStatus={filterState.filterSaleStatus}
            filterShipping={filterState.filterShipping}
            filterProductivity={filterState.filterProductivity}
            filterProductivitySpecialty={filterState.filterProductivitySpecialty}
            filterDesc={filterState.filterDesc}
            filterLength={filterState.filterLength}
            filterWidth={filterState.filterWidth}
            filterHeight={filterState.filterHeight}
            availableProductivitySpecialties={filterState.availableProductivitySpecialties}
            uniqueDescriptions={filterState.uniqueDescriptions}
            onSearchChange={filterState.setSearchTerm}
            onMfgStatusChange={filterState.setFilterMfgStatus}
            onSaleStatusChange={filterState.setFilterSaleStatus}
            onShippingChange={filterState.setFilterShipping}
            onProductivityChange={filterState.setFilterProductivity}
            onProductivitySpecialtyChange={filterState.setFilterProductivitySpecialty}
            onDescChange={filterState.setFilterDesc}
            onLengthChange={filterState.setFilterLength}
            onWidthChange={filterState.setFilterWidth}
            onHeightChange={filterState.setFilterHeight}
            onClearFilters={filterState.handleClearFilters}
          />

          <div data-guide="wo-list">
          {filterState.viewMode === 'table' ? (
            <WorkOrdersTable
              {...commonViewProps}
              sortConfig={filterState.sortConfig}
              onSort={filterState.handleSort}
            />
          ) : (
            <WorkOrdersGrid {...commonViewProps} />
          )}
          </div>

          <WorkOrdersPagination
            currentPage={filterState.currentPage}
            totalPages={filterState.totalPages}
            totalCount={filterState.sortedFlattenedItems.length}
            rowsPerPage={filterState.rowsPerPage}
            onPageChange={filterState.setCurrentPage}
            onOpenExportModal={() => setShowExportModal(true)}
          />

          <WorkOrdersSelectionBar
            selectedCount={selectionState.selectedItemsForInvoice.length}
            mixedSaleStatus={selectionState.mixedSaleStatus}
            allUnsold={selectionState.allUnsold}
            allSold={selectionState.allSold}
            finalCustomer={selectionState.finalCustomer}
            hasInvoicesCreatePermission={hasPermission('invoices', 'create')}
            onFinalCustomerChange={selectionState.setFinalCustomer}
            onOpenTechnicianInvoiceModal={() => setShowTechnicianInvoiceModal(true)}
            onCreateFinalInvoice={selectionState.createFinalInvoice}
            onPrepareShippingModal={handlePrepareShippingModal}
          />
        </>
      )}

      <WorkOrdersModalsHost
        showExportModal={showExportModal}
        onCloseExportModal={() => setShowExportModal(false)}
        onExportExcel={handleExportExcel}
        showTechnicianInvoiceModal={showTechnicianInvoiceModal}
        onCloseTechnicianInvoiceModal={() => setShowTechnicianInvoiceModal(false)}
        selectedItemsForInvoice={selectionState.selectedItemsForInvoice}
        workOrders={workOrders}
        invoices={invoices}
        customers={customers}
        worksOf={worksOf}
        onConfirmTechnicianInvoice={selectionState.handleConfirmTechnicianInvoice}
        shippingModal={shippingModal}
        legacyImport={legacyImport}
        printState={printState}
        statusActions={statusActions}
        onPrintWithAttachments={() => {
          if (printState.woPrintPrompt) {
            setPrintData({ type: 'WORK_ORDER', data: printState.woPrintPrompt.wo });
            printState.setWoPrintPrompt(null);
          }
        }}
        onPrintWithoutAttachments={() => {
          if (printState.woPrintPrompt) {
            setPrintData({
              type: 'WORK_ORDER',
              data: printState.woPrintPrompt.wo,
              excludeAttachments: true,
            });
            printState.setWoPrintPrompt(null);
          }
        }}
      />

      {issuing && (
        <ProductStockModal
          serial={issuing.serialNumber}
          title={issuing.desc || ''}
          canIssue={hasPermission('workOrders', 'issue_materials')}
          onClose={() => setIssuing(null)}
        />
      )}
      {statusActions.readyStock && (
        <ReadyStockModal
          lines={statusActions.readyStock.lines}
          pieces={statusActions.readyStock.pieces}
          onConfirm={statusActions.readyStock.confirm}
          onClose={() => statusActions.setReadyStock(null)}
        />
      )}
    </PageContainer>
  );
};

export default WorkOrdersView;
