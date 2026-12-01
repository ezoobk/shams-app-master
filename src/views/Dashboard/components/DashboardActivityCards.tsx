import React from 'react';
import { Calendar, ChevronLeft, LayoutDashboard } from 'lucide-react';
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
  return (
    <div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 p-3 sm:p-5 bg-slate-50/50">
        {activities.map((activity, idx) => {
          const conf = getActivityTypeConfig(activity.type);
          const IconComponent = conf.icon;
          return (
            <div
              key={`${activity.id}-${idx}`}
              onClick={() => onNavigate(activity)}
              className="bg-white rounded-xl border border-slate-200 hover:border-indigo-400 hover:shadow-lg p-4 transition-all duration-200 cursor-pointer flex flex-col justify-between group relative overflow-hidden"
            >
              <div className={`absolute top-0 right-0 left-0 h-1 bg-gradient-to-r ${conf.gradientBar}`} />

              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${conf.badgeClass}`}
                  >
                    <IconComponent className="w-3.5 h-3.5 shrink-0" />
                    <span>{conf.label}</span>
                  </span>

                  <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    {formatDashboardDate(activity.date)}
                  </span>
                </div>

                <div className="font-mono text-xs font-bold text-slate-900 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 break-words break-all [overflow-wrap:anywhere] leading-relaxed group-hover:bg-indigo-50/50 group-hover:border-indigo-200 transition-colors">
                  {activity.id}
                </div>

                <div className="mt-3">
                  <div className="text-[11px] text-slate-400 font-medium mb-0.5">البيان / العميل:</div>
                  <div className="text-sm font-bold text-slate-800 break-words break-all [overflow-wrap:anywhere] leading-snug line-clamp-2 group-hover:text-indigo-600 transition-colors">
                    {activity.title}
                  </div>
                </div>

                {activity.details && (
                  <div className="mt-2.5 pt-2 border-t border-slate-100 text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"></span>
                    <span className="truncate">{activity.details}</span>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-indigo-600 group-hover:text-indigo-700">
                <span>فتح السجل</span>
                <ChevronLeft className="w-4 h-4 -translate-x-0 group-hover:-translate-x-1 transition-transform" />
              </div>
            </div>
          );
        })}
      </div>

      {activities.length === 0 && (
        <div className="py-16 text-center text-slate-400">
          <LayoutDashboard className="w-10 h-10 mx-auto mb-2 text-slate-300" />
          <p className="font-bold text-sm">لا توجد سجلات مطابقة للبحث أو التصفية.</p>
          {searchQuery && (
            <button
              onClick={onResetFilters}
              className="mt-2 text-xs text-indigo-600 font-bold hover:underline"
            >
              إعادة ضبط التصفية
            </button>
          )}
        </div>
      )}
    </div>
  );
};
