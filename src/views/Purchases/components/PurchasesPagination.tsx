import React from 'react';
import { Download } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Pagination } from '../../../components/ui/Pagination';

export interface PurchasesPaginationProps {
  filteredCount: number;
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  rowsPerPage: number;
  totalPages: number;
  onOpenExportModal: () => void;
}

export const PurchasesPagination: React.FC<PurchasesPaginationProps> = ({
  filteredCount,
  currentPage,
  setCurrentPage,
  rowsPerPage,
  totalPages,
  onOpenExportModal,
}) => {
  if (filteredCount === 0) return null;

  return (
    <div className="flex flex-col sm:flex-row justify-between items-center gap-3 bg-surface-card border border-border-subtle rounded-card px-4 py-3 mb-6 shadow-card">
      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="secondary" size="sm" icon={Download} onClick={onOpenExportModal} title="تصدير جدول المشتريات إلى Excel">
          تصدير Excel
        </Button>
        <span className="text-sm text-ink-muted tabular-nums">
          عرض {(currentPage - 1) * rowsPerPage + 1} إلى {Math.min(currentPage * rowsPerPage, filteredCount)} من {filteredCount} فاتورة
        </span>
      </div>
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={(page) => {
          setCurrentPage(page);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
};
