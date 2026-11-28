import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatCurrency, numberToArabicWords } from '../../../utils/formatters';
import type { AppSettings, HRDayAttendanceAnalysis } from '../../../types/index';

export interface HRPayslipEmployee {
  id?: string;
  name?: string;
  badgeNumber?: string;
  deptName?: string;
  jobTitle?: string;
  salaryType?: string;
  basicSalary?: number;
  dailyRate?: number;
}

export interface HRPayslipItem {
  employeeName?: string;
  badgeNumber?: string;
  deptName?: string;
  jobTitle?: string;
  earnedSalary?: number;
  baseSalaryOrRate?: number;
  overtimeHours?: number;
  overtimeAmount?: number;
  bonuses?: number;
  allowances?: number;
  actualWorkDays?: number;
  absentDays?: number;
  delayMinutes?: number;
  lateMinutes?: number;
  delayDeduction?: number;
  lateDeduction?: number;
  earlyDeduction?: number;
  advances?: number;
  deductions?: number;
  netSalary?: number;
}

export interface HRPayslipStats {
  actualWorkDays?: number;
  absentDays?: number;
  totalLateMinutes?: number;
  totalOvertimeHours?: number;
}

export interface HRPayslipData {
  employee?: HRPayslipEmployee;
  item?: HRPayslipItem;
  stats?: HRPayslipStats;
  dailyDetails?: HRDayAttendanceAnalysis[];
}

export interface HRPayslipsPrintData {
  month: string;
  startDate?: string;
  endDate?: string;
  generatedAt: string;
  printedBy: string;
  slips: HRPayslipData[];
}

export interface HRPayslipsPrintTemplateProps {
  data: HRPayslipsPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
}

