import React from 'react';
import { CalendarDays, Fingerprint, Wallet, Users } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import { StatCard } from '../../../../components/ui/Card';
import type { EmployeesStats } from '../types';

interface EmployeesStatsGridProps {
  stats: EmployeesStats;
}

/** 4-card KPI overview grid for workforce counts, pay models, and monthly basic salary total. */
export const EmployeesStatsGrid: React.FC<EmployeesStatsGridProps> = ({ stats }) => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    <StatCard
      label="إجمالي الموظفين"
      icon={Users}
      value={stats.total}
      note={
        <span className="tabular-nums">
          {stats.zkCount} بالبصمة • {stats.manualCount} بدون بصمة
        </span>
      }
    />
    <StatCard
      label="نظام الراتب الشهري الثابت"
      icon={Wallet}
      value={<>{stats.monthlyCount} <span className="text-xs font-normal text-ink-muted">موظف</span></>}
      note="يُصرف مرتب شهري معتمد"
    />
    <StatCard
      label="نظام اليومية (حسب الأيام)"
      icon={CalendarDays}
      value={<>{stats.dailyCount} <span className="text-xs font-normal text-ink-muted">موظف</span></>}
      note="يُحسب الأجر بالأيام الفعلية"
    />
    <StatCard
      label="إجمالي الرواتب الأساسية الشهرية"
      icon={Fingerprint}
      value={
        <span className="text-success-ink">
          {formatCurrency(stats.totalSalaries)} <span className="text-xs font-normal">د.ل</span>
        </span>
      }
      note="الكتلة الشهرية للمرتبات الثابتة"
    />
  </div>
);
