import React from 'react';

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
    <div className="p-4 border-t border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-4">
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs text-slate-500 font-medium tabular-nums">
        <span>
          عرض {(currentPage - 1) * rowsPerPage + 1} إلى{' '}
          {Math.min(currentPage * rowsPerPage, totalFilteredCount)} من {totalFilteredCount} حركة
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-slate-400">| سطور الصفحة:</span>
          <select
            value={rowsPerPage}
            onChange={(e) => onRowsPerPageChange(Number(e.target.value))}
            className="bg-white border border-slate-300 rounded px-2 py-1 text-xs outline-none cursor-pointer tabular-nums"
          >
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1.5 min-h-[38px] rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            السابق
          </button>
          <div className="px-3 py-1.5 font-mono text-xs font-bold bg-white border border-slate-200 rounded-lg text-slate-700 tabular-nums">
            {currentPage} / {totalPages}
          </div>
          <button
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1.5 min-h-[38px] rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            التالي
          </button>
        </div>
      )}
    </div>
  );
};
