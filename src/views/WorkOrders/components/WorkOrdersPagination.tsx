import React from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { Button } from '../../../components/ui/Button';

interface WorkOrdersPaginationProps {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  rowsPerPage: number;
  onPageChange: (page: number) => void;
  onOpenExportModal: () => void;
}

export const WorkOrdersPagination: React.FC<WorkOrdersPaginationProps> = ({
  currentPage,
  totalPages,
  totalCount,
  rowsPerPage,
  onPageChange,
  onOpenExportModal,
}) => {
  if (totalCount === 0) return null;

  return (
    <div className="mt-4 px-4 py-3 rounded-card border border-border-subtle bg-surface-card shadow-card flex flex-col md:flex-row gap-3 items-center justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="sm" icon={Download} onClick={onOpenExportModal}>
          تصدير Excel
        </Button>
        <span className="text-sm text-ink-muted tabular-nums">
          عرض {(currentPage - 1) * rowsPerPage + 1} إلى {Math.min(currentPage * rowsPerPage, totalCount)} من {totalCount} منتج
        </span>
      </div>
      {totalPages > 1 && (
        <nav aria-label="الصفحات" className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={ChevronRight}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
          >
            السابق
          </Button>
          <span className="px-3 text-sm font-semibold text-ink tabular-nums" aria-current="page">
            {currentPage} / {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            iconEnd={ChevronLeft}
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
          >
            التالي
          </Button>
        </nav>
      )}
    </div>
  );
};
