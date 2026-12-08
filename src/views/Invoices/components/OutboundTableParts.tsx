import React from 'react';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { RefText } from '../../../components/ui/RefText';

/** Clickable column header that sorts the outbound lists. */
export const SortableTh: React.FC<{
  label: React.ReactNode;
  sortKey: string;
  handleSort: (key: string) => void;
  getSortIcon: (key: string) => React.ReactNode;
  className?: string;
}> = ({ label, sortKey, handleSort, getSortIcon, className = '' }) => (
  <th scope="col" className={`px-4 py-3 font-semibold ${className}`}>
    <button
      type="button"
      onClick={() => handleSort(sortKey)}
      className="group inline-flex items-center gap-1 rounded-sm hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary"
    >
      {label} {getSortIcon(sortKey)}
    </button>
  </th>
);

/** Reference number shown as a monospace chip. */
export const RefChip: React.FC<{ value: string; className?: string }> = ({ value, className = '' }) => (
  <RefText
    value={value}
    className={`font-mono tabular-nums text-xs font-semibold text-ink bg-surface-muted px-2 py-1 rounded-md break-words whitespace-normal max-w-full leading-relaxed ${className}`}
  />
);

/** Export button, "showing x to y of z" and previous/next paging under each outbound list. */
export const OutboundTableFooter: React.FC<{
  onExport: () => void;
  total: number;
  noun: string;
  currentPage: number;
  rowsPerPage: number;
  totalPages: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
}> = ({ onExport, total, noun, currentPage, rowsPerPage, totalPages, setCurrentPage }) => {
  if (total === 0) return null;
  const from = (currentPage - 1) * rowsPerPage + 1;
  const to = Math.min(currentPage * rowsPerPage, total);
  return (
    <div className="px-4 py-3 border-t border-border-subtle bg-surface-muted/60 flex flex-col md:flex-row gap-3 items-center justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="sm" icon={Download} onClick={onExport}>
          تصدير Excel
        </Button>
        <span className="text-sm text-ink-muted tabular-nums">
          عرض {from} إلى {to} من {total} {noun}
        </span>
      </div>
      {totalPages > 1 && (
        <nav aria-label="الصفحات" className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={ChevronRight}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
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
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
          >
            التالي
          </Button>
        </nav>
      )}
    </div>
  );
};
