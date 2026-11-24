import React from 'react';
import { ExportFilterModal, type ExportFilters } from '../../../components/ui/ExportFilterModal';

export interface PurchasesExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (filters: ExportFilters) => void;
}

export const PurchasesExportModal: React.FC<PurchasesExportModalProps> = ({
  isOpen,
  onClose,
  onExport,
}) => {
  return (
    <ExportFilterModal
      isOpen={isOpen}
      onClose={onClose}
      onExport={onExport}
      title="تصدير فواتير المشتريات"
      showRefId={true}
    />
  );
};
