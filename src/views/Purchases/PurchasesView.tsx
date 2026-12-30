import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { usePurchases } from '../../context/PurchasesContext';
import { useSuppliers } from '../../context/SuppliersContext';
import { useMaterials } from '../../context/MaterialsContext';
import { usePrint } from '../../context/PrintContext';
import { useSettings } from '../../context/SettingsContext';
import { PageContainer } from '../../components/ui/PageContainer';

import { usePurchasesFilters } from './hooks/usePurchasesFilters';
import { usePurchasesActions } from './hooks/usePurchasesActions';
import { usePurchaseEditor } from './hooks/usePurchaseEditor';

import { PurchasesFiltersBar } from './components/PurchasesFiltersBar';
import { PurchasesCardsView } from './components/PurchasesCardsView';
import { PurchasesTableView } from './components/PurchasesTableView';
import { PurchasesPagination } from './components/PurchasesPagination';
import { PurchasesExportModal } from './components/PurchasesExportModal';
import { PurchaseInvoiceEditorModal } from './components/PurchaseInvoiceEditorModal';
import { PurchaseInvoiceDetailsModal } from './components/PurchaseInvoiceDetailsModal';
import { PurchaseAttachmentsLightboxModal } from './components/PurchaseAttachmentsLightboxModal';
import { RecordPaymentModal, type PayableDocument } from '../../components/payments';
import type { PurchaseInvoice } from '../../types';

