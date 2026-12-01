import React from 'react';
import { Edit2, Fingerprint, Trash2, UserCheck } from 'lucide-react';
import type { HREmployee, HRShift } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';

interface EmployeesTableProps {
  employees: HREmployee[];
  selectedIds: string[];
  getEmployeeShifts: (emp: HREmployee) => HRShift[];
  canEdit: boolean;
  canDelete: boolean;
  onToggleSelectAll: () => void;
  onToggleSelectOne: (id: string) => void;
  onEdit: (emp: HREmployee) => void;
  onDelete: (emp: HREmployee) => void;
}

/** Desktop 11-column Employees directory table with multi-select checkboxes and full fields. */
export const EmployeesTable: React.FC<EmployeesTableProps> = ({
  employees,
  selectedIds,
  getEmployeeShifts,
  canEdit,
  canDelete,
  onToggleSelectAll,
  onToggleSelectOne,
  onEdit,
  onDelete,
}) => (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
    <div className="overflow-x-auto w-full">
      <table className="w-full text-start text-sm">
        <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200 text-xs font-bold uppercase tracking-wider">
          <tr>
            <th className="p-3 w-10 text-center">
              <input
                type="checkbox"
                checked={employees.length > 0 && selectedIds.length === employees.length}
                onChange={onToggleSelectAll}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                title="تحديد الكل"
              />
            </th>
            <th className="p-3.5 w-14 text-center">كود</th>
            <th className="p-3.5">اسم الموظف</th>
            <th className="p-3.5">القسم</th>
            <th className="p-3.5">الوظيفة</th>
            <th className="p-3.5">الوردية</th>
            <th className="p-3.5 text-center">نظام الراتب</th>
            <th className="p-3.5 text-center">الراتب / اليومية</th>
            <th className="p-3.5 text-center">احتساب الإضافي</th>
            <th className="p-3.5 text-center">الحالة</th>
            <th className="p-3.5 w-24 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {employees.map((emp) => {
            const empShifts = getEmployeeShifts(emp);
            const isSelected = selectedIds.includes(emp.id);
            return (
              <tr
                key={emp.id}
                className={`transition-colors ${
                  isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'
                }`}
              >
                <td className="p-3 text-center">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggleSelectOne(emp.id)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                  />
                </td>
                <td className="p-3 text-center">
                  {emp.isZkLinked !== false ? (
                    <span
                      className="font-mono tabular-nums font-bold text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded inline-flex items-center gap-1"
                      title="مربوط بجهاز البصمة"
                    >
                      <Fingerprint className="w-3 h-3 text-blue-600" />
                      <span>#{emp.badgeNumber || emp.id}</span>
                    </span>
                  ) : (
                    <span
                      className="font-bold text-[11px] bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded inline-flex items-center gap-1 tabular-nums"
                      title="غير مربوط بجهاز البصمة (دوام يدوي / معتمد)"
                    >
                      <UserCheck className="w-3 h-3 text-purple-600" />
                      <span>{emp.badgeNumber ? `#${emp.badgeNumber}` : 'يدوي'}</span>
                    </span>
                  )}
                </td>
                <td className="p-3 font-bold text-slate-900">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span>{emp.name}</span>
                    {emp.isZkLinked === false && (
                      <span className="text-[10px] bg-purple-100 text-purple-800 px-1.5 py-0.2 rounded font-bold">
                        بدون بصمة
                      </span>
                    )}
                    {emp.isZkLinked !== false && emp.attendanceMode === 'overtime_only' && (
                      <span
                        className="text-[10px] bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.2 rounded font-bold"
                        title="دوام رسمي معتمد تلقائياً - البصمة لاحتساب العمل الإضافي فقط"
                      >
                        بصمة للإضافي فقط
                      </span>
                    )}
                  </div>
                  {emp.phone && (
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums font-normal">{emp.phone}</div>
                  )}
                </td>
                <td className="p-3 text-xs text-slate-700">{emp.deptName || 'عام'}</td>
                <td className="p-3 text-xs text-slate-700">{emp.jobTitle || 'موظف'}</td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1 max-w-[220px]">
                    {empShifts.map((s, sIdx) => (
                      <span
                        key={sIdx}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700"
                        title={`${s.name} (${s.startTime} - ${s.endTime})`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: s.color || '#2563eb' }} />
                        <span>{s.name}</span>
                        <span className="font-mono tabular-nums text-[10px] text-slate-500">({s.startTime}-{s.endTime})</span>
                      </span>
                    ))}
                  </div>
                </td>
                <td className="p-3 text-center">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      emp.salaryType === 'daily'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {emp.salaryType === 'daily' ? 'يومية' : 'شهري'}
                  </span>
                </td>
                <td className="p-3 text-center font-bold font-mono tabular-nums text-slate-800 dir-ltr">
                  {emp.salaryType === 'daily'
                    ? `${formatCurrency(emp.dailyRate || 0)} د.ل / يوم`
                    : `${formatCurrency(emp.basicSalary || 0)} د.ل`}
                </td>
                <td className="p-3 text-center text-xs">
                  {emp.overtimeMode === 'fixed' ? (
                    <span className="font-bold text-purple-700 font-mono tabular-nums">
                      {formatCurrency(emp.overtimeFixedAmount)} د.ل/ساعة
                    </span>
                  ) : emp.overtimeMode === 'percent' ? (
                    <span className="font-bold text-purple-700 font-mono tabular-nums">{emp.overtimePercent}%</span>
                  ) : (
                    <span className="text-slate-500">القاعدة العامة</span>
                  )}
                </td>
                <td className="p-3 text-center">
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      emp.isActive !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {emp.isActive !== false ? 'نشط' : 'متوقف'}
                  </span>
                </td>
                <td className="p-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onEdit(emp)}
                        className="p-1.5 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded-lg transition-colors cursor-pointer"
                        title="تعديل بيانات الموظف والراتب"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(emp)}
                        className="p-1.5 hover:bg-red-50 text-slate-500 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                        title="حذف الموظف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}

          {employees.length === 0 && (
            <tr>
              <td colSpan={11} className="p-8 text-center text-slate-400">
                لا يوجد موظفون مطابقون لشروط البحث.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </div>
);
