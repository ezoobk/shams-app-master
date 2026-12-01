import React from 'react';
import { formatCurrency } from '../../../../utils/formatters';
import type { EmployeesStats } from '../types';

interface EmployeesStatsGridProps {
  stats: EmployeesStats;
}

/** 4-card KPI overview grid for workforce counts, pay models, and monthly basic salary total. */
export const EmployeesStatsGrid: React.FC<EmployeesStatsGridProps> = ({ stats }) => (
  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
    <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-xs">
      <div className="text-xs font-medium text-slate-500">إجمالي الموظفين</div>
      <div className="text-2xl font-black text-slate-800 mt-1 tabular-nums">{stats.total}</div>
      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
        <span className="text-blue-700 font-bold">{stats.zkCount} بالبصمة</span>
        <span>•</span>
        <span className="text-purple-700 font-bold">{stats.manualCount} بدون بصمة</span>
      </div>
    </div>

    <div className="bg-blue-50/70 border border-blue-200 p-3.5 sm:p-4 rounded-xl shadow-xs">
      <div className="text-xs font-bold text-blue-700">نظام الراتب الشهري الثابت</div>
      <div className="text-xl sm:text-2xl font-black text-blue-800 mt-1 tabular-nums">{stats.monthlyCount} موظف</div>
      <div className="text-[11px] text-blue-600/80 mt-1">يُصرف مرتب شهري معتمد</div>
    </div>

    <div className="bg-amber-50/70 border border-amber-200 p-3.5 sm:p-4 rounded-xl shadow-xs">
      <div className="text-xs font-bold text-amber-700">نظام اليومية (حسب الأيام)</div>
      <div className="text-xl sm:text-2xl font-black text-amber-800 mt-1 tabular-nums">{stats.dailyCount} موظف</div>
      <div className="text-[11px] text-amber-700/80 mt-1">يُحسب الأجر بالأيام الفعلية</div>
    </div>

    <div className="bg-emerald-50/70 border border-emerald-200 p-3.5 sm:p-4 rounded-xl shadow-xs">
      <div className="text-xs font-bold text-emerald-700">إجمالي الرواتب الأساسية الشهرية</div>
      <div className="text-lg sm:text-xl font-black text-emerald-800 mt-1 dir-ltr tabular-nums">
        {formatCurrency(stats.totalSalaries)} د.ل
      </div>
      <div className="text-[11px] text-emerald-600/80 mt-1">الكتلة الشهرية للمرتبات الثابتة</div>
    </div>
  </div>
);
