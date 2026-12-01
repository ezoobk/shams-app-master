import React from 'react';
import { Plus, X } from 'lucide-react';
import type { HREmployee } from '../../../../types';

interface ManualPunchModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: HREmployee[];
  manualEmpId: string;
  onEmpChange: (val: string) => void;
  selectedDate: string;
  onDateChange: (val: string) => void;
  manualTime: string;
  onTimeChange: (val: string) => void;
  manualType: string;
  onTypeChange: (val: string) => void;
  manualNotes: string;
  onNotesChange: (val: string) => void;
  onSave: () => void;
}

/** Modal for adding an isolated manual attendance check-in/check-out punch. */
export const ManualPunchModal: React.FC<ManualPunchModalProps> = ({
  isOpen,
  onClose,
  employees,
  manualEmpId,
  onEmpChange,
  selectedDate,
  onDateChange,
  manualTime,
  onTimeChange,
  manualType,
  onTypeChange,
  manualNotes,
  onNotesChange,
  onSave,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Plus className="w-5 h-5 text-emerald-400" />
            <span>إضافة بصمة يدوية</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">الموظف</label>
            <select
              value={manualEmpId}
              onChange={e => onEmpChange(e.target.value)}
              className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none"
            >
              <option value="">-- اختر الموظف --</option>
              {employees.map(e => (
                <option key={e.id} value={e.id}>
                  {e.name} {e.isZkLinked === false ? '(بدون بصمة - يدوي)' : `(بصمة: #${e.badgeNumber || e.id})`}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ</label>
              <input
                type="date"
                value={selectedDate}
                onChange={e => onDateChange(e.target.value)}
                className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono tabular-nums outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الوقت (ساعة:دقيقة)</label>
              <input
                type="time"
                value={manualTime}
                onChange={e => onTimeChange(e.target.value)}
                className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono tabular-nums outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">نوع الحركة</label>
            <div className="flex gap-3">
              <label className="flex-1 min-h-[38px] flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                <input
                  type="radio"
                  name="punchType"
                  checked={manualType === 'I'}
                  onChange={() => onTypeChange('I')}
                />
                <span className="text-xs font-bold text-slate-800">حضور (دخول)</span>
              </label>
              <label className="flex-1 min-h-[38px] flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                <input
                  type="radio"
                  name="punchType"
                  checked={manualType === 'O'}
                  onChange={() => onTypeChange('O')}
                />
                <span className="text-xs font-bold text-slate-800">انصراف (خروج)</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">سبب التعديل / ملاحظات</label>
            <input
              type="text"
              placeholder="مثال: نسيان بصمة، إذن عمل ميداني..."
              value={manualNotes}
              onChange={e => onNotesChange(e.target.value)}
              className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none"
            />
          </div>

          <div className="pt-3 flex gap-2 justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={onSave}
              className="min-h-[38px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl shadow-xs cursor-pointer"
            >
              حفظ البصمة
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
