import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { CompanyPrintHeader } from '../CompanyPrintHeader';
import { formatCurrency } from '../../../utils/formatters';
import { resolveStorageAssetUrl } from '../../../api/storageApi';
import type { AppSettings, User } from '../../../types/index';

export interface HROvertimePeriod {
  id?: string;
  employee?: { name?: string; badgeNumber?: string; deptName?: string; jobTitle?: string };
  employeeName?: string;
  badgeNumber?: string;
  periodLabel?: string;
  punchRange?: string;
  hours: number;
  overtimeRate: number;
  amount: number;
  status?: string;
  rejectionReason?: string;
  reason?: string;
  notes?: string;
}

export interface HROvertimeStats {
  totalPeriods?: number;
  totalHours?: number;
  totalAmount?: number;
  approvedCount?: number;
  approvedHours?: number;
  approvedAmount?: number;
  rejectedCount?: number;
  rejectedHours?: number;
}

export interface HROvertimePrintData {
  date: string;
  dayInfo?: { dayName?: string; isWeekend?: boolean };
  periods: HROvertimePeriod[];
  stats: HROvertimeStats;
  printedBy: string;
  generatedAt: string;
}

export interface HROvertimePrintTemplateProps {
  data: HROvertimePrintData;
  appSettings: AppSettings;
  excludedPages: string[];
  currentUser?: User | null;
  includeStampAndSignature?: boolean;
}

