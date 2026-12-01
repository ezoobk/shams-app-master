import React from 'react';
import { Edit2, Trash2, UserCheck } from 'lucide-react';
import type { HREmployee, HRShift } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';

interface EmployeesCardsGridProps {
  employees: HREmployee[];
  selectedIds: string[];
  getEmployeeShifts: (emp: HREmployee) => HRShift[];
  canEdit: boolean;
  canDelete: boolean;
  onToggleSelectOne: (id: string) => void;
  onEdit: (emp: HREmployee) => void;
  onDelete: (emp: HREmployee) => void;
}

/** Mobile-first responsive cards grid preserving 100% of Employee Table fields and actions. */
export const EmployeesCardsGrid: React.FC<EmployeesCardsGridProps> = ({
  employees,
  selectedIds,
  getEmployeeShifts,
  canEdit,
  canDelete,
  onToggleSelectOne,
  onEdit,
  onDelete,
}) => {
  if (employees.length === 0) {
    return (
      <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-400 text-sm shadow-xs">
        لا يوجد موظفون مطابقون لشروط البحث.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
      {employees.map((emp) => {
        const empShifts = getEmployeeShifts(emp);
        const isSelected = selectedIds.includes(emp.id);

        return (
          <div
            key={emp.id}
            className={`p-4 sm:p-5 rounded-2xl border shadow-xs hover:shadow-md transition-all flex flex-col justify-between ${
              isSelected ? 'bg-blue-50/40 border-blue-300' : 'bg-white border-slate-200'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggleSelectOne(emp.id)}
                    aria-label={`تحديد ${emp.name}`}
                    className="mt-2.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 shrink-0 cursor-pointer"
                  />
                  <div
                    className={`w-10 h-10 rounded-xl font-black text-xs flex items-center justify-center font-mono tabular-nums border shrink-0 ${
                      emp.isZkLinked !== false
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-purple-50 text-purple-700 border-purple-200'
                    }`}
                  >
                    {emp.isZkLinked !== false ? (
                      emp.badgeNumber || emp.id
                    ) : (
                      <UserCheck className="w-5 h-5 text-purple-600" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h4 className="font-bold text-slate-900 text-sm sm:text-base break-words">{emp.name}</h4>
                      {emp.isZkLinked === false && (
                        <span className="text-[10px] bg-purple-100 text-purple-800 px-1.5 py-0.2 rounded font-bold">
                          بدون بصمة
                        </span>
                      )}
                      {emp.isZkLinked !== false && emp.attendanceMode === 'overtime_only' && (
                        <span className="text-[10px] bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.2 rounded font-bold">
                          بصمة للإضافي فقط
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {emp.jobTitle || 'موظف'} • {emp.deptName || 'عام'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      emp.salaryType === 'daily' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {emp.salaryType === 'daily' ? 'يومية' : 'شهري'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      emp.isActive !== false ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {emp.isActive !== false ? 'نشط' : 'متوقف'}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-slate-500 shrink-0">الورديات المقررة:</span>
                  <div className="flex flex-col items-end gap-1 min-w-0">
                    {empShifts.map((s, sIdx) => (
                      <span
                        key={sIdx}
                        className="font-bold text-slate-700 flex items-center gap-1.5 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 max-w-full"
                      >
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: s.color || '#2563eb' }} />
                        <span className="truncate">{s.name}</span>
                        <span className="font-mono tabular-nums text-[10px] text-slate-500 shrink-0">
                          ({s.startTime}-{s.endTime})
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">الراتب الأساسي / اليومية:</span>
                  <span className="font-black text-slate-900 font-mono tabular-nums dir-ltr">
                    {emp.salaryType === 'daily'
                      ? `${formatCurrency(emp.dailyRate || 0)} د.ل / يوم`
                      : `${formatCurrency(emp.basicSalary || 0)} د.ل`}
                  </span>
                </div>

                <div className="flex justify-between items-center gap-2">
                  <span className="text-slate-500">سعر ساعة الإضافي:</span>
                  <span className="font-bold text-purple-700 font-mono tabular-nums">
                    {emp.overtimeMode === 'fixed'
                      ? `${formatCurrency(emp.overtimeFixedAmount)} د.ل/ساعة`
                      : emp.overtimeMode === 'percent'
                        ? `${emp.overtimePercent}%`
                        : 'القاعدة العامة'}
                  </span>
                </div>

                {emp.phone && (
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-slate-500">الهاتف:</span>
                    <span className="font-mono tabular-nums text-slate-700">{emp.phone}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(emp)}
                  className="min-h-[38px] px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>تعديل</span>
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(emp)}
                  className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                  title="حذف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
