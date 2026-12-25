import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useInvoices } from '../../context/InvoicesContext';
import { useShippingOrders } from '../../context/ShippingOrdersContext';
import { usePrint } from '../../context/PrintContext';
import { useLetters } from '../../context/LettersContext';
import { useWorkOrders } from '../../context/WorkOrdersContext';
import { useDrivers } from '../../context/DriversContext';
import { useSettings } from '../../context/SettingsContext';
import { useCustomers } from '../../context/CustomersContext';
import { AttachmentsGalleryModal } from '../../components/ui/AttachmentsGalleryModal';
import { ExportFilterModal } from '../../components/ui/ExportFilterModal';
import { PageContainer } from '../../components/ui/PageContainer';
import { LettersView } from '../Letters/LettersView';
import { useOutboundFilters } from './hooks/useOutboundFilters';
import { useOutboundActions } from './hooks/useOutboundActions';
import { useShippingOrderForm } from './hooks/useShippingOrderForm';
import { OutboundFiltersBar } from './components/OutboundFiltersBar';
import { GeneralOutboundTable } from './components/GeneralOutboundTable';
import { InvoicesTable } from './components/InvoicesTable';
import { ShippingOrdersTable } from './components/ShippingOrdersTable';
import { ShippingOrderModal } from './components/ShippingOrderModal';
import { NewShippingCustomerModal } from './components/NewShippingCustomerModal';
import { ShippingPrintPromptModal } from './components/ShippingPrintPromptModal';
import type { Invoice, AppUser, WorkOrder } from './types';
import { useSubscription } from '../../context/SubscriptionContext';
import { DriversView } from '../Drivers/DriversView';

export interface OutboundLogViewProps {
  setEditingInvoice: (inv: Invoice | null) => void;
  setActiveTab?: (tab: string) => void;
  setViewState: (state: string) => void;
}