export const HROvertimePrintTemplate: React.FC<HROvertimePrintTemplateProps> = ({
  data,
  appSettings,
  excludedPages,
  currentUser,
  includeStampAndSignature = true,
}) => {
  const { date, dayInfo, periods = [], stats, printedBy, generatedAt } = data;
  const dayNameAr = dayInfo?.dayName || new Date(date + 'T00:00:00').toLocaleDateString('ar-LY', { weekday: 'long' });

  return (
    <PrintPageWrapper
      id="hr-overtime-sheet"
      title={`كشف بيان واعتماد العمل الإضافي: ${date}`}
      isExcluded={excludedPages.includes('hr-overtime-sheet')}
    >
      <CompanyPrintHeader className="pb-3 mb-4" appSettings={appSettings} mode="hr" />

      {/* Header Title & Date Banner */}
      <div className="flex justify-between items-end border-b-2 border-slate-800 pb-3 mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900">كشف بيان واعتماد ساعات العمل الإضافي اليومية</h1>
          <div className="text-sm font-bold text-slate-600 mt-1 flex items-center gap-2">
            <span>تاريخ اليوم:</span>
            <span className="font-mono text-slate-900 text-base">{date}</span>
            <span className="text-slate-400">•</span>
            <span className="text-purple-900 font-bold">({dayNameAr})</span>
            {dayInfo?.isWeekend && (
              <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-xs font-bold">عطلة أسبوعية</span>
            )}
          </div>
        </div>
        <div className="text-left text-xs text-slate-500 font-mono" dir="ltr">
          <div>Generated: {new Date(generatedAt).toLocaleDateString('ar-LY')}</div>
          <div>User: {printedBy}</div>
        </div>
      </div>

      {/* Statistics Strip */}
      <div className="grid grid-cols-5 gap-3 mb-6 text-center">
        <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
          <div className="text-[11px] font-bold text-slate-500">إجمالي الفترات</div>
          <div className="text-xl font-black font-mono text-slate-800 mt-1">{stats?.totalPeriods || periods.length}</div>
        </div>
        <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl">
          <div className="text-[11px] font-bold text-blue-700">إجمالي الساعات المرصودة</div>
          <div className="text-xl font-black font-mono text-blue-900 mt-1">{Number(stats?.totalHours || 0).toFixed(1)} س</div>
        </div>
        <div className="bg-purple-50 border border-purple-200 p-3 rounded-xl">
          <div className="text-[11px] font-bold text-purple-700">التكلفة المالية المقدرة</div>
          <div className="text-xl font-black font-mono text-purple-900 mt-1 dir-ltr">{formatCurrency(stats?.totalAmount || 0)} د.ل</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl">
          <div className="text-[11px] font-bold text-emerald-700">المعتمد (مقبول)</div>
          <div className="text-xl font-black font-mono text-emerald-800 mt-1">
            {stats?.approvedCount || 0} فترة ({Number(stats?.approvedHours || 0).toFixed(1)} س)
          </div>
        </div>
        <div className="bg-red-50 border border-red-200 p-3 rounded-xl">
          <div className="text-[11px] font-bold text-red-700">المرفوض (مستبعد)</div>
          <div className="text-xl font-black font-mono text-red-800 mt-1">
            {stats?.rejectedCount || 0} فترة ({Number(stats?.rejectedHours || 0).toFixed(1)} س)
          </div>
        </div>
      </div>

      {/* Overtime Periods Table */}
      <table className="w-full text-right text-xs border-collapse border border-slate-400 mb-6">
        <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-400">
          <tr>
            <th className="p-2 border border-slate-300 w-8 text-center">#</th>
            <th className="p-2 border border-slate-300 w-12 text-center">كود</th>
            <th className="p-2 border border-slate-300">اسم الموظف</th>
            <th className="p-2 border border-slate-300">القسم والوظيفة</th>
            <th className="p-2 border border-slate-300">فترة الإضافي ونوعها</th>
            <th className="p-2 border border-slate-300 text-center">نطاق البصمة المسجل</th>
            <th className="p-2 border border-slate-300 text-center">الساعات</th>
            <th className="p-2 border border-slate-300 text-center">معامل الإضافي</th>
            <th className="p-2 border border-slate-300 text-center font-bold">الحسبة المالية (س × سعر)</th>
            <th className="p-2 border border-slate-300 text-center">الحالة</th>
            <th className="p-2 border border-slate-300">سبب الرفض / الملاحظات</th>
            <th className="p-2 border border-slate-300 text-center w-24">التوقيع</th>
          </tr>
        </thead>
        <tbody>
          {periods.map((p, idx) => {
            const empName = p.employee?.name || p.employeeName;
            const badge = p.employee?.badgeNumber || p.badgeNumber || '-';
            const dept = p.employee?.deptName || '-';
            const job = p.employee?.jobTitle || '-';
            const isRejected = p.status === 'rejected';
            const isApproved = p.status === 'approved';

            return (
              <tr key={p.id || idx} className={`border-b border-slate-300 ${isRejected ? 'bg-red-50/50' : isApproved ? 'bg-emerald-50/30' : ''}`}>
                <td className="p-2 border border-slate-300 text-center font-mono">{idx + 1}</td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold">{badge}</td>
                <td className="p-2 border border-slate-300 font-bold text-slate-900">{empName}</td>
                <td className="p-2 border border-slate-300 text-slate-700">{dept} - {job}</td>
                <td className="p-2 border border-slate-300">
                  <span className="font-bold text-slate-800">{p.periodLabel}</span>
                </td>
                <td className="p-2 border border-slate-300 text-center font-mono text-[11px] text-slate-600">{p.punchRange}</td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold">{p.hours} س</td>
                <td className="p-2 border border-slate-300 text-center font-mono text-[11px] dir-ltr">{formatCurrency(p.overtimeRate)} د.ل/س</td>
                <td className="p-2 border border-slate-300 text-center font-mono font-black text-purple-900 dir-ltr">
                  {p.hours} س × {formatCurrency(p.overtimeRate)} = {formatCurrency(p.amount)} د.ل
                </td>
                <td className="p-2 border border-slate-300 text-center font-bold">
                  {isApproved && <span className="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded text-[11px]">معتمد ✓</span>}
                  {isRejected && <span className="text-red-700 bg-red-100 px-2 py-0.5 rounded text-[11px]">مرفوض ✗</span>}
                  {!isApproved && !isRejected && <span className="text-amber-700 bg-amber-100 px-2 py-0.5 rounded text-[11px]">معلق</span>}
                </td>
                <td className="p-2 border border-slate-300 text-slate-600 text-[11px]">
                  {isRejected ? (
                    <span className="text-red-800 font-bold">{p.rejectionReason || 'مستبعد من الاعتماد'}</span>
                  ) : (
                    p.reason || p.notes || '-'
                  )}
                </td>
                <td className="p-2 border border-slate-300"></td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-slate-200 font-black border-t-2 border-slate-500 text-slate-900">
          <tr>
            <td colSpan={6} className="p-2.5 text-right font-black">إجمالي الساعات المعتمدة للصرف اليوم:</td>
            <td className="p-2.5 text-center font-mono text-emerald-900">{Number(stats?.approvedHours || 0).toFixed(1)} س</td>
            <td></td>
            <td className="p-2.5 text-center font-mono text-emerald-900 text-sm dir-ltr">
              +{formatCurrency(stats?.approvedAmount || 0)} د.ل
            </td>
            <td colSpan={3}></td>
          </tr>
        </tfoot>
      </table>

      {/* Official Signatures Row */}
      <div className="grid grid-cols-3 gap-6 pt-6 mt-6 border-t-2 border-slate-300 text-center break-inside-avoid">
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">إعداد مسؤول الموارد البشرية</div>
          <div className="h-16 border-b border-dashed border-slate-400"></div>
          <div className="text-xs font-bold text-slate-700 mt-2">مسؤول الموارد البشرية</div>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">مشرف الوردية / المسؤول المباشر</div>
          <div className="h-16 border-b border-dashed border-slate-400"></div>
          <div className="text-xs font-bold text-slate-700 mt-2">التوقيع والتأشير</div>
        </div>
        <div>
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
