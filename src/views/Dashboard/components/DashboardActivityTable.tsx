import React from 'react';
import { Calendar, ChevronLeft, LayoutDashboard } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { formatDashboardDate, getActivityTypeConfig } from '../utils/dashboardMovements';
import type { RecentActivityItem } from '../types';

export interface DashboardActivityTableProps {
  activities: RecentActivityItem[];
  searchQuery: string;
  onNavigate: (activity: RecentActivityItem) => void;
  onResetFilters: () => void;
}

export const DashboardActivityTable: React.FC<DashboardActivityTableProps> = ({
  activities,
  searchQuery,
  onNavigate,
  onResetFilters,
}) => {
  if (activities.length === 0) {
    return <ActivityEmpty searchQuery={searchQuery} onResetFilters={onResetFilters} />;
  }

  return (
    <div className="relative overflow-x-auto">
      <table className="w-full table-fixed text-start text-sm min-w-[44rem]">
        <colgroup>
          <col className="w-[16%]" />
          <col className="w-[30%]" />
          <col className="w-[32%]" />
          <col className="w-[15%]" />
          <col className="w-[7%]" />
        </colgroup>
        <thead>
          <tr className="bg-surface-muted border-b border-border-subtle text-xs text-ink-muted">
            <th className="py-3 px-4 text-start">نوع السجل</th>
            <th className="py-3 px-4 text-start">الرقم الإشاري / المعرف</th>
            <th className="py-3 px-4 text-start">البيان / العميل / الموضوع</th>
            <th className="py-3 px-4 text-start">التاريخ</th>
            <th className="py-3 px-4 text-center">
              <span className="sr-only">فتح</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {activities.map((activity, idx) => {
            const conf = getActivityTypeConfig(activity.type);
            return (
              <tr
                key={`${activity.id}-${idx}`}
                onClick={() => onNavigate(activity)}
                className="hover:bg-surface-muted/60 transition-colors cursor-pointer group"
              >
                <td className="py-3.5 px-4 align-top">
                  <Badge tone={conf.tone} className="max-w-full">
                    <conf.icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{conf.label}</span>
                  </Badge>
                </td>
                <td className="py-3.5 px-4 align-top font-mono font-bold text-xs text-ink [overflow-wrap:anywhere] leading-relaxed">
                  <bdi className="group-hover:text-brand-ink transition-colors">{activity.id}</bdi>
                </td>
                <td className="py-3.5 px-4 align-top [overflow-wrap:anywhere] leading-relaxed">
                  <p className="font-semibold text-ink text-xs md:text-sm">{activity.title}</p>
                  {activity.details && <p className="text-xs text-ink-muted mt-0.5">{activity.details}</p>}
                </td>
                <td className="py-3.5 px-4 align-top text-xs text-ink-muted whitespace-nowrap tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                    {formatDashboardDate(activity.date)}
                  </span>
                </td>
                <td className="py-3.5 px-4 align-middle text-center">
                  <button
                    type="button"
                    aria-label={`فتح ${conf.label} ${activity.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigate(activity);
                    }}
                    className="w-8 h-8 mx-auto rounded-full bg-surface-muted text-ink-muted flex items-center justify-center group-hover:bg-brand-primary group-hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

/** Empty result for the recent-activity list, with a reset button while a search is active. */
export const ActivityEmpty: React.FC<{ searchQuery: string; onResetFilters: () => void }> = ({
  searchQuery,
  onResetFilters,
}) => (
  <EmptyState
    icon={LayoutDashboard}
    title="لا توجد سجلات مطابقة للبحث أو التصفية."
    action={
      searchQuery ? (
        <Button size="sm" variant="secondary" onClick={onResetFilters}>
          إعادة ضبط التصفية
        </Button>
      ) : undefined
    }
  />
);
