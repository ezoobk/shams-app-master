import React from 'react';
import { X, Printer } from 'lucide-react';
import type { HRPayrollItem, HRTransaction } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';

export interface PayrollEmployeeDetailsModalProps {
  inspectingItem: HRPayrollItem | null;
  hasPrintPermission: boolean;
  getEmployeeTransactions: (empId: string) => HRTransaction[];
  onPrintPayslip: (item: HRPayrollItem) => void;
  onClose: () => void;
}

export const PayrollEmployeeDetailsModal: React.FC<PayrollEmployeeDetailsModalProps> = ({
  inspectingItem,
  hasPrintPermission,
  getEmployeeTransactions,
  onPrintPayslip,
  onClose,
}) => {
  if (!inspectingItem) return null;

  const empTrans = getEmployeeTransactions(inspectingItem.employeeId);
  const totalDelayDed =
    inspectingItem.delayDeduction ??
    (inspectingItem.lateDeduction || 0) + (inspectingItem.earlyDeduction || 0);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <div>
            <h3 className="font-bold text-base flex items-center gap-2">
              <span>كشف استحقاق: {inspectingItem.employeeName}</span>
            </h3>
            <div className="text-xs text-slate-400 font-mono mt-0.5">
              كود: #{inspectingItem.badgeNumber || 'بدون بصمة'} • {inspectingItem.jobTitle} •{' '}
              {inspectingItem.deptName}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          {/* Attendance & Salary Basis */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-2 gap-2">
            <div>
              <span className="text-slate-500">نظام الراتب: </span>
              <span className="font-bold text-slate-800">
                {inspectingItem.salaryType === 'daily' ? 'يومية' : 'شهري'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">الأساسي / اليومية: </span>
              <span className="font-bold font-mono dir-ltr">
                {formatCurrency(inspectingItem.baseSalaryOrRate)} د.ل
              </span>
            </div>
            <div>
              <span className="text-slate-500">أيام الحضور الفعلية: </span>
              <span className="font-bold text-emerald-700 font-mono">
                {inspectingItem.actualWorkDays} / {inspectingItem.expectedDays}
              </span>
            </div>
            <div>
              <span className="text-slate-500">أيام الغياب: </span>
              <span className="font-bold text-red-600 font-mono">
                {inspectingItem.absentDays} يوم
              </span>
            </div>
          </div>

          {/* Delays & Overtime */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl">
              <div className="font-bold text-amber-900">التأخير والخروج المبكر</div>
              <div className="text-[11px] text-amber-800 mt-1">
                تأخير: {inspectingItem.lateMinutes || 0} دقيقة
                {(inspectingItem.earlyMinutes || 0) > 0 &&
                  ` | خروج: ${inspectingItem.earlyMinutes} دقيقة`}
              </div>
              <div className="font-bold text-red-700 mt-1 font-mono dir-ltr">
                خصم: -{formatCurrency(totalDelayDed)} د.ل
              </div>
            </div>

            <div className="p-3 bg-purple-50/80 border border-purple-200 rounded-xl">
              <div className="font-bold text-purple-900">ساعات العمل الإضافي</div>
              <div className="text-[11px] text-purple-800 mt-1">
                إجمالي: {inspectingItem.overtimeHours || 0} ساعة
              </div>
              <div className="font-bold text-purple-700 mt-1 font-mono dir-ltr">
                مستحق: +{formatCurrency(inspectingItem.overtimeAmount || 0)} د.ل
              </div>
            </div>
          </div>

          {/* Detailed Transactions List for this employee */}
          <div className="space-y-2">
            <div className="font-bold text-slate-800 flex items-center justify-between">
              <span>حركات السلف والمكافآت المسجلة للموظف:</span>
              <span className="text-[11px] font-normal text-slate-500">الفترة النشطة</span>
            </div>
            {empTrans.length > 0 ? (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                {empTrans.map((t) => (
                  <div key={t.id} className="p-2.5 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {t.type === 'advance' && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-800">
                            سلفة
                          </span>
                        )}
                        {t.type === 'deduction' && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            خصم جزائي
                          </span>
                        )}
                        {t.type === 'bonus' && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            مكافأة
                          </span>
                        )}
                        {t.type === 'allowance' && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                            بدل
                          </span>
                        )}
                        <span className="text-slate-700 font-medium">{t.reason || 'بدون بيان'}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{t.date}</div>
                    </div>
                    <div
                      className={`font-mono font-bold dir-ltr ${
                        t.type === 'advance' || t.type === 'deduction'
                          ? 'text-red-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {t.type === 'advance' || t.type === 'deduction' ? '-' : '+'}
                      {formatCurrency(t.amount)} د.ل
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center text-slate-400">
                لا توجد سلف أو مكافآت مسجلة في هذا الشهر
              </div>
            )}
          </div>

          {/* Net Salary Formula Box */}
          <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-1.5">
            <div className="font-bold text-blue-950 flex justify-between items-center text-sm">
              <span>صافي المستحق النهائي للصرف:</span>
              <span className="font-mono text-base font-black dir-ltr text-blue-800">
                {formatCurrency(inspectingItem.netSalary)} د.ل
              </span>
            </div>
            <div className="text-[11px] text-blue-700 leading-relaxed font-mono">
              المعادلة: الراتب المستحق ({formatCurrency(inspectingItem.earnedSalary)}) + إضافي (
              {formatCurrency(inspectingItem.overtimeAmount)}) + مكافآت وبدلات (
              {formatCurrency((inspectingItem.bonuses || 0) + (inspectingItem.allowances || 0))}) -
              خصم التأخير ({formatCurrency(totalDelayDed)}) - سلف وخصومات (
              {formatCurrency((inspectingItem.advances || 0) + (inspectingItem.deductions || 0))})
            </div>
          </div>
        </div>

        <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
          {hasPrintPermission ? (
            <button
              onClick={() => onPrintPayslip(inspectingItem)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold text-xs transition-colors flex items-center gap-1.5 shadow-xs"
              title="طباعة ورقة قسيمة الراتب المنفصلة مع كشف الحضور لهذا الموظف"
            >
              <Printer className="w-3.5 h-3.5 text-blue-400" />
              <span>طباعة قسيمة الراتب وكشف الحضور</span>
            </button>
          ) : (
            <div />
          )}
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold text-xs transition-colors"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
