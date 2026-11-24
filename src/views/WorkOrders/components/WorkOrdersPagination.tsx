import React from 'react';
import { Download } from 'lucide-react';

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
    <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-col md:flex-row gap-4 items-center justify-between">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={onOpenExportModal}
          className="flex items-center gap-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 px-4 py-2 rounded-lg font-bold transition-colors"
        >
          <Download className="w-4 h-4" /> تصدير Excel
        </button>
        <span className="text-sm text-slate-500 font-medium">
          عرض {(currentPage - 1) * rowsPerPage + 1} إلى {Math.min(currentPage * rowsPerPage, totalCount)} من {totalCount} منتج
        </span>
      </div>
      {totalPages > 1 && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
          >
            السابق
          </button>
          <div className="flex gap-1 items-center px-4 font-mono text-sm text-slate-600 font-bold bg-white border border-slate-200 rounded">
            {currentPage} / {totalPages}
          </div>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
          >
            التالي
          </button>
        </div>
      )}
    </div>
  );
};
