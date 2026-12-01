import React from 'react';
import { Clock, X } from 'lucide-react';
import type { HRShift } from '../../../../types';
import { findDualShiftIds } from '../utils/employeesHelpers';

interface BulkShiftModalProps {
  isOpen: boolean;
  selectedCount: number;
  shifts: HRShift[];
  bulkSelectedShiftIds: string[];
  onChangeShiftIds: (next: string[]) => void;
  onClose: () => void;
  onApply: () => void;
}

/** Modal to bulk-assign one or more shifts across selected employees. */
export const BulkShiftModal: React.FC<BulkShiftModalProps> = ({
  isOpen,
  selectedCount,
  shifts,
  bulkSelectedShiftIds,
  onChangeShiftIds,
  onClose,
  onApply,
}) => {
  if (!isOpen) return null;

  const totalHours = shifts
    .filter(s => bulkSelectedShiftIds.includes(s.id))
    .reduce((sum, s) => sum + (Number(s.workHours) || 0), 0);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <div>
            <h3 className="font-bold text-base flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-400 shrink-0" />
              <span className="tabular-nums">تعيين جدول عمل لـ ({selectedCount}) موظف محدد</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              حدد الوردية أو الورديات التي سيتم تطبيقها على الموظفين المحددين
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 bg-blue-50 border border-blue-200 p-3 rounded-xl text-xs">
            <span className="font-medium text-blue-900">
              هل يعمل الموظفون فترتين (09:00 - 13:00 ثم 14:00 - 18:00)؟
            </span>
            <button
              type="button"
              onClick={() => onChangeShiftIds(findDualShiftIds(shifts))}
              className="min-h-[34px] px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-2xs self-start sm:self-auto cursor-pointer"
            >
              اختيار فترتين تلقائياً
            </button>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto ps-1">
            {shifts.map(s => {
              const isChecked = bulkSelectedShiftIds.includes(s.id);
              return (
                <label
                  key={s.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                    isChecked
                      ? 'bg-blue-50/80 border-blue-300 shadow-xs'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() =>
                      onChangeShiftIds(
                        isChecked
                          ? bulkSelectedShiftIds.filter(id => id !== s.id)
                          : [...bulkSelectedShiftIds, s.id],
                      )
                    }
                    className="w-4 h-4 rounded text-blue-600"
                  />
                  <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color || '#2563eb' }} />
                      <span className="font-bold text-slate-800 text-sm truncate">{s.name}</span>
                    </div>
                    <span className="font-mono tabular-nums text-xs text-slate-500 font-bold shrink-0">
                      {s.startTime} - {s.endTime} ({s.workHours} س)
                    </span>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="text-xs text-slate-600 flex justify-between pt-2 border-t border-slate-100">
            <span>
              الورديات المحددة:{' '}
              <b className="text-blue-700 font-mono tabular-nums">{bulkSelectedShiftIds.length}</b>
            </span>
            <span>
              إجمالي الساعات:{' '}
              <b className="text-slate-900 font-mono tabular-nums">{totalHours} س / يوم</b>
            </span>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 font-bold text-sm rounded-xl border border-slate-200 cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onApply}
            className="min-h-[38px] px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-xs cursor-pointer"
          >
            تطبيق وتعيين
          </button>
        </div>
      </div>
    </div>
  );
};
