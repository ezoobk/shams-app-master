import React from 'react';
import { AlertTriangle, Calendar, CheckCircle2, HelpCircle, Users, XCircle } from 'lucide-react';
import type { AttendanceStats } from '../types';
import { StatCard } from '../../../../components/ui/Card';

interface AttendanceStatsGridProps {
  stats: AttendanceStats;
}

/** Six KPI tiles summarising the selected day's attendance states. */
export const AttendanceStatsGrid: React.FC<AttendanceStatsGridProps> = ({ stats }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
    <StatCard label="إجمالي الموظفين" icon={Users} value={stats.total} />
    <StatCard label="الحاضرون" icon={CheckCircle2} value={<span className="text-success-ink">{stats.present}</span>} />
    <StatCard label="المتأخرون" icon={AlertTriangle} value={<span className={stats.late > 0 ? 'text-warning-ink' : ''}>{stats.late}</span>} />
    <StatCard label="الغائبون" icon={XCircle} value={<span className={stats.absent > 0 ? 'text-danger-ink' : ''}>{stats.absent}</span>} />
    <StatCard label="في إجازة" icon={Calendar} value={stats.leave} />
    <StatCard label="بصمة مفردة" icon={HelpCircle} value={<span className={stats.singlePunch > 0 ? 'text-warning-ink' : ''}>{stats.singlePunch}</span>} />
  </div>
);
