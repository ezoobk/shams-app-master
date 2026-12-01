import React from 'react';
import { AlertTriangle, Calendar, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { AttendanceStats } from '../types';

interface AttendanceStatsGridProps {
  stats: AttendanceStats;
}

/** 6-card KPI grid summarizing daily attendance states across mobile and desktop viewports. */
export const AttendanceStatsGrid: React.FC<AttendanceStatsGridProps> = ({ stats }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
    <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
      <div className="text-xs font-medium text-slate-500">إجمالي الموظفين</div>
      <div className="text-2xl font-black text-slate-800 mt-1 tabular-nums">{stats.total}</div>
    </div>

    <div className="bg-emerald-50/80 border border-emerald-200 p-3.5 rounded-xl shadow-xs">
      <div className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>الحاضرون</span>
      </div>
      <div className="text-2xl font-black text-emerald-800 mt-1 tabular-nums">{stats.present}</div>
    </div>

    <div className="bg-amber-50/80 border border-amber-200 p-3.5 rounded-xl shadow-xs">
      <div className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>المتأخرون</span>
      </div>
      <div className="text-2xl font-black text-amber-800 mt-1 tabular-nums">{stats.late}</div>
    </div>

    <div className="bg-red-50/80 border border-red-200 p-3.5 rounded-xl shadow-xs">
      <div className="text-xs font-bold text-red-700 flex items-center gap-1.5">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>الغائبون</span>
      </div>
      <div className="text-2xl font-black text-red-800 mt-1 tabular-nums">{stats.absent}</div>
    </div>

    <div className="bg-purple-50/80 border border-purple-200 p-3.5 rounded-xl shadow-xs">
      <div className="text-xs font-bold text-purple-700 flex items-center gap-1.5">
        <Calendar className="w-3.5 h-3.5 shrink-0" />
        <span>في إجازة</span>
      </div>
      <div className="text-2xl font-black text-purple-800 mt-1 tabular-nums">{stats.leave}</div>
    </div>

    <div className="bg-blue-50/80 border border-blue-200 p-3.5 rounded-xl shadow-xs">
      <div className="text-xs font-bold text-blue-700 flex items-center gap-1.5">
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        <span>بصمة مفردة</span>
      </div>
      <div className="text-2xl font-black text-blue-800 mt-1 tabular-nums">{stats.singlePunch}</div>
    </div>
  </div>
);
