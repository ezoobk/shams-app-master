import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatCurrency, numberToArabicWords } from '../../../utils/formatters';
import { resolveStorageAssetUrl } from '../../../api/storageApi';
import type { AppSettings, User } from '../../../types/index';

export interface HRPayrollItem {
  employeeId: string;
  badgeNumber: string;
  employeeName: string;
  deptName?: string;
  jobTitle?: string;
  salaryType?: string;
  baseSalaryOrRate: number;
  actualWorkDays: number;
  absentDays: number;
  lateDeduction: number;
  overtimeAmount: number;
  bonuses?: number;
  allowances?: number;
  advances?: number;
  deductions?: number;
  netSalary: number;
}

export interface HRPayrollTotals {
  totalBase: number;
  totalLateDeductions: number;
  totalOvertime: number;
  totalBonuses: number;
  totalAdvances: number;
  totalNet: number;
}

export interface HRPayrollPrintData {
  month: string;
  generatedAt: string;
  printedBy: string;
  items: HRPayrollItem[];
  totals: HRPayrollTotals;
}

export interface HRPayrollPrintTemplateProps {
  data: HRPayrollPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
  currentUser?: User | null;
  includeStampAndSignature?: boolean;
}

export const HRPayrollPrintTemplate: React.FC<HRPayrollPrintTemplateProps> = ({
  data,
  appSettings,
  excludedPages,
  currentUser,
  includeStampAndSignature = true,
}) => {
  return (
    <PrintPageWrapper
      id="hr-payroll-sheet"
      title={`كشف مسير رواتب شهر ${data.month}`}
      isExcluded={excludedPages.includes('hr-payroll-sheet')}
    >
      <CompanyPrintHeader className="pb-4 mb-4" appSettings={appSettings} mode="hr" />
      <div className="flex justify-between items-end border-b-2 border-slate-800 pb-3 mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900">كشف مسير رواتب واستحقاقات العاملين</h1>
          <div className="text-sm font-bold text-slate-600 mt-1">
            عن شهر: <span className="font-mono text-slate-900 text-base">{data.month}</span>
          </div>
        </div>
        <div className="text-xs text-slate-500 font-mono">
          تاريخ الاستخراج: {new Date(data.generatedAt).toLocaleDateString('ar-LY')} • طُبع بواسطة: {data.printedBy}
        </div>
      </div>

      <table className="w-full text-right text-xs border-collapse border border-slate-400 mb-6">
        <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-400">
          <tr>
            <th className="p-2 border border-slate-300 w-8 text-center">#</th>
            <th className="p-2 border border-slate-300 w-12 text-center">كود</th>
            <th className="p-2 border border-slate-300">اسم الموظف</th>
            <th className="p-2 border border-slate-300">القسم والوظيفة</th>
            <th className="p-2 border border-slate-300 text-center">نظام الراتب</th>
            <th className="p-2 border border-slate-300 text-center">الأساسي</th>
            <th className="p-2 border border-slate-300 text-center">حضور/غياب</th>
            <th className="p-2 border border-slate-300 text-center">تأخير (د.ل)</th>
            <th className="p-2 border border-slate-300 text-center">إضافي (د.ل)</th>
            <th className="p-2 border border-slate-300 text-center">مكافآت</th>
            <th className="p-2 border border-slate-300 text-center">سلفيات وخصم</th>
            <th className="p-2 border border-slate-300 text-center font-black bg-slate-200">صافي المستحق</th>
            <th className="p-2 border border-slate-300 text-center w-28">توقيع المستلم</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((item, idx) => {
            const totalBonuses = (item.bonuses || 0) + (item.allowances || 0);
            const totalDeductions = (item.advances || 0) + (item.deductions || 0);
            return (
              <tr key={item.employeeId} className="border-b border-slate-300">
                <td className="p-2 border border-slate-300 text-center font-mono">{idx + 1}</td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold">{item.badgeNumber}</td>
                <td className="p-2 border border-slate-300 font-bold text-slate-900">{item.employeeName}</td>
                <td className="p-2 border border-slate-300 text-slate-700">{item.deptName} - {item.jobTitle}</td>
                <td className="p-2 border border-slate-300 text-center font-medium">{item.salaryType === 'daily' ? 'يومية' : 'شهري'}</td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold dir-ltr">{formatCurrency(item.baseSalaryOrRate)}</td>
                <td className="p-2 border border-slate-300 text-center font-mono">{item.actualWorkDays} / {item.absentDays}</td>
                <td className="p-2 border border-slate-300 text-center font-mono text-red-700 dir-ltr">{item.lateDeduction > 0 ? `-${formatCurrency(item.lateDeduction)}` : '-'}</td>
                <td className="p-2 border border-slate-300 text-center font-mono text-purple-700 font-bold dir-ltr">{item.overtimeAmount > 0 ? `+${formatCurrency(item.overtimeAmount)}` : '-'}</td>
                <td className="p-2 border border-slate-300 text-center font-mono text-emerald-700 dir-ltr">{totalBonuses > 0 ? `+${formatCurrency(totalBonuses)}` : '-'}</td>
                <td className="p-2 border border-slate-300 text-center font-mono text-red-700 dir-ltr">{totalDeductions > 0 ? `-${formatCurrency(totalDeductions)}` : '-'}</td>
                <td className="p-2 border border-slate-300 text-center font-black font-mono bg-slate-100 text-slate-900 dir-ltr text-sm">{formatCurrency(item.netSalary)} د.ل</td>
                <td className="p-2 border border-slate-300"></td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-slate-200 font-black border-t-2 border-slate-500 text-slate-900">
          <tr>
            <td colSpan={5} className="p-2.5 text-right font-black">الإجمالي العام لمسير الرواتب:</td>
            <td className="p-2.5 text-center font-mono dir-ltr">{formatCurrency(data.totals.totalBase)}</td>
            <td></td>
            <td className="p-2.5 text-center font-mono text-red-700 dir-ltr">-{formatCurrency(data.totals.totalLateDeductions)}</td>
            <td className="p-2.5 text-center font-mono text-purple-800 dir-ltr">+{formatCurrency(data.totals.totalOvertime)}</td>
            <td className="p-2.5 text-center font-mono text-emerald-800 dir-ltr">+{formatCurrency(data.totals.totalBonuses)}</td>
            <td className="p-2.5 text-center font-mono text-red-700 dir-ltr">-{formatCurrency(data.totals.totalAdvances)}</td>
            <td className="p-2.5 text-center font-black font-mono text-base bg-slate-300 dir-ltr">{formatCurrency(data.totals.totalNet)} د.ل</td>
            <td></td>
          </tr>
        </tfoot>
      </table>

      <div className="bg-slate-50 p-3 border border-slate-300 rounded mb-8 text-sm">
        <span className="font-bold text-slate-700">فقط وقدره: </span>
        <span className="font-bold text-blue-900">{numberToArabicWords(data.totals.totalNet)} دينار ليبي لا غير.</span>
      </div>

      {/* Official Signatures Row */}
      <div className="grid grid-cols-3 gap-6 pt-6 mt-6 border-t-2 border-slate-300 text-center break-inside-avoid">
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">إعداد المحاسب</div>
          <div className="h-16 border-b border-dashed border-slate-400"></div>
          <div className="text-xs font-bold text-slate-700 mt-2">التوقيع والتاريخ</div>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">تدقيق ومراجعة الموارد البشرية</div>
          <div className="h-16 border-b border-dashed border-slate-400"></div>
          <div className="text-xs font-bold text-slate-700 mt-2">مسؤول الموارد البشرية</div>
        </div>
        <div className="relative">
          <div className="text-xs font-bold text-slate-500 mb-1">اعتماد الصرف (المدير العام)</div>
          {includeStampAndSignature ? (
            <div className="h-16 border-b border-dashed border-slate-400 flex items-center justify-center">
              {currentUser?.signature && (
                <img src={resolveStorageAssetUrl(currentUser.signature)} crossOrigin="anonymous" alt="توقيع" className="max-h-14 object-contain" />
              )}
            </div>
          ) : (
            <div className="h-16" aria-hidden="true" />
          )}
          <div className="text-xs font-bold text-slate-700 mt-2">الختم والاعتماد الرسمي</div>
        </div>
      </div>
    </PrintPageWrapper>
  );
};
