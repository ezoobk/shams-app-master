import React from 'react';
import { CalendarCheck, CalendarX, Clock, Timer, TrendingUp } from 'lucide-react';
import type { HRMonthAttendanceAnalysis } from '../../../../types';
import { StatCard } from '../../../../components/ui/Card';

export interface EmployeeTimecardStatsCardsProps {
  stats: HRMonthAttendanceAnalysis;
}

export const EmployeeTimecardStatsCards: React.FC<EmployeeTimecardStatsCardsProps> = ({ stats }) => (
  <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
    <StatCard
      label="أيام الحضور الفعلية"
      icon={CalendarCheck}
      value={
        <span dir="ltr" className="tabular-nums">
          {stats.actualWorkDays} / {stats.expectedDays}
        </span>
      }
    />
    <StatCard label="أيام الغياب" icon={CalendarX} value={<span className="tabular-nums">{stats.absentDays}</span>} />
    <StatCard
      label="التأخير والخروج المبكر"
      icon={Timer}
      value={<span className="tabular-nums">{stats.totalLateMinutes + (stats.totalEarlyMinutes || 0)} د</span>}
      note={`تأخير: ${stats.totalLateMinutes} د • خروج: ${stats.totalEarlyMinutes || 0} د`}
    />
    <StatCard
      label="ساعات العمل الإضافي"
      icon={TrendingUp}
      value={<span className="tabular-nums">{stats.totalOvertimeHours} س</span>}
    />
    <StatCard
      label="إجمالي ساعات العمل"
      icon={Clock}
      value={<span className="tabular-nums">{stats.totalWorkedHours} س</span>}
      className="col-span-2 md:col-span-1"
    />
  </div>
);
