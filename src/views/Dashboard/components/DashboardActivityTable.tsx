import React from 'react';
import { Calendar, ChevronLeft, LayoutDashboard } from 'lucide-react';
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
  return (
    <div className="w-full overflow-hidden">
      <table className="w-full table-fixed text-start text-sm border-collapse">
        <colgroup>
          <col className="w-[16%]" />
          <col className="w-[32%]" />
          <col className="w-[32%]" />
          <col className="w-[14%]" />
          <col className="w-[6%]" />
        </colgroup>
        <thead>
          <tr className="bg-slate-50/90 border-b border-slate-200 text-xs font-bold text-slate-500">
            <th className="py-3 px-4 text-start">نوع السجل</th>
            <th className="py-3 px-4 text-start">الرقم الإشاري / المعرف</th>
            <th className="py-3 px-4 text-start">البيان / العميل / الموضوع</th>
            <th className="py-3 px-4 text-start">التاريخ</th>
            <th className="py-3 px-4 text-center">فتح</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {activities.map((activity, idx) => {
            const conf = getActivityTypeConfig(activity.type);
            const IconComponent = conf.icon;
            return (
              <tr
                key={`${activity.id}-${idx}`}
                onClick={() => onNavigate(activity)}
                className="hover:bg-indigo-50/40 transition-colors duration-150 cursor-pointer group"
              >
                <td className="py-3.5 px-4 align-top">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${conf.badgeClass}`}
                  >
                    <IconComponent className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{conf.label}</span>
                  </span>
                </td>

                <td className="py-3.5 px-4 align-top font-mono font-bold text-xs text-slate-900 break-words break-all [overflow-wrap:anywhere] leading-relaxed">
                  <span className="group-hover:text-indigo-600 transition-colors">{activity.id}</span>
                </td>

                <td className="py-3.5 px-4 align-top text-slate-700 break-words break-all [overflow-wrap:anywhere] leading-relaxed">
                  <div className="font-semibold text-slate-800 text-xs md:text-sm">{activity.title}</div>
                  {activity.details && (
                    <div className="text-[11px] text-slate-400 mt-0.5 font-medium">{activity.details}</div>
                  )}
                </td>

                <td className="py-3.5 px-4 align-top text-xs text-slate-500 font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 bg-slate-50 px-2 py-1 rounded border border-slate-200/60">
                    <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                    {formatDashboardDate(activity.date)}
                  </span>
                </td>

                <td className="py-3.5 px-4 align-middle text-center">
                  <div className="w-7 h-7 mx-auto rounded-full bg-slate-100 text-slate-400 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-all shadow-sm">
                    <ChevronLeft className="w-4 h-4 -translate-x-0 group-hover:-translate-x-0.5 transition-transform" />
                  </div>
                </td>
              </tr>
            );
          })}

          {activities.length === 0 && (
            <tr>
              <td colSpan={5} className="py-12 text-center text-slate-400">
                <LayoutDashboard className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="font-bold text-sm">لا توجد سجلات مطابقة للبحث أو التصفية.</p>
                {searchQuery && (
                  <button
                    onClick={onResetFilters}
                    className="mt-2 text-xs text-indigo-600 font-bold hover:underline"
                  >
                    إعادة ضبط التصفية
                  </button>
                )}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
