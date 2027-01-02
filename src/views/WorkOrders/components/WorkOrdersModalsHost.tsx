import React from 'react';
import type { WorkOrder, Invoice, Customer, WorksOf } from '../../../types';
import { ExportFilterModal } from '../../../components/ui/ExportFilterModal';
import type { ExportFilters } from '../../../components/ui/ExportFilterModal';
import { TechnicianInvoiceModal } from '../TechnicianInvoiceModal';
import { WorkOrderShippingModal } from './WorkOrderShippingModal';
import { AttachmentsGalleryModal } from '../../../components/ui/AttachmentsGalleryModal';
import { WorkOrderPrintPromptModal } from './WorkOrderPrintPromptModal';
import { WorkOrderLegacyImportModal } from './WorkOrderLegacyImportModal';
import { WorkOrderStatusModal } from '../WorkOrderStatusModal';
import type { useShippingModal } from '../hooks/useShippingModal';
import type { useLegacyImport } from '../hooks/useLegacyImport';
import type { useWorkOrderPrint } from '../hooks/useWorkOrderPrint';
import type { useWorkOrderStatusActions } from '../hooks/useWorkOrderStatusActions';

export interface WorkOrdersModalsHostProps {
  showExportModal: boolean;
  onCloseExportModal: () => void;
  onExportExcel: (filters: ExportFilters) => void;
  showTechnicianInvoiceModal: boolean;
  onCloseTechnicianInvoiceModal: () => void;
  selectedItemsForInvoice: string[];
  workOrders: WorkOrder[];
  invoices: Invoice[];
  customers: Customer[];
  worksOf: WorksOf[];
  onConfirmTechnicianInvoice: (data: {
    technicianName: string;
    specialty: string;
    items: Array<{ sellPrice?: number | string; requestedQty?: number | string }>;
  }) => void;
  shippingModal: ReturnType<typeof useShippingModal>;
  legacyImport: ReturnType<typeof useLegacyImport>;
  printState: ReturnType<typeof useWorkOrderPrint>;
  statusActions: ReturnType<typeof useWorkOrderStatusActions>;
  onPrintWithAttachments: () => void;
  onPrintWithoutAttachments: () => void;
}

export const WorkOrdersModalsHost: React.FC<WorkOrdersModalsHostProps> = ({
  showExportModal,
  onCloseExportModal,
  onExportExcel,
  showTechnicianInvoiceModal,
  onCloseTechnicianInvoiceModal,
  selectedItemsForInvoice,
  workOrders,
  invoices,
  customers,
  worksOf,
  onConfirmTechnicianInvoice,
  shippingModal,
  legacyImport,
  printState,
  statusActions,
  onPrintWithAttachments,
  onPrintWithoutAttachments,
}) => {
  return (
    <>
      <ExportFilterModal
        isOpen={showExportModal}
        onClose={onCloseExportModal}
        onExport={onExportExcel}
        title="تصدير أوامر التصنيع"
        showWorkOrderId={true}
      />

      <TechnicianInvoiceModal
        isOpen={showTechnicianInvoiceModal}
        onClose={onCloseTechnicianInvoiceModal}
        selectedItems={workOrders
          .flatMap((wo) => wo.items || [])
          .filter((i) => selectedItemsForInvoice.includes(i.serialNumber))}
        allInvoices={invoices}
        onConfirm={onConfirmTechnicianInvoice}
      />

      <WorkOrderShippingModal
        isOpen={shippingModal.showShippingModal}
        onClose={() => {
          shippingModal.setShowShippingModal(false);
          shippingModal.setShippingAttachments([]);
        }}
        shippingCustomerName={shippingModal.shippingCustomerName}
        setShippingCustomerName={shippingModal.setShippingCustomerName}
        driverId={shippingModal.driverId}
        setDriverId={shippingModal.setDriverId}
        destination={shippingModal.destination}
        setDestination={shippingModal.setDestination}
        shippingContents={shippingModal.shippingContents}
        setShippingContents={shippingModal.setShippingContents}
        shippingQty={shippingModal.shippingQty}
        setShippingQty={shippingModal.setShippingQty}
        shippableQtyOf={shippingModal.shippableQtyOf}
        buyersNote={shippingModal.buyersNote}
        shippingAttachments={shippingModal.shippingAttachments}
        handleShippingFileUpload={shippingModal.handleShippingFileUpload}
        removeShippingAttachment={shippingModal.removeShippingAttachment}
        openGallery={printState.openGallery}
        includeAttachmentsInPrint={shippingModal.includeAttachmentsInPrint}
        setIncludeAttachmentsInPrint={shippingModal.setIncludeAttachmentsInPrint}
        isSavingShipping={shippingModal.isSavingShipping}
        isUploadingAttachments={shippingModal.isUploadingAttachments}
        onConfirmShipping={() => shippingModal.generateShippingOrder(selectedItemsForInvoice)}
        selectedItemsForInvoice={selectedItemsForInvoice}
        workOrders={workOrders}
        customers={customers}
      />

      <AttachmentsGalleryModal
        isOpen={printState.isGalleryOpen}
        onClose={printState.closeGallery}
        images={printState.galleryImages}
        initialIndex={printState.galleryIndex}
        title={printState.galleryTitle}
      />

      <WorkOrderPrintPromptModal
        promptData={printState.woPrintPrompt}
        onClose={() => printState.setWoPrintPrompt(null)}
        onPrintWithAttachments={onPrintWithAttachments}
        onPrintWithoutAttachments={onPrintWithoutAttachments}
      />

      <WorkOrderLegacyImportModal
        isOpen={legacyImport.showLegacyImportModal}
        onClose={() => legacyImport.setShowLegacyImportModal(false)}
        legacyItems={legacyImport.legacyItems}
        setLegacyItems={legacyImport.setLegacyItems}
        onSave={legacyImport.handleSaveLegacyItems}
      />

      <WorkOrderStatusModal
        isOpen={Boolean(statusActions.statusModalData)}
        onClose={() => statusActions.setStatusModalData(null)}
        item={statusActions.statusModalData?.item ?? null}
        woId={statusActions.statusModalData?.woId}
        woDate={statusActions.statusModalData?.woDate}
        worksOf={worksOf}
        onSave={(statuses, status, readyQty) => void statusActions.handleSaveSectionStatuses(statuses, status, readyQty)}
      />
    </>
  );
};