export const OutboundLogView: React.FC<OutboundLogViewProps> = ({
  setEditingInvoice,
  setViewState,
}) => {
  const { hasPermission, currentUser, users } = useAuth();
  const { invoices, setInvoices, deletedInvoices, setDeletedInvoices } = useInvoices();
  const { shippingOrders, setShippingOrders } = useShippingOrders();
  const { setPrintData } = usePrint();
  const { workOrders, setWorkOrders } = useWorkOrders();
  const { letters, setLetters } = useLetters();
  const { drivers } = useDrivers();
  const { generateIdAsync } = useSettings();
  const { customers, setCustomers } = useCustomers();

  const { isLoading: subLoading, hasFeature } = useSubscription();
  const shippingAllowed = subLoading || hasFeature('shipping');
  const canViewDrivers = shippingAllowed && hasPermission('drivers', 'view');
  const filters = useOutboundFilters({
    invoices,
    deletedInvoices,
    shippingOrders,
    letters,
  });

  const actions = useOutboundActions({
    hasPermission,
    currentUser: currentUser as AppUser | null,
    invoices,
    setInvoices,
    deletedInvoices,
    setDeletedInvoices,
    shippingOrders,
    setShippingOrders,
    workOrders: workOrders as WorkOrder[],
    setWorkOrders: setWorkOrders as React.Dispatch<React.SetStateAction<WorkOrder[]>>,
    setPrintData,
    setEditingInvoice,
    setViewState,
    filteredInvoices: filters.filteredInvoices,
    filteredShipping: filters.filteredShipping,
    filteredGeneral: filters.filteredGeneral,
  });

  const shippingForm = useShippingOrderForm({
    shippingOrders,
    setShippingOrders,
    workOrders: workOrders as WorkOrder[],
    setWorkOrders: setWorkOrders as React.Dispatch<React.SetStateAction<WorkOrder[]>>,
    invoices,
    currentUser: currentUser as AppUser | null,
    users: (users || []) as AppUser[],
    customers,
    setCustomers,
    drivers,
    generateIdAsync,
    hasPermission,
    handlePrintShippingOrder: actions.handlePrintShippingOrder,
  });

  // A user who may manage drivers but not view invoices only gets the drivers directory here.
  if (!hasPermission('invoices', 'view')) {
    return canViewDrivers ? <DriversView /> : null;
  }
  const showDrivers = filters.activeSubTab === 'shipping' && filters.shippingView === 'drivers' && canViewDrivers;

  return (
    <PageContainer maxWidth="full">
    <div className="w-full 2xl:max-w-[1800px] mx-auto">
      <ExportFilterModal
        isOpen={actions.exportModalTarget === 'general'}
        onClose={() => actions.setExportModalTarget(null)}
        onExport={actions.exportGeneralToExcel}
        title="تصدير السجل العام"
        showRefId={true}
      />
      <ExportFilterModal
        isOpen={actions.exportModalTarget === 'invoices'}
        onClose={() => actions.setExportModalTarget(null)}
        onExport={actions.exportInvoicesToExcel}
        title="تصدير أرشيف الفواتير"
        showRefId={true}
      />
      <ExportFilterModal
        isOpen={actions.exportModalTarget === 'shipping'}
        onClose={() => actions.setExportModalTarget(null)}
        onExport={actions.exportShippingToExcel}
        title="تصدير سجلات أوامر النقل"
      />

      <OutboundFiltersBar
        activeSubTab={filters.activeSubTab}
        setActiveSubTab={filters.setActiveSubTab}
        shippingView={filters.shippingView}
        setShippingView={filters.setShippingView}
        canViewDrivers={canViewDrivers}
        filterCustomer={filters.filterCustomer}
        setFilterCustomer={filters.setFilterCustomer}
        hasPermission={hasPermission}
        handleCreateInvoice={actions.handleCreateInvoice}
        handleCreateShippingOrder={shippingForm.handleCreateShippingOrder}
        viewMode={filters.viewMode}
        setViewMode={filters.setViewMode}
        searchTerm={filters.searchTerm}
        setSearchTerm={filters.setSearchTerm}
        generalCategoryFilter={filters.generalCategoryFilter}
        setGeneralCategoryFilter={filters.setGeneralCategoryFilter}
        filterType={filters.filterType}
        setFilterType={filters.setFilterType}
        filterSpecialty={filters.filterSpecialty}
        setFilterSpecialty={filters.setFilterSpecialty}
        filterPaymentStatus={filters.filterPaymentStatus}
        setFilterPaymentStatus={filters.setFilterPaymentStatus}
        filterTechnician={filters.filterTechnician}
        setFilterTechnician={filters.setFilterTechnician}
        availableSpecialties={filters.availableSpecialties}
        availableTechnicians={filters.availableTechnicians}
        setSortConfig={filters.setSortConfig}
      />

      <div data-guide="inv-list">
      {filters.activeSubTab === 'general' && (
        <GeneralOutboundTable
          viewMode={filters.viewMode}
          paginatedGeneral={filters.paginatedGeneral}
          filteredGeneral={filters.filteredGeneral}
          currentPage={filters.currentPage}
          setCurrentPage={filters.setCurrentPage}
          rowsPerPage={filters.rowsPerPage}
          totalGeneralPages={filters.totalGeneralPages}
          handleSort={filters.handleSort}
          getSortIcon={filters.getSortIcon}
          hasPermission={hasPermission}
          setPrintData={setPrintData}
          handlePrintShippingOrder={actions.handlePrintShippingOrder}
          openEditShippingOrder={shippingForm.openEditShippingOrder}
          setEditingInvoice={(inv) => setEditingInvoice(inv)}
          setViewState={setViewState}
          deleteInvoice={actions.deleteInvoice}
          deleteShippingOrder={actions.deleteShippingOrder}
          letters={letters}
          setLetters={setLetters}
          setExportModalTarget={actions.setExportModalTarget}
        />
      )}

      {filters.activeSubTab === 'invoices' && (
        <InvoicesTable
          viewMode={filters.viewMode}
          paginatedInvoices={filters.paginatedInvoices}
          filteredInvoices={filters.filteredInvoices}
          currentPage={filters.currentPage}
          setCurrentPage={filters.setCurrentPage}
          rowsPerPage={filters.rowsPerPage}
          totalInvoicesPages={filters.totalInvoicesPages}
          filterType={filters.filterType}
          handleSort={filters.handleSort}
          getSortIcon={filters.getSortIcon}
          hasPermission={hasPermission}
          setPrintData={setPrintData}
          setEditingInvoice={(inv) => setEditingInvoice(inv)}
          setViewState={setViewState}
          deleteInvoice={actions.deleteInvoice}
          setExportModalTarget={actions.setExportModalTarget}
        />
      )}
      </div>

      {showDrivers && <DriversView embedded />}

      {filters.activeSubTab === 'shipping' && shippingAllowed && !showDrivers && (
        <ShippingOrdersTable
          viewMode={filters.viewMode}
          paginatedShipping={filters.paginatedShipping}
          filteredShipping={filters.filteredShipping}
          currentPage={filters.currentPage}
          setCurrentPage={filters.setCurrentPage}
          rowsPerPage={filters.rowsPerPage}
          totalShippingPages={filters.totalShippingPages}
          handleSort={filters.handleSort}
          getSortIcon={filters.getSortIcon}
          hasPermission={hasPermission}
          handlePrintShippingOrder={actions.handlePrintShippingOrder}
          openEditShippingOrder={shippingForm.openEditShippingOrder}
          deleteShippingOrder={actions.deleteShippingOrder}
          handleCreateShippingOrder={shippingForm.handleCreateShippingOrder}
          openGallery={actions.openGallery}
          setExportModalTarget={actions.setExportModalTarget}
        />
      )}

      {filters.activeSubTab === 'letters' && (
        <LettersView searchTerm={filters.searchTerm} />
      )}

      {shippingForm.editingShippingOrder && (
        <ShippingOrderModal
          editingShippingOrder={shippingForm.editingShippingOrder}
          setEditingShippingOrder={shippingForm.setEditingShippingOrder}
          isSavingShipping={shippingForm.isSavingShipping}
          isUploadingAttachments={shippingForm.isUploadingAttachments}
          drivers={drivers}
          users={(users || []) as AppUser[]}
          workOrders={workOrders as WorkOrder[]}
          handleSaveShippingOrder={shippingForm.handleSaveShippingOrder}
          handleShippingOrderFileUpload={shippingForm.handleShippingOrderFileUpload}
          removeShippingOrderAttachment={shippingForm.removeShippingOrderAttachment}
          handleAddNewRow={shippingForm.handleAddNewRow}
          handleItemChange={shippingForm.handleItemChange}
          handleDeleteProduct={shippingForm.factoryProducts.handleDeleteProduct}
          openGallery={actions.openGallery}
          customerSelect={shippingForm.customerSelect}
          factoryProducts={shippingForm.factoryProducts}
        />
      )}

      <NewShippingCustomerModal
        isOpen={shippingForm.customerSelect.newShippingCustomerModalOpen}
        onClose={() => shippingForm.customerSelect.setNewShippingCustomerModalOpen(false)}
        form={shippingForm.customerSelect.newShippingCustomerForm}
        setForm={shippingForm.customerSelect.setNewShippingCustomerForm}
        onSave={shippingForm.customerSelect.handleSaveDetailedShippingCustomer}
      />

      <ShippingPrintPromptModal
        shippingPrintPrompt={actions.shippingPrintPrompt}
        onClose={() => actions.setShippingPrintPrompt(null)}
        setPrintData={setPrintData}
      />

      <AttachmentsGalleryModal
        isOpen={actions.isGalleryOpen}
        onClose={() => actions.setIsGalleryOpen(false)}
        images={actions.galleryImages}
        initialIndex={actions.galleryIndex}
        title={actions.galleryTitle}
      />
    </div>
    </PageContainer>
  );
};