export const HRPayslipsPrintTemplate: React.FC<HRPayslipsPrintTemplateProps> = ({
  data,
  appSettings,
  excludedPages,
}) => {
  return (
    <>
      {data.slips.map((slip, slipIdx) => {
        const emp = slip.employee || {};
        const item = slip.item || {};
        const stats = slip.stats || {};
        const dailyDetails = slip.dailyDetails || [];
        const totalGross = (item.earnedSalary || item.baseSalaryOrRate || 0) + (item.overtimeAmount || 0) + (item.bonuses || 0) + (item.allowances || 0);
        const totalDeductions = (item.lateDeduction || 0) + (item.earlyDeduction || 0) + (item.advances || 0) + (item.deductions || 0);
        const slipId = `hr-payslip-${emp.id || slipIdx}`;

        return (
          <PrintPageWrapper
            key={slipId}
            id={slipId}
            title={`قسيمة راتب: ${emp.name || item.employeeName}`}
            isExcluded={excludedPages.includes(slipId)}
            className={slipIdx > 0 ? 'print:break-before-page' : ''}
          >
            <CompanyPrintHeader className="pb-3 mb-3" appSettings={appSettings} mode="hr" />

            {/* Header Title & Month Info */}
            <div className="flex justify-between items-end border-b-2 border-slate-800 pb-2 mb-4">
              <div>
                <h1 className="text-xl font-black text-slate-900">قسيمة استحقاق مرتب ومفردات الراتب</h1>
                <div className="text-xs font-bold text-slate-600 mt-0.5">
                  عن شهر: <span className="font-mono text-slate-900 text-sm">{data.month}</span>
                  {data.startDate && data.endDate && (
                    <span className="mr-2 text-slate-500 font-mono">({data.startDate} إلى {data.endDate})</span>
                  )}
                </div>
              </div>
              <div className="text-[11px] text-slate-500 font-mono text-left" dir="ltr">
                <div>Generated: {new Date(data.generatedAt).toLocaleDateString('ar-LY')}</div>
                <div>User: {data.printedBy}</div>
              </div>
            </div>

            {/* Employee Details Box */}
            <div className="bg-slate-50 border border-slate-300 rounded-lg p-3 mb-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block font-medium">اسم الموظف:</span>
                <strong className="text-slate-900 text-sm">{emp.name || item.employeeName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block font-medium">الرقم الوظيفي / الكود:</span>
                <strong className="text-slate-900 font-mono text-sm">{emp.badgeNumber || item.badgeNumber || '-'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block font-medium">القسم والوظيفة:</span>
                <strong className="text-slate-800">{emp.deptName || item.deptName || '-'} • {emp.jobTitle || item.jobTitle || '-'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block font-medium">نظام الراتب والأساسي:</span>
                <strong className="text-slate-800">
                  {emp.salaryType === 'daily' ? 'يومية: ' : 'شهري: '}
                  <span className="font-mono text-blue-900 font-black">{formatCurrency(item.baseSalaryOrRate || emp.basicSalary || emp.dailyRate || 0)} د.ل</span>
                </strong>
              </div>
            </div>

            {/* Financial Breakdown: Earnings vs Deductions */}
            <div className="grid grid-cols-2 gap-4 mb-4">
              {/* الاستحقاقات (Earnings) */}
              <div className="border border-emerald-300 rounded-lg overflow-hidden">
                <div className="bg-emerald-50 text-emerald-900 font-black text-xs px-3 py-1.5 border-b border-emerald-200 flex justify-between items-center">
                  <span>الاستحقاقات والإضافات (+)</span>
                  <span className="font-mono text-[11px]">أيام العمل الفعلية: {item.actualWorkDays || 0}</span>
                </div>
                <table className="w-full text-xs text-right">
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="p-2 text-slate-700">الراتب الأساسي / المستحق للأيام الفعلية</td>
                      <td className="p-2 font-mono font-bold text-slate-900 text-left dir-ltr">{formatCurrency(item.earnedSalary || item.baseSalaryOrRate || 0)} د.ل</td>
                    </tr>
                    <tr>
                      <td className="p-2 text-slate-700">العمل الإضافي ({item.overtimeHours || 0} ساعة)</td>
                      <td className="p-2 font-mono font-bold text-emerald-700 text-left dir-ltr">+{formatCurrency(item.overtimeAmount || 0)} د.ل</td>
                    </tr>
                    <tr>
                      <td className="p-2 text-slate-700">المكافآت والتشجيع</td>
                      <td className="p-2 font-mono font-bold text-emerald-700 text-left dir-ltr">+{formatCurrency(item.bonuses || 0)} د.ل</td>
                    </tr>
                    <tr>
                      <td className="p-2 text-slate-700">البدلات والحوافز</td>
                      <td className="p-2 font-mono font-bold text-emerald-700 text-left dir-ltr">+{formatCurrency(item.allowances || 0)} د.ل</td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-emerald-100/60 font-bold border-t border-emerald-200">
                    <tr>
                      <td className="p-2 text-emerald-900">إجمالي الاستحقاقات:</td>
                      <td className="p-2 font-mono font-black text-emerald-900 text-left dir-ltr">{formatCurrency(totalGross)} د.ل</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* الاستقطاعات (Deductions) */}
              <div className="border border-red-300 rounded-lg overflow-hidden">
                <div className="bg-red-50 text-red-900 font-black text-xs px-3 py-1.5 border-b border-red-200 flex justify-between items-center">
                  <span>الخصومات والاستقطاعات (-)</span>
                  <span className="font-mono text-[11px]">أيام الغياب: {item.absentDays || 0}</span>
                </div>
                <table className="w-full text-xs text-right">
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="p-2 text-slate-700">خصم التأخير والخروج المبكر ({item.delayMinutes || item.lateMinutes || 0} دقيقة)</td>
                      <td className="p-2 font-mono font-bold text-red-700 text-left dir-ltr">-{formatCurrency(item.delayDeduction || item.lateDeduction || 0)} د.ل</td>
                    </tr>
                    <tr>
                      <td className="p-2 text-slate-700">السلفيات والمسحوبات المستحقة</td>
                      <td className="p-2 font-mono font-bold text-red-700 text-left dir-ltr">-{formatCurrency(item.advances || 0)} د.ل</td>
                    </tr>
                    <tr>
                      <td className="p-2 text-slate-700">الجزاءات والخصومات المباشرة</td>
                      <td className="p-2 font-mono font-bold text-red-700 text-left dir-ltr">-{formatCurrency(item.deductions || 0)} د.ل</td>
                    </tr>
                    <tr>
                      <td className="p-2 text-slate-500 italic">غياب بدون إذن ({item.absentDays || 0} يوم)</td>
                      <td className="p-2 font-mono text-slate-500 text-left dir-ltr">-</td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-red-100/60 font-bold border-t border-red-200">
                    <tr>
                      <td className="p-2 text-red-900">إجمالي الاستقطاعات:</td>
                      <td className="p-2 font-mono font-black text-red-900 text-left dir-ltr">-{formatCurrency(totalDeductions)} د.ل</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Net Payable Banner */}
            <div className="bg-slate-900 text-white rounded-lg p-3 mb-4 flex justify-between items-center">
              <div>
                <div className="text-xs text-slate-300 font-bold">صافي الراتب المستحق للصرف:</div>
                <div className="text-xs text-amber-300 mt-0.5">
                  فقط: {numberToArabicWords(item.netSalary || 0)} دينار ليبي لا غير.
                </div>
              </div>
              <div className="text-2xl font-black font-mono text-emerald-400 dir-ltr">
                {formatCurrency(item.netSalary || 0)} <span className="text-xs font-sans text-slate-200">د.ل</span>
              </div>
            </div>

            {/* Attendance Summary Mini-Table */}
            {dailyDetails.length > 0 && (
              <div className="mb-4">
                <div className="text-xs font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                  <span>سجل حضور وانصراف الموظف خلال الفترة ({dailyDetails.length} يوم):</span>
                  <span className="text-[10px] text-slate-500 font-normal">
                    حضور: {stats.actualWorkDays || 0} • غياب: {stats.absentDays || 0} • تأخير: {stats.totalLateMinutes || 0} دقيقة • إضافي: {stats.totalOvertimeHours || 0} ساعة
                  </span>
                </div>
                <div className="border border-slate-300 rounded overflow-hidden">
                  <table className="w-full text-right text-[10px] border-collapse">
                    <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                      <tr>
                        <th className="p-1 border-l border-slate-200 text-center w-7">#</th>
                        <th className="p-1 border-l border-slate-200 text-center">التاريخ</th>
                        <th className="p-1 border-l border-slate-200 text-center">اليوم</th>
                        <th className="p-1 border-l border-slate-200 text-center">دخول ص (1)</th>
                        <th className="p-1 border-l border-slate-200 text-center">خروج ص (1)</th>
                        <th className="p-1 border-l border-slate-200 text-center">دخول م (2)</th>
                        <th className="p-1 border-l border-slate-200 text-center">خروج م (2)</th>
                        <th className="p-1 border-l border-slate-200 text-center">ساعات العمل</th>
                        <th className="p-1 border-l border-slate-200 text-center">التأخير</th>
                        <th className="p-1 border-l border-slate-200 text-center">إضافي</th>
                        <th className="p-1 text-center">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {dailyDetails.map((day, dIdx) => {
                        const dayNameAr = new Date(day.date + 'T00:00:00').toLocaleDateString('ar-LY', { weekday: 'short' });
                        return (
                          <tr key={day.date} className={`border-b border-slate-200 ${day.status === 'absent' ? 'bg-red-50/50' : day.status === 'weekend' ? 'bg-slate-50/70' : ''}`}>
                            <td className="p-1 border-l border-slate-200 text-center font-mono text-slate-500">{dIdx + 1}</td>
                            <td className="p-1 border-l border-slate-200 text-center font-mono">{day.date.slice(5)}</td>
                            <td className="p-1 border-l border-slate-200 text-center font-semibold text-slate-600">{dayNameAr}</td>
                            <td className="p-1 border-l border-slate-200 text-center font-mono text-emerald-800">{day.morningIn || '-'}</td>
                            <td className="p-1 border-l border-slate-200 text-center font-mono text-blue-800">{day.morningOut || '-'}</td>
                            <td className="p-1 border-l border-slate-200 text-center font-mono text-purple-800">{day.eveningIn || '-'}</td>
                            <td className="p-1 border-l border-slate-200 text-center font-mono text-indigo-800">{day.eveningOut || '-'}</td>
                            <td className="p-1 border-l border-slate-200 text-center font-mono">{day.workedHours > 0 ? `${day.workedHours} س` : '-'}</td>
                            <td className="p-1 border-l border-slate-200 text-center font-mono text-red-600">{day.lateMinutes > 0 ? `${day.lateMinutes} د` : '-'}</td>
                            <td className="p-1 border-l border-slate-200 text-center font-mono text-purple-700 font-bold">{day.overtimeHours > 0 ? `+${day.overtimeHours} س` : '-'}</td>
                            <td className="p-1 text-center font-bold">
                              {day.status === 'present' && <span className="text-emerald-700">حاضر</span>}
                              {day.status === 'late' && <span className="text-amber-700">متأخر</span>}
                              {day.status === 'absent' && <span className="text-red-700">غائب</span>}
                              {day.status === 'leave' && <span className="text-blue-700">إجازة</span>}
                              {day.status === 'weekend' && <span className="text-slate-500">عطلة</span>}
                              {day.status === 'single_punch' && <span className="text-purple-700">بصمة مفردة</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Signatures Row */}
            <div className="grid grid-cols-3 gap-6 pt-4 border-t-2 border-slate-300 text-center break-inside-avoid">
              <div>
                <div className="text-[11px] font-bold text-slate-500 mb-1">إعداد المحاسب</div>
                <div className="h-12 border-b border-dashed border-slate-400"></div>
                <div className="text-[11px] font-bold text-slate-700 mt-1">توقيع المحاسب</div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 mb-1">تدقيق الموارد البشرية</div>
                <div className="h-12 border-b border-dashed border-slate-400"></div>
                <div className="text-[11px] font-bold text-slate-700 mt-1">مسؤول الموارد البشرية</div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 mb-1">إقرار وتوقيع الموظف المستلم</div>
                <div className="h-12 border-b border-dashed border-slate-400"></div>
                <div className="text-[11px] font-bold text-slate-700 mt-1">توقيع الموظف بالعلم والاستلام</div>
              </div>
            </div>
          </PrintPageWrapper>
        );
      })}
    </>
  );
};
