import React from 'react';
import { Calendar, CalendarDays, Table2, UserSquare2 } from 'lucide-react';
import type { ActiveSubTab } from '../types';
import { PageHeader } from '../../../../components/ui/PageHeader';
import { Input } from '../../../../components/ui/Field';

export interface MonthlyReportHeaderProps {
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  activeSubTab: ActiveSubTab;
  setActiveSubTab: (tab: ActiveSubTab) => void;
}

const SUB_TABS: { id: ActiveSubTab; label: string; icon: typeof Table2 }[] = [
  { id: 'matrix', label: 'الكشف الشهري العام', icon: Table2 },
  { id: 'timecard', label: 'بطاقة الموظف الفردية', icon: UserSquare2 },
];

export const MonthlyReportHeader: React.FC<MonthlyReportHeaderProps> = ({
  selectedMonth,
  setSelectedMonth,
  activeSubTab,
  setActiveSubTab,
}) => (
  <div className="space-y-3">
    <PageHeader
      title="التقارير الشهرية وبطاقات الحضور"
      subtitle="كشوفات الحضور الشهرية الإجمالية وبطاقة الحضور والانصراف الفردية لكل موظف"
      icon={Calendar}
    />

    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-muted">
          <CalendarDays className="h-4 w-4" aria-hidden />
          الشهر
        </span>
        <Input
          type="month"
          value={selectedMonth}
          onChange={e => setSelectedMonth(e.target.value)}
          className="w-44 font-mono font-bold"
        />
      </label>

      <div
        role="group"
        aria-label="نوع التقرير"
        className="flex w-full items-center gap-0.5 rounded-control bg-surface-muted p-0.5 sm:ms-auto sm:w-auto"
      >
        {SUB_TABS.map(({ id, label, icon: Icon }) => {
          const active = activeSubTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveSubTab(id)}
              className={`flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-control px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong sm:flex-none ${
                active ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  </div>
);
