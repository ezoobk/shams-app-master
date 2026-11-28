import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatCurrency, numberToArabicWords } from '../../../utils/formatters';
import { resolveStorageAssetUrl } from '../../../api/storageApi';
import type { AppSettings, User } from '../../../types/index';

export interface HRSettlementData {
  id: string;
  settlementDate?: string;
  employeeName: string;
  badgeNumber?: string;
  deptName?: string;
  jobTitle?: string;
  joinDate?: string;
  leaveDate?: string;
  reason?: string;
  startDate: string;
  endDate: string;
  workedDays: number;
  workedHours: number;
  paymentMethod: string;
  earnedSalary: number;
  overtimeHours: number;
  overtimeAmount: number;
  severanceAmount: number;
  leaveEncashmentDays?: number;
  leaveEncashment: number;
  otherAdditions: number;
  lateDeduction: number;
  advancesDeduction: number;
  disciplinaryDeduction: number;
  otherDeductions: number;
  netSettlement: number;
}

export interface HRSettlementPrintData {
  settlement: HRSettlementData;
  generatedAt: string;
  printedBy: string;
}

export interface HRSettlementPrintTemplateProps {
  data: HRSettlementPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
  currentUser?: User | null;
  includeStampAndSignature?: boolean;
}

export const HRSettlementPrintTemplate: React.FC<HRSettlementPrintTemplateProps> = ({
  data,
  appSettings,
  excludedPages,
  currentUser,
  includeStampAndSignature = true,
}) => {
  const s = data.settlement;

  return (
    <PrintPageWrapper
      id="hr-settlement-sheet"
      title={`مخالصة نهائية وتصفية مستحقات: ${s.employeeName}`}
      isExcluded={excludedPages.includes('hr-settlement-sheet')}
    >
      <CompanyPrintHeader className="pb-3 mb-4" appSettings={appSettings} mode="hr" />

      {/* Title & Ref */}
      <div className="flex justify-between items-end border-b-2 border-slate-800 pb-3 mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900">مخالصة نهائية وتصفية مستحقات نهاية الخدمة</h1>
          <div className="text-xs font-bold text-slate-600 mt-1">
            رقم وثيقة التصفية: <span className="font-mono text-slate-900 font-bold">{s.id}</span>
          </div>
        </div>
        <div className="text-left text-xs text-slate-500 font-mono" dir="ltr">
          <div>Date: {new Date(s.settlementDate || data.generatedAt).toLocaleDateString('ar-LY')}</div>
          <div>Processed By: {data.printedBy}</div>
        </div>
      </div>

      {/* Employee Summary Card */}
      <div className="bg-slate-50 border border-slate-300 rounded-xl p-4 mb-6 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-slate-500 block font-medium">اسم الموظف:</span>
          <strong className="text-slate-900 text-sm">{s.employeeName}</strong>
        </div>
        <div>
          <span className="text-slate-500 block font-medium">الرقم الوظيفي:</span>
          <strong className="text-slate-900 font-mono text-sm">{s.badgeNumber || '-'}</strong>
        </div>
        <div>
          <span className="text-slate-500 block font-medium">القسم والوظيفة:</span>
          <strong className="text-slate-800">{s.deptName || '-'} • {s.jobTitle || '-'}</strong>
        </div>
        <div>
          <span className="text-slate-500 block font-medium">تاريخ المباشرة والانفصال:</span>
          <strong className="text-slate-800 font-mono">{s.joinDate || '-'} إلى {s.leaveDate || '-'}</strong>
        </div>
        <div>
          <span className="text-slate-500 block font-medium">سبب إنهاء الخدمة:</span>
          <strong className="text-blue-900">{s.reason || 'انتهاء الخدمة'}</strong>
        </div>
        <div>
          <span className="text-slate-500 block font-medium">فترة الاحتساب المعتمدة:</span>
          <strong className="text-slate-800 font-mono">{s.startDate} إلى {s.endDate}</strong>
        </div>
        <div>
          <span className="text-slate-500 block font-medium">أيام العمل وساعات العمل:</span>
          <strong className="text-slate-800 font-mono">{s.workedDays} يوم عمل ({s.workedHours} ساعة)</strong>
        </div>
        <div>
          <span className="text-slate-500 block font-medium">طريقة صرف المستحقات:</span>
          <strong className="text-slate-800">{s.paymentMethod === 'cash' ? 'نقداً (خزينة)' : 'تحويل مصرفي'}</strong>
        </div>
      </div>

      {/* Settlement Table: Earnings vs Deductions */}
      <div className="grid grid-cols-2 gap-6 mb-6">
        {/* الإضافات والمستحقات */}
        <div className="border border-emerald-300 rounded-xl overflow-hidden">
          <div className="bg-emerald-50 text-emerald-950 font-black text-sm px-4 py-2 border-b border-emerald-200">
            مفردات المستحقات والإضافات (+)
          </div>
          <table className="w-full text-xs text-right">
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="p-3 text-slate-700">راتب أيام العمل الفعلية ({s.workedDays} يوم)</td>
                <td className="p-3 font-mono font-bold text-slate-900 text-left dir-ltr">{formatCurrency(s.earnedSalary)} د.ل</td>
              </tr>
              <tr>
                <td className="p-3 text-slate-700">ساعات العمل الإضافي ({s.overtimeHours} س)</td>
                <td className="p-3 font-mono font-bold text-emerald-700 text-left dir-ltr">+{formatCurrency(s.overtimeAmount)} د.ل</td>
              </tr>
              <tr>
                <td className="p-3 text-slate-700">مكافأة نهاية الخدمة المعتمدة</td>
                <td className="p-3 font-mono font-bold text-emerald-700 text-left dir-ltr">+{formatCurrency(s.severanceAmount)} د.ل</td>
              </tr>
              <tr>
                <td className="p-3 text-slate-700">بدل رصيد الإجازات المستحقة ({s.leaveEncashmentDays || 0} يوم)</td>
                <td className="p-3 font-mono font-bold text-emerald-700 text-left dir-ltr">+{formatCurrency(s.leaveEncashment)} د.ل</td>
              </tr>
              <tr>
                <td className="p-3 text-slate-700">مكافآت وإضافات وتسويات أخرى</td>
                <td className="p-3 font-mono font-bold text-emerald-700 text-left dir-ltr">+{formatCurrency(s.otherAdditions)} د.ل</td>
              </tr>
            </tbody>
            <tfoot className="bg-emerald-100 font-bold border-t border-emerald-200">
              <tr>
                <td className="p-3 text-emerald-950 font-black">إجمالي المستحقات:</td>
                <td className="p-3 font-mono font-black text-emerald-950 text-left dir-ltr">
                  {formatCurrency(s.earnedSalary + s.overtimeAmount + s.severanceAmount + s.leaveEncashment + s.otherAdditions)} د.ل
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* الخصومات والالتزامات */}
        <div className="border border-red-300 rounded-xl overflow-hidden">
          <div className="bg-red-50 text-red-950 font-black text-sm px-4 py-2 border-b border-red-200">
            الاستقطاعات والالتزامات المسددة (-)
          </div>
          <table className="w-full text-xs text-right">
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="p-3 text-slate-700">خصم التأخير والغياب</td>
                <td className="p-3 font-mono font-bold text-red-700 text-left dir-ltr">-{formatCurrency(s.lateDeduction)} د.ل</td>
              </tr>
              <tr>
                <td className="p-3 text-slate-700">باقي السلفيات والعهد المالية غير المسددة</td>
                <td className="p-3 font-mono font-bold text-red-700 text-left dir-ltr">-{formatCurrency(s.advancesDeduction)} د.ل</td>
              </tr>
              <tr>
                <td className="p-3 text-slate-700">خصومات إدارية / جزاءات / تلفيات</td>
                <td className="p-3 font-mono font-bold text-red-700 text-left dir-ltr">-{formatCurrency(s.disciplinaryDeduction)} د.ل</td>
              </tr>
              <tr>
                <td className="p-3 text-slate-700">استقطاعات أخرى</td>
                <td className="p-3 font-mono font-bold text-red-700 text-left dir-ltr">-{formatCurrency(s.otherDeductions)} د.ل</td>
              </tr>
            </tbody>
            <tfoot className="bg-red-100 font-bold border-t border-red-200">
              <tr>
                <td className="p-3 text-red-950 font-black">إجمالي الاستقطاعات:</td>
                <td className="p-3 font-mono font-black text-red-950 text-left dir-ltr">
                  -{formatCurrency(s.lateDeduction + s.advancesDeduction + s.disciplinaryDeduction + s.otherDeductions)} د.ل
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Net Settlement Banner */}
      <div className="bg-slate-900 text-white rounded-xl p-4 mb-6 flex justify-between items-center">
        <div>
          <div className="text-xs text-slate-300 font-bold">صافي مبلغ التصفية والمخالصة النهائية المعتمد للصرف:</div>
          <div className="text-sm text-amber-300 font-bold mt-1">
            فقط: {numberToArabicWords(s.netSettlement)} دينار ليبي لا غير.
          </div>
        </div>
        <div className="text-3xl font-black font-mono text-emerald-400 dir-ltr">
          {formatCurrency(s.netSettlement)} <span className="text-sm font-sans text-slate-300">د.ل</span>
        </div>
      </div>

      {/* Legal Clearance Declaration */}
      <div className="border-2 border-dashed border-slate-400 bg-slate-50/70 rounded-xl p-4 mb-8 text-xs text-slate-800 leading-relaxed">
        <div className="font-black text-slate-900 mb-1 text-sm underline">إقرار وتعهد ومخالصة إبراء ذمة شاملة ومطلقة:</div>
        <p>
          أقر أنا الموقع أدناه / <strong className="text-slate-900">{s.employeeName}</strong>، الحامل لبطاقة وظيفية رقم (<strong className="font-mono">{s.badgeNumber || '-'}</strong>)،
          بأنني قد استلمت كامل مستحقاتي المالية العمالية والنظامية وبدل الإجازات ومكافأة نهاية الخدمة الموضحة أعلاه والبالغ قدرها (<strong className="font-mono dir-ltr">{formatCurrency(s.netSettlement)} د.ل</strong>) كاملة غير منقوصة،
          وعليه فإنني أبرئ ذمة الشركة وإدارتها إبراءً عاماً وشاملاً ونهائياً ومطلقاً لا رجعة فيه من أي حق أو أجر أو مكافأة أو تعويض ناشئ عن علاقة العمل السابقة، وأقر بأنني قمت بتسليم كامل العهد والممتلكات الخاصة بالشركة دون استثناء.
        </p>
      </div>

      {/* Official Signatures Row */}
      <div className="grid grid-cols-4 gap-4 pt-4 border-t-2 border-slate-300 text-center break-inside-avoid">
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">الموظف المقر بما فيه</div>
          <div className="h-16 border-b border-dashed border-slate-400 flex flex-col justify-end text-[10px] text-slate-400 pb-1">
            الاسم والتوقيع والبصمة
          </div>
          <div className="text-xs font-bold text-slate-700 mt-1">{s.employeeName}</div>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">مسؤول الموارد البشرية</div>
          <div className="h-16 border-b border-dashed border-slate-400"></div>
          <div className="text-xs font-bold text-slate-700 mt-1">التدقيق والاعتماد</div>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">المحاسب المالي</div>
          <div className="h-16 border-b border-dashed border-slate-400"></div>
          <div className="text-xs font-bold text-slate-700 mt-1">تأكيد الصرف والتسوية</div>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">اعتماد المدير العام</div>
          {includeStampAndSignature ? (
            <div className="h-16 border-b border-dashed border-slate-400 flex items-center justify-center">
              {currentUser?.signature && (
                <img src={resolveStorageAssetUrl(currentUser.signature)} crossOrigin="anonymous" alt="توقيع" className="max-h-12 object-contain" />
              )}
            </div>
          ) : (
            <div className="h-16" aria-hidden="true" />
          )}
          <div className="text-xs font-bold text-slate-700 mt-1">الختم والاعتماد الرسمي</div>
        </div>
      </div>
    </PrintPageWrapper>
  );
};
