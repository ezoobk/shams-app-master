import React from 'react';
import {
  FileText,
  Calendar,
  History,
  UserX,
  FileCheck,
  Download,
  Printer,
  ChevronDown,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Layers,
} from 'lucide-react';
import type { HRPayrollRecord } from '../../../../types';
import { formatMonthArabic } from '../utils/payrollCalculations';

export interface PayrollHeaderProps {
  selectedMonth: string;
  currentYearMonth: string;
  availableMonths: string[];
  existingFinalized: HRPayrollRecord | null;
  isLiveMode: boolean;
  payrollRecordsCount: number;
  settlementsCount: number;
  hasPrintPermission: boolean;
  hasPayrollPermission: boolean;
  showPrintDropdown: boolean;
  onSelectMonth: (month: string) => void;
  onOpenHistoryModal: () => void;
  onOpenCreateSettlementModal: () => void;
  onOpenSettlementsHistoryModal: () => void;
  onExportExcel: () => void;
  onTogglePrintDropdown: () => void;
  onClosePrintDropdown: () => void;
  onPrintMaster: () => void;
  onPrintPayslips: () => void;
  onOpenApproveModal: () => void;
}

export const PayrollHeader: React.FC<PayrollHeaderProps> = ({
  selectedMonth,
  currentYearMonth,
  availableMonths,
  existingFinalized,
  isLiveMode,
  payrollRecordsCount,
  settlementsCount,
  hasPrintPermission,
  hasPayrollPermission,
  showPrintDropdown,
  onSelectMonth,
  onOpenHistoryModal,
  onOpenCreateSettlementModal,
  onOpenSettlementsHistoryModal,
  onExportExcel,
  onTogglePrintDropdown,
  onClosePrintDropdown,
  onPrintMaster,
  onPrintPayslips,
  onOpenApproveModal,
}) => {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-black text-slate-800 flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-blue-600" />
            مسير الرواتب والمستحقات الشهرية
          </h2>
          {selectedMonth && existingFinalized && !isLiveMode && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              معتمد رسمياً
            </span>
          )}
          {selectedMonth && (!existingFinalized || isLiveMode) && (
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              مسودة احتساب مباشر
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500 mt-1">
          احتساب دقيق للرواتب بربط أيام الحضور، وساعات العمل الإضافي، والتأخير، والغياب، والسلفيات والبدلات
        </p>
      </div>

      <div className="flex items-center flex-wrap gap-2.5 w-full md:w-auto">
        {/* Month Selector Dropdown */}
        <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-300 shadow-xs">
          <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
          <select
            value={selectedMonth}
            onChange={(e) => onSelectMonth(e.target.value)}
            className="bg-transparent text-sm font-bold text-slate-800 outline-none cursor-pointer"
          >
            <option value="">-- اختر الشهر المطلوب لعرض أو إعداد المسير --</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym} className="font-sans font-bold">
                {ym === currentYearMonth
                  ? `★ ${formatMonthArabic(ym)} (${ym}) - الشهر الحالي`
                  : `${formatMonthArabic(ym)} (${ym})`}
              </option>
            ))}
          </select>
        </div>

        {/* Past payroll records history button */}
        <button
          onClick={onOpenHistoryModal}
          className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl transition-colors"
          title="استعراض المسيرات السابقة المعتمدة"
        >
          <History className="w-4 h-4 text-slate-500" />
          <span>السجلات ({payrollRecordsCount})</span>
        </button>

        {/* End of Service Settlement Button */}
        <button
          onClick={onOpenCreateSettlementModal}
          className="flex items-center gap-1.5 px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-sm font-bold rounded-xl transition-colors shadow-2xs"
          title="إجراء تسوية ومخالصة نهاية خدمة فردية لموظف (إبراء ذمة مالي وقانوني)"
        >
          <UserX className="w-4 h-4 text-amber-700" />
          <span>مخالصة نهاية خدمة</span>
        </button>

        {/* Past Settlements History Button */}
        <button
          onClick={onOpenSettlementsHistoryModal}
          className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl transition-colors"
          title="استعراض سجل المخالصات وتصفية المستحقات السابقة"
        >
          <FileCheck className="w-4 h-4 text-slate-500" />
          <span>المخالصات ({settlementsCount})</span>
        </button>

        {selectedMonth && (
          <>
            {/* Export Excel */}
            <button
              onClick={onExportExcel}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl transition-colors"
              title="تصدير كشف المسير لملف Excel"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Excel</span>
            </button>

            {/* Print Options Dropdown */}
            {hasPrintPermission && (
              <div className="relative">
                <button
                  onClick={onTogglePrintDropdown}
                  className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm rounded-xl transition-all shadow-xs"
                  title="خيارات الطباعة"
                >
                  <Printer className="w-4 h-4" />
                  <span>خيارات الطباعة</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {showPrintDropdown && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={onClosePrintDropdown} />
                    <div className="absolute left-0 mt-2 w-84 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 text-right animate-in fade-in zoom-in-95">
                      <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-black text-slate-800">مستندات وخيارات الطباعة</span>
                        <span className="text-[10px] text-slate-500 font-mono">شهر {selectedMonth}</span>
                      </div>

                      {/* Option 1: Master Payroll Sheet */}
                      <button
                        onClick={() => {
                          onClosePrintDropdown();
                          onPrintMaster();
                        }}
                        className="w-full px-4 py-3 text-right hover:bg-slate-50 transition-colors flex items-start gap-3 border-b border-slate-100 group"
                      >
                        <div className="p-2 bg-blue-50 text-blue-600 rounded-xl shrink-0 mt-0.5 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900">كشف مسير الرواتب العام (الإجمالي)</div>
                          <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                            جدول إجمالي شامل لجميع العاملين للاعتماد وتوقيع الاستلام
                          </div>
                        </div>
                      </button>

                      {/* Option 2: Individual Employee Payslips */}
                      <button
                        onClick={() => {
                          onClosePrintDropdown();
                          onPrintPayslips();
                        }}
                        className="w-full px-4 py-3 text-right hover:bg-emerald-50/50 transition-colors flex items-start gap-3 group"
                      >
                        <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl shrink-0 mt-0.5 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                          <Layers className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <span>قسائم الرواتب الفردية</span>
                            <span className="text-[10px] font-bold px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded">
                              ورقة منفصلة لكل موظف
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                            طباعة ورقة منفصلة لكل موظف تشمل الراتب والاستقطاعات والبدلات وكشف الحضور
                          </div>
                        </div>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Finalize / Update Button */}
            {hasPayrollPermission && (
              <button
                onClick={onOpenApproveModal}
                className={`flex items-center gap-2 px-4 py-2 font-bold text-sm rounded-xl transition-all shadow-xs text-white ${
                  existingFinalized && !isLiveMode
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{existingFinalized && !isLiveMode ? 'تعديل الاعتماد' : 'اعتماد المسير'}</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
