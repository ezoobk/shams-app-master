import React from 'react';
import { Pagination } from '../../../../components/ui/Pagination';
import { Select } from '../../../../components/ui/Field';

interface AuditLogPaginationProps {
  totalFilteredCount: number;
  currentPage: number;
  rowsPerPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rows: number) => void;
}

/** Shared pagination and page-size selector bar for AuditLogTable and AuditLogCards. */
export const AuditLogPagination: React.FC<AuditLogPaginationProps> = ({
  totalFilteredCount,
  currentPage,
  rowsPerPage,
  totalPages,
  onPageChange,
  onRowsPerPageChange,
}) => {
  if (totalFilteredCount === 0) return null;

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-border-subtle px-4 py-3 sm:flex-row">
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-ink-muted tabular-nums sm:justify-start">
        <span>
          عرض {(currentPage - 1) * rowsPerPage + 1} إلى {Math.min(currentPage * rowsPerPage, totalFilteredCount)} من{' '}
          {totalFilteredCount} حركة
        </span>
        <label className="flex items-center gap-1.5">
          <span>سطور الصفحة:</span>
          <Select
            value={rowsPerPage}
            onChange={(e) => onRowsPerPageChange(Number(e.target.value))}
            className="!h-8 w-20 !py-0 text-xs"
          >
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </Select>
        </label>
      </div>
      <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={onPageChange} />
    </div>
  );
};
