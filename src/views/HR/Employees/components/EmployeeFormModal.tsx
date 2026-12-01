import React from 'react';
import { Clock, Layers, Users, X } from 'lucide-react';
import type { HREmployee, HRShift } from '../../../../types';
import { findDualShiftIds } from '../utils/employeesHelpers';
import { EmployeeZkModeSection } from './EmployeeZkModeSection';
import { EmployeeSalarySection } from './EmployeeSalarySection';

interface EmployeeFormModalProps {
  editingEmp: HREmployee | null;
  isNewEmp: boolean;
  employeesCount: number;
  shifts: HRShift[];
  onChange: (next: HREmployee) => void;
  onClose: () => void;
  onSave: () => void;
}

/** Add/Edit Employee modal handling identity, ZKTeco link, shifts, salary model, and overtime rate. */
export const EmployeeFormModal: React.FC<EmployeeFormModalProps> = ({
  editingEmp,
  isNewEmp,
  employeesCount,
  shifts,
  onChange,
  onClose,
  onSave,
}) => {
  if (!editingEmp) return null;

  const selectedShiftIds = editingEmp.shiftIds || (editingEmp.shiftId ? [editingEmp.shiftId] : []);
  const totalShiftHours = shifts
    .filter(s => selectedShiftIds.includes(s.id))
    .reduce((sum, s) => sum + (Number(s.workHours) || 0), 0);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 max-h-[90dvh] flex flex-col">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <h3 className="font-bold text-base flex items-center gap-2 min-w-0">
            <Users className="w-5 h-5 text-blue-400 shrink-0" />
            <span className="truncate">{isNewEmp ? 'إضافة موظف جديد' : `تعديل بيانات: ${editingEmp.name}`}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          <EmployeeZkModeSection
            editingEmp={editingEmp}
            employeesCount={employeesCount}
            onChange={onChange}
          />

          {/* Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">اسم الموظف الكامل *</label>
              <input
                type="text"
                value={editingEmp.name}
                onChange={e => onChange({ ...editingEmp, name: e.target.value })}
                placeholder="مثال: أحمد عبد الله، سالم المحمودي..."
                className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {editingEmp.isZkLinked !== false ? 'رقم البصمة في الجهاز (Badge) *' : 'الرقم الوظيفي / الكود (اختياري)'}
              </label>
              <input
                type="text"
                value={editingEmp.badgeNumber || ''}
                placeholder={editingEmp.isZkLinked !== false ? 'مثال: 12' : 'مثال: M-101 أو اتركه فارغاً'}
                onChange={e => onChange({ ...editingEmp, badgeNumber: e.target.value })}
                className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono tabular-nums font-bold outline-none focus:bg-white text-center"
              />
            </div>
          </div>

          {/* Job & Department */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">القسم</label>
              <input
                type="text"
                value={editingEmp.deptName || ''}
                onChange={e => onChange({ ...editingEmp, deptName: e.target.value })}
                placeholder="مثال: الإدارة، الورشة، المالية..."
                className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">المسمى الوظيفي</label>
              <input
                type="text"
                value={editingEmp.jobTitle || ''}
                onChange={e => onChange({ ...editingEmp, jobTitle: e.target.value })}
                placeholder="مثال: مهندس، فني لحام، محاسب..."
                className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none"
              />
            </div>
          </div>

          {/* Work Schedules (Multiple Shifts) */}
          <div className="p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  <span>جداول العمل والورديات المقررة للموظف</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  يمكنك تحديد أكثر من جدول عمل لنفس الموظف (مثلاً فترة صباحية ومسائية)
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const targetIds = findDualShiftIds(shifts);
                  if (targetIds.length > 0) {
                    onChange({ ...editingEmp, shiftIds: targetIds, shiftId: targetIds[0] });
                  }
                }}
                className="min-h-[34px] px-3 py-1 text-xs font-bold bg-blue-100 hover:bg-blue-200 text-blue-800 rounded-lg transition-colors flex items-center gap-1.5 self-start sm:self-auto shadow-2xs cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>تطبيق دوام فترتين (09:00 - 13:00 ثم 14:00 - 18:00)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-52 overflow-y-auto ps-1">
              {shifts.map(s => {
                const isSelected = selectedShiftIds.includes(s.id);
                return (
                  <div
                    key={s.id}
                    onClick={() => {
                      const nextIds = isSelected
                        ? selectedShiftIds.filter(id => id !== s.id)
                        : [...selectedShiftIds, s.id];
                      onChange({ ...editingEmp, shiftIds: nextIds, shiftId: nextIds[0] || '' });
                    }}
                    className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all flex items-start gap-2.5 ${
                      isSelected
                        ? 'bg-blue-50/90 border-blue-400 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {}}
                      className="w-4 h-4 rounded text-blue-600 pointer-events-none mt-0.5"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color || '#2563eb' }} />
                        <span className="font-bold text-slate-800 truncate">{s.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {s.startTime} - {s.endTime} ({s.workHours} س)
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-600">
                الورديات المحددة:{' '}
                <span className="font-bold text-blue-700 font-mono tabular-nums">{selectedShiftIds.length}</span>
              </span>
              <span className="text-slate-600">
                إجمالي ساعات الدوام المقررة:{' '}
                <span className="font-black text-slate-900 font-mono tabular-nums">{totalShiftHours} ساعات / يوم</span>
              </span>
            </div>
          </div>

          {/* Salary System Configuration */}
          <EmployeeSalarySection editingEmp={editingEmp} onChange={onChange} />

          {/* Extra contact info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
              <input
                type="text"
                value={editingEmp.phone || ''}
                onChange={e => onChange({ ...editingEmp, phone: e.target.value })}
                className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono tabular-nums outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الرقم الوطني / الهوية</label>
              <input
                type="text"
                value={editingEmp.ssn || ''}
                onChange={e => onChange({ ...editingEmp, ssn: e.target.value })}
                className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono tabular-nums outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editingEmp.isActive !== false}
                onChange={e => onChange({ ...editingEmp, isActive: e.target.checked })}
                className="w-4 h-4 rounded text-blue-600"
              />
              <span className="text-sm font-bold text-slate-800">حساب الموظف نشط ويعمل حالياً</span>
            </label>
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
            onClick={onSave}
            className="min-h-[38px] px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-xs cursor-pointer"
          >
            حفظ التغييرات
          </button>
        </div>
      </div>
    </div>
  );
};
