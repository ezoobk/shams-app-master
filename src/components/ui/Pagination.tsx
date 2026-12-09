import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';
import { pageWindow } from './pageWindow';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
}

/** Previous / numbered pages / next, collapsing long ranges with an ellipsis. Renders nothing for one page. */
export const Pagination: React.FC<PaginationProps> = ({ currentPage, totalPages, onPageChange, className = '' }) => {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="الصفحات" className={`flex flex-wrap items-center justify-center gap-1.5 ${className}`}>
      <Button
        variant="secondary"
        size="sm"
        icon={ChevronRight}
        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
        disabled={currentPage === 1}
      >
        السابق
      </Button>
      <div className="flex items-center gap-1 px-1">
        {pageWindow(currentPage, totalPages).map((item, idx) =>
          item === '...' ? (
            <span key={`gap-${idx}`} className="px-1.5 text-ink-muted" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-label={`الصفحة ${item}`}
              aria-current={item === currentPage ? 'page' : undefined}
              onClick={() => onPageChange(item)}
              className={`min-w-8 h-8 px-2 text-xs font-semibold tabular-nums rounded-control transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary ${
                item === currentPage ? 'bg-brand-primary text-white shadow-card' : 'text-ink hover:bg-surface-muted'
              }`}
            >
              {item}
            </button>
          )
        )}
      </div>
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
  );
};
