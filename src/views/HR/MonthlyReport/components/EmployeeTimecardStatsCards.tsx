import React from 'react';
import type { HRMonthAttendanceAnalysis } from '../../../../types';

export interface EmployeeTimecardStatsCardsProps {
  stats: HRMonthAttendanceAnalysis;
}

export const EmployeeTimecardStatsCards: React.FC<EmployeeTimecardStatsCardsProps> = ({ stats }) => {
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
        <div className="text-xs text-slate-500">أيام الحضور الفعلية</div>
        <div className="text-2xl font-black text-emerald-700 mt-1">
          {stats.actualWorkDays} / {stats.expectedDays}
        </div>
      </div>
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
        <div className="text-xs text-slate-500">أيام الغياب</div>
        <div className="text-2xl font-black text-red-600 mt-1">{stats.absentDays}</div>
      </div>
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
        <div className="text-xs text-slate-500">التأخير والخروج المبكر</div>
        <div className="text-2xl font-black text-amber-700 mt-1 font-mono">
          {stats.totalLateMinutes + (stats.totalEarlyMinutes || 0)} د
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
          تأخير: {stats.totalLateMinutes} د • خروج: {stats.totalEarlyMinutes || 0} د
        </div>
      </div>
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
        <div className="text-xs text-slate-500">ساعات العمل الإضافي</div>
        <div className="text-2xl font-black text-purple-700 mt-1 font-mono">
          {stats.totalOvertimeHours} س
        </div>
      </div>
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
        <div className="text-xs text-slate-500">إجمالي ساعات العمل</div>
        <div className="text-2xl font-black text-slate-800 mt-1 font-mono">
          {stats.totalWorkedHours} س
        </div>
      </div>
    </div>
  );
};
