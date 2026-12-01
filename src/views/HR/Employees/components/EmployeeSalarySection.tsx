import React from 'react';
import { DollarSign } from 'lucide-react';
import type { HREmployee, HROvertimeMode } from '../../../../types';

interface EmployeeSalarySectionProps {
  editingEmp: HREmployee;
  onChange: (next: HREmployee) => void;
}

/** Salary type (monthly/daily), base pay rate, and overtime rule configuration inside EmployeeFormModal. */
export const EmployeeSalarySection: React.FC<EmployeeSalarySectionProps> = ({
  editingEmp,
  onChange,
}) => (
  <div className="p-3.5 sm:p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
    <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
      <DollarSign className="w-4 h-4 text-emerald-600" />
      <span>إعدادات نظام الأجر والراتب</span>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="flex items-center gap-2.5 p-3 bg-white border border-slate-200 rounded-xl cursor-pointer hover:border-blue-400 transition-colors">
        <input
          type="radio"
          name="modalSalaryType"
          checked={editingEmp.salaryType === 'monthly'}
          onChange={() =>
            onChange({
              ...editingEmp,
              salaryType: 'monthly',
              attendanceMode: editingEmp.isZkLinked === false ? 'auto_present' : editingEmp.attendanceMode,
            })
          }
        />
        <div>
          <div className="text-sm font-bold text-slate-900">راتب شهري ثابت (الافتراضي)</div>
          <div className="text-[11px] text-slate-500">يُصرف مرتب شهري ثابت مع خصم أيام الغياب ودقائق التأخير</div>
        </div>
      </label>

      <label className="flex items-center gap-2.5 p-3 bg-white border border-slate-200 rounded-xl cursor-pointer hover:border-amber-400 transition-colors">
        <input
          type="radio"
          name="modalSalaryType"
          checked={editingEmp.salaryType === 'daily'}
          onChange={() =>
            onChange({
              ...editingEmp,
              salaryType: 'daily',
              attendanceMode: editingEmp.isZkLinked === false ? 'manual' : editingEmp.attendanceMode,
            })
          }
        />
        <div>
          <div className="text-sm font-bold text-slate-900">نظام اليومية</div>
          <div className="text-[11px] text-slate-500">يُحسب الراتب بضرب اليومية في عدد أيام الحضور الفعلية</div>
        </div>
      </label>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {editingEmp.salaryType === 'monthly' ? (
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">قيمة الراتب الشهري الأساسي (د.ل) *</label>
          <input
            type="number"
            value={editingEmp.basicSalary || ''}
            onChange={e => onChange({ ...editingEmp, basicSalary: Number(e.target.value) })}
            placeholder="0.00"
            className="w-full min-h-[38px] p-2.5 bg-white border border-slate-200 rounded-xl text-base font-black font-mono tabular-nums text-emerald-700 outline-none"
          />
        </div>
      ) : (
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">أجر اليومية الواحدة (د.ل) *</label>
          <input
            type="number"
            value={editingEmp.dailyRate || ''}
            onChange={e => onChange({ ...editingEmp, dailyRate: Number(e.target.value) })}
            placeholder="0.00"
            className="w-full min-h-[38px] p-2.5 bg-white border border-slate-200 rounded-xl text-base font-black font-mono tabular-nums text-amber-700 outline-none"
          />
        </div>
      )}

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">طريقة احتساب أجر الساعات الإضافية</label>
        <select
          value={editingEmp.overtimeMode || 'general'}
          onChange={e => onChange({ ...editingEmp, overtimeMode: e.target.value as HROvertimeMode })}
          className="w-full min-h-[38px] p-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium outline-none"
        >
          <option value="general">حسب القاعدة العامة للمنشأة</option>
          <option value="percent">نسبة مئوية مخصصة من أجر ساعة الموظف</option>
          <option value="fixed">مبلغ مالي ثابت لكل ساعة إضافي</option>
        </select>

        {editingEmp.overtimeMode === 'percent' && (
          <div className="mt-2 flex items-center gap-2">
            <input
              type="number"
              value={editingEmp.overtimePercent || 125}
              onChange={e => onChange({ ...editingEmp, overtimePercent: Number(e.target.value) })}
              className="w-24 min-h-[36px] p-2 bg-white border border-slate-200 rounded-lg text-sm font-bold text-center font-mono tabular-nums"
            />
            <span className="text-xs text-slate-600">% من قيمة الساعة (مثال 125% أو 150%)</span>
          </div>
        )}

        {editingEmp.overtimeMode === 'fixed' && (
          <div className="mt-2 flex items-center gap-2">
            <input
              type="number"
              value={editingEmp.overtimeFixedAmount || 15}
              onChange={e => onChange({ ...editingEmp, overtimeFixedAmount: Number(e.target.value) })}
              className="w-24 min-h-[36px] p-2 bg-white border border-slate-200 rounded-lg text-sm font-bold text-center font-mono tabular-nums"
            />
            <span className="text-xs text-slate-600">دينار ليبي لكل ساعة إضافية</span>
          </div>
        )}
      </div>
    </div>
  </div>
);