export interface PurchasesViewProps {
  initialSupplierFilter?: string;
  onClearSupplierFilter?: () => void;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  initialSupplierFilter,
  onClearSupplierFilter,
}) => {
  const { purchaseInvoices, setPurchaseInvoices } = usePurchases();
  const { suppliers, setSuppliers } = useSuppliers();
  const { masterMaterials, setMasterMaterials } = useMaterials();
  const { setPrintData } = usePrint();
  const { generateIdAsync, idCountersRef } = useSettings();
  const { currentUser, users, hasPermission } = useAuth();

  const hasCreatePermission = hasPermission('purchases', 'create');
  const hasEditPermission = hasPermission('purchases', 'edit');
  const hasDeletePermission = hasPermission('purchases', 'delete');
  const hasPrintPermission = hasPermission('purchases', 'print');
  const [paymentTarget, setPaymentTarget] = useState<PayableDocument | null>(null);
  const openPayments = hasPermission('payments', 'view')
    ? (inv: PurchaseInvoice) =>
        setPaymentTarget({
          id: inv.id,
          partyName: inv.supplierName,
          netTotal: Number(inv.netTotal) || 0,
          paidAmount: inv.paidAmount,
          externalNumber: inv.invoiceNumber,
        })
    : undefined;

  const filters = usePurchasesFilters({
    purchaseInvoices,
    suppliers,
    users,
    initialSupplierFilter,
  });

  const actions = usePurchasesActions({
    purchaseInvoices,
    setPurchaseInvoices,
    filteredInvoices: filters.filteredInvoices,
    hasDeletePermission,
    hasPrintPermission,
    setPrintData,
  });

  const editor = usePurchaseEditor({
    purchaseInvoices,
    setPurchaseInvoices,
    suppliers,
    setSuppliers,
    masterMaterials,
    setMasterMaterials,
    currentUser,
    generateIdAsync,
    hasCreatePermission,
    hasEditPermission,
    idCountersRef,
  });

  return (
    <PageContainer>
      <div className="space-y-4">
      {/* Filters, Search, Totals & Actions Bar */}
      <PurchasesFiltersBar
        viewMode={filters.viewMode}
        setViewMode={filters.setViewMode}
        searchTerm={filters.searchTerm}
        setSearchTerm={filters.setSearchTerm}
        filterSupplier={filters.filterSupplier}
        setFilterSupplier={filters.setFilterSupplier}
        filterUser={filters.filterUser}
        setFilterUser={filters.setFilterUser}
        filterStatus={filters.filterStatus}
        setFilterStatus={filters.setFilterStatus}
        filterPaymentStatus={filters.filterPaymentStatus}
        setFilterPaymentStatus={filters.setFilterPaymentStatus}
        sortBy={filters.sortBy}
        setSortBy={filters.setSortBy}
        suppliers={suppliers}
        creatorUsersList={filters.creatorUsersList}
        totalPurchasesSum={filters.totalPurchasesSum}
        totalInvoicesCount={purchaseInvoices.length}
        draftInvoicesCount={filters.draftInvoicesCount}
        onOpenNewInvoice={editor.handleOpenNewInvoice}
        onOpenExportModal={() => actions.setShowExportModal(true)}
        onClearSupplierFilter={onClearSupplierFilter}
        hasCreatePermission={hasCreatePermission}
      />

      {/* Main Content: Cards View or Table View */}
      {filters.viewMode === 'cards' ? (
        <PurchasesCardsView
          invoices={filters.paginatedInvoices}
          onViewDetails={actions.setViewingInvoiceDetails}
          onPrint={actions.handlePrintInvoice}
          onEdit={editor.handleEditInvoice}
          onDelete={actions.handleDeleteInvoice}
          onViewAttachments={actions.handleOpenAttachments}
          hasPrintPermission={hasPrintPermission}
          hasEditPermission={hasEditPermission}
          hasDeletePermission={hasDeletePermission}
          onPayments={openPayments}
        />
      ) : (
        <PurchasesTableView
          invoices={filters.paginatedInvoices}
          currentPage={filters.currentPage}
          rowsPerPage={filters.rowsPerPage}
          onViewDetails={actions.setViewingInvoiceDetails}
          onPrint={actions.handlePrintInvoice}
          onEdit={editor.handleEditInvoice}
          onDelete={actions.handleDeleteInvoice}
          onViewAttachments={actions.handleOpenAttachments}
          hasPrintPermission={hasPrintPermission}
          hasEditPermission={hasEditPermission}
          hasDeletePermission={hasDeletePermission}
          onPayments={openPayments}
        />
      )}

      {/* Pagination & Quick Export Bar */}
      <PurchasesPagination
        filteredCount={filters.filteredInvoices.length}
        currentPage={filters.currentPage}
        setCurrentPage={filters.setCurrentPage}
        rowsPerPage={filters.rowsPerPage}
        totalPages={filters.totalPages}
        onOpenExportModal={() => actions.setShowExportModal(true)}
      />

      {/* Modals */}
      <PurchasesExportModal
        isOpen={actions.showExportModal}
        onClose={() => actions.setShowExportModal(false)}
        onExport={actions.exportPurchasesToExcel}
      />

      <PurchaseInvoiceEditorModal
        editor={editor}
        suppliers={suppliers}
        masterMaterials={masterMaterials}
        canCreateMaterials={hasPermission('materials', 'create')}
        currentUser={currentUser}
      />

      <PurchaseInvoiceDetailsModal
        // The live row: a return made from here changes it.
        invoice={actions.viewingInvoiceDetails && (purchaseInvoices.find((i) => i.id === actions.viewingInvoiceDetails!.id) ?? null)}
        onClose={() => actions.setViewingInvoiceDetails(null)}
        onPrint={actions.handlePrintInvoice}
        onOpenAttachment={actions.handleOpenAttachments}
        hasPrintPermission={hasPrintPermission}
        hasEditPermission={hasEditPermission}
        isAttachmentViewerOpen={Boolean(actions.viewingAttachmentsFor)}
      />

      <PurchaseAttachmentsLightboxModal
        invoice={actions.viewingAttachmentsFor}
        activeIdx={actions.activeAttachmentIdx}
        setActiveIdx={actions.setActiveAttachmentIdx}
        onClose={() => actions.setViewingAttachmentsFor(null)}
      />

      {paymentTarget && (
        <RecordPaymentModal partyType="supplier" document={paymentTarget} onClose={() => setPaymentTarget(null)} />
      )}
      </div>
    </PageContainer>
  );
};
