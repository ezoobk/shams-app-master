import React from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { Button } from '../../../components/ui/Button';

interface LettersPaginationFooterProps {
  totalCount: number;
  currentPage: number;
  rowsPerPage: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
  onOpenExportModal: () => void;
}

/** Bottom bar containing Excel export trigger, item range summary, and page controls. */
export const LettersPaginationFooter: React.FC<LettersPaginationFooterProps> = ({
  totalCount,
  currentPage,
  rowsPerPage,
  totalPages,
  onPageChange,
  onOpenExportModal,
}) => {
  if (totalCount === 0) return null;

  return (
    <div className="px-4 py-3 border-t border-border-subtle bg-surface-muted/60 flex flex-col md:flex-row gap-3 items-center justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="sm" icon={Download} onClick={onOpenExportModal}>
          تصدير Excel
        </Button>
        <span className="text-sm text-ink-muted tabular-nums">
          عرض {(currentPage - 1) * rowsPerPage + 1} إلى {Math.min(currentPage * rowsPerPage, totalCount)} من {totalCount} رسالة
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
