import React from 'react';
import { PrintPageWrapper } from '../common/PrintPageWrapper';
import { PrintCompanyHeader } from '../common/PrintCompanyHeader';
import type { AppSettings } from '../../../types/index';

export interface HRTimecardEmployee {
  name: string;
  badgeNumber: string;
  deptName?: string;
  jobTitle?: string;
}

export interface HRTimecardStats {
  actualWorkDays: number;
  expectedDays: number;
  totalLateMinutes: number;
  totalWorkedHours: number;
  totalOvertimeHours: number;
}

export interface HRTimecardDay {
  date: string;
  shift: { name: string };
  firstIn?: string;
  lastOut?: string;
  workedHours: number;
  lateMinutes: number;
  overtimeHours: number;
  status: string;
}

export interface HRTimecardPrintData {
  month: string;
  employee: HRTimecardEmployee;
  stats: HRTimecardStats;
  dailyDetails: HRTimecardDay[];
}

export interface HRTimecardPrintTemplateProps {
  data: HRTimecardPrintData;
  appSettings: AppSettings;
  excludedPages: string[];
}

export const HRTimecardPrintTemplate: React.FC<HRTimecardPrintTemplateProps> = ({
  data,
  appSettings,
  excludedPages,
}) => {
  return (
    <PrintPageWrapper
      id="hr-timecard-sheet"
      title={`بطاقة حضور ${data.employee.name}`}
      isExcluded={excludedPages.includes('hr-timecard-sheet')}
    >
      <PrintCompanyHeader className="pb-4 mb-4" appSettings={appSettings} />
      <div className="flex justify-between items-end border-b-2 border-slate-800 pb-3 mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900">بطاقة الحضور والانصراف الشهرية</h1>
          <div className="text-sm font-bold text-slate-600 mt-1">
            عن شهر: <span className="font-mono text-slate-900 text-base">{data.month}</span>
          </div>
        </div>
        <div className="text-xs text-slate-500 font-mono">
          تاريخ الاستخراج: {new Date().toLocaleDateString('ar-LY')}
        </div>
      </div>

      <div className="bg-slate-100 p-4 border border-slate-300 rounded mb-6 text-sm grid grid-cols-3 gap-4">
        <div>اسم الموظف: <span className="font-bold text-slate-900 text-base">{data.employee.name}</span></div>
        <div>رقم البصمة (الكود): <span className="font-mono font-bold text-slate-900">{data.employee.badgeNumber}</span></div>
        <div>القسم: <span className="font-bold text-slate-900">{data.employee.deptName || 'عام'}</span></div>
        <div>المسمى الوظيفي: <span className="font-bold text-slate-900">{data.employee.jobTitle || 'موظف'}</span></div>
        <div>أيام الحضور الفعلية: <span className="font-bold text-emerald-800">{data.stats.actualWorkDays} / {data.stats.expectedDays}</span></div>
        <div>إجمالي التأخير: <span className="font-mono font-bold text-amber-800">{data.stats.totalLateMinutes} دقيقة</span></div>
      </div>

      <table className="w-full text-right text-xs border-collapse border border-slate-400 mb-6">
        <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-400">
          <tr>
            <th className="p-2 border border-slate-300 w-8 text-center">#</th>
            <th className="p-2 border border-slate-300">التاريخ</th>
            <th className="p-2 border border-slate-300">اليوم</th>
            <th className="p-2 border border-slate-300">الوردية</th>
            <th className="p-2 border border-slate-300 text-center">أول بصمة (حضور)</th>
            <th className="p-2 border border-slate-300 text-center">آخر بصمة (انصراف)</th>
            <th className="p-2 border border-slate-300 text-center">ساعات العمل</th>
            <th className="p-2 border border-slate-300 text-center">التأخير</th>
            <th className="p-2 border border-slate-300 text-center">الإضافي</th>
            <th className="p-2 border border-slate-300 text-center">الحالة</th>
          </tr>
        </thead>
        <tbody>
          {data.dailyDetails.map((day: any, idx: number) => {
            const dayName = new Date(day.date + 'T00:00:00').toLocaleDateString('ar-LY', { weekday: 'long' });
            return (
              <tr key={day.date} className="border-b border-slate-300">
                <td className="p-2 border border-slate-300 text-center font-mono">{idx + 1}</td>
                <td className="p-2 border border-slate-300 font-mono">{day.date}</td>
                <td className="p-2 border border-slate-300 font-bold">{dayName}</td>
                <td className="p-2 border border-slate-300">{day.shift.name}</td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold">{day.firstIn || '--:--'}</td>
                <td className="p-2 border border-slate-300 text-center font-mono font-bold">{day.lastOut || '--:--'}</td>
                <td className="p-2 border border-slate-300 text-center font-mono">{day.workedHours > 0 ? `${day.workedHours} س` : '-'}</td>
                <td className="p-2 border border-slate-300 text-center font-mono">{day.lateMinutes > 0 ? `${day.lateMinutes} د` : '-'}</td>
                <td className="p-2 border border-slate-300 text-center font-mono">{day.overtimeHours > 0 ? `+${day.overtimeHours} س` : '-'}</td>
                <td className="p-2 border border-slate-300 text-center font-bold">
                  {day.status === 'present' ? 'حاضر' :
                   day.status === 'late' ? 'متأخر' :
                   day.status === 'single_punch' ? 'بصمة مفردة' :
                   day.status === 'leave' ? 'إجازة' :
                   day.status === 'weekend' ? 'عطلة' : 'غائب'}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="bg-slate-100 font-bold border-t border-slate-400">
          <tr>
            <td colSpan={6} className="p-2 text-right">الإجمالي الشهري:</td>
            <td className="p-2 text-center font-mono">{data.stats.totalWorkedHours} س</td>
            <td className="p-2 text-center font-mono">{data.stats.totalLateMinutes} د</td>
            <td className="p-2 text-center font-mono">+{data.stats.totalOvertimeHours} س</td>
            <td></td>
          </tr>
        </tfoot>
      </table>

      <div className="grid grid-cols-2 gap-8 pt-6 mt-6 border-t-2 border-slate-300 text-center break-inside-avoid">
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">إقرار وتوقيع الموظف</div>
          <div className="h-16 border-b border-dashed border-slate-400"></div>
          <div className="text-xs font-bold text-slate-700 mt-2">توقيع الموظف بالعلم</div>
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">اعتماد مسؤول الموارد البشرية</div>
          <div className="h-16 border-b border-dashed border-slate-400"></div>
          <div className="text-xs font-bold text-slate-700 mt-2">الختم والاعتماد</div>
        </div>
      </div>
    </PrintPageWrapper>
  );
};
