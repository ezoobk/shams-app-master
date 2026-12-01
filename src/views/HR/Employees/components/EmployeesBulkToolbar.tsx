import React from 'react';
import { Clock, Trash2 } from 'lucide-react';

interface EmployeesBulkToolbarProps {
  selectedCount: number;
  canEdit: boolean;
  canDelete: boolean;
  onOpenBulkShift: () => void;
  onBulkDelete: () => void;
  onClearSelection: () => void;
}

/** Contextual toolbar shown when 1+ employees are selected for bulk shift assignment or deletion. */
export const EmployeesBulkToolbar: React.FC<EmployeesBulkToolbarProps> = ({
  selectedCount,
  canEdit,
  canDelete,
  onOpenBulkShift,
  onBulkDelete,
  onClearSelection,
}) => {
  if (selectedCount === 0) return null;

  return (
    <div className="bg-blue-50 border border-blue-200 p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-in fade-in duration-150">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-black text-blue-900 bg-blue-100 px-3 py-1 rounded-lg tabular-nums">
          تم تحديد {selectedCount} موظف
        </span>
        <span className="text-xs text-blue-700 hidden sm:inline">
          يمكنك حذف الموظفين المحددين دفعة واحدة أو إلغاء التحديد
        </span>
      </div>

      <div className="flex items-center flex-wrap gap-2">
        {canEdit && (
          <button
            type="button"
            onClick={onOpenBulkShift}
            className="min-h-[36px] px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            title="تعيين جدول عمل أو وردية مخصصة للموظفين المحددين"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>تعيين جدول عمل ({selectedCount})</span>
          </button>
        )}
        {canDelete && (
          <button
            type="button"
            onClick={onBulkDelete}
            className="min-h-[36px] px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>حذف ({selectedCount}) موظف</span>
          </button>
        )}
        <button
          type="button"
          onClick={onClearSelection}
          className="min-h-[36px] px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
        >
          إلغاء التحديد
        </button>
      </div>
    </div>
  );
};
