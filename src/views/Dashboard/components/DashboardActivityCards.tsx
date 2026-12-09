import React from 'react';
import { Calendar, ChevronLeft } from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { ActivityEmpty } from './DashboardActivityTable';
import { formatDashboardDate, getActivityTypeConfig } from '../utils/dashboardMovements';
import type { RecentActivityItem } from '../types';

export interface DashboardActivityCardsProps {
  activities: RecentActivityItem[];
  searchQuery: string;
  onNavigate: (activity: RecentActivityItem) => void;
  onResetFilters: () => void;
}

export const DashboardActivityCards: React.FC<DashboardActivityCardsProps> = ({
  activities,
  searchQuery,
  onNavigate,
  onResetFilters,
}) => {
  if (activities.length === 0) {
    return <ActivityEmpty searchQuery={searchQuery} onResetFilters={onResetFilters} />;
  }

  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-3 sm:p-5 bg-surface-app">
      {activities.map((activity, idx) => {
        const conf = getActivityTypeConfig(activity.type);
        return (
          <li key={`${activity.id}-${idx}`}>
            <button
              type="button"
              onClick={() => onNavigate(activity)}
              className="w-full h-full text-start bg-surface-card rounded-card border border-border-subtle shadow-card hover:border-brand-primary p-4 transition-colors flex flex-col justify-between group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
            >
              <span className="block w-full">
                <span className="flex items-center justify-between gap-2 mb-3">
                  <Badge tone={conf.tone}>
                    <conf.icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {conf.label}
                  </Badge>
                  <span className="text-xs text-ink-muted flex items-center gap-1 tabular-nums">
                    <Calendar className="w-3 h-3" aria-hidden="true" />
                    {formatDashboardDate(activity.date)}
                  </span>
                </span>

                <span className="block font-mono text-xs font-bold text-ink bg-surface-muted p-2.5 rounded-control [overflow-wrap:anywhere] leading-relaxed">
                  <bdi>{activity.id}</bdi>
                </span>

                <span className="block mt-3 text-xs text-ink-muted mb-0.5">البيان / العميل:</span>
                <span className="block text-sm font-bold text-ink [overflow-wrap:anywhere] leading-snug line-clamp-2 group-hover:text-brand-ink transition-colors">
                  {activity.title}
                </span>

                {activity.details && (
                  <span className="mt-2.5 pt-2 border-t border-border-subtle text-xs text-ink-muted flex items-center gap-1.5">
                    <span className="truncate">{activity.details}</span>
                  </span>
                )}
              </span>

              <span className="w-full mt-4 pt-3 border-t border-border-subtle flex items-center justify-between text-xs font-bold text-brand-ink">
                فتح السجل
                <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" aria-hidden="true" />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
};
