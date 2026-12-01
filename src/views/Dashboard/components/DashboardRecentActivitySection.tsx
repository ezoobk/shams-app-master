import React from 'react';
import { ChevronLeft, LayoutDashboard, LayoutGrid, Search, Table as TableIcon, X } from 'lucide-react';
import type { RecentActivityItem } from '../types';
import { DashboardActivityCards } from './DashboardActivityCards';
import { DashboardActivityTable } from './DashboardActivityTable';

export interface DashboardRecentActivitySectionProps {
  totalFilteredCount: number;
  displayedActivities: RecentActivityItem[];
  displayLimit: number;
  viewMode: 'table' | 'cards';
  searchQuery: string;
  selectedCategory: string;
  onSearchChange: (q: string) => void;
  onCategoryChange: (category: string) => void;
  onSetViewMode: (mode: 'table' | 'cards') => void;
  onResetFilters: () => void;
  onNavigate: (activity: RecentActivityItem) => void;
  onLoadMore: () => void;
}

export const DashboardRecentActivitySection: React.FC<DashboardRecentActivitySectionProps> = ({
  totalFilteredCount,
  displayedActivities,
  displayLimit,
  viewMode,
  searchQuery,
  selectedCategory,
  onSearchChange,
  onCategoryChange,
  onSetViewMode,
  onResetFilters,
  onNavigate,
  onLoadMore,
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Section Header with Controls */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center">
            <LayoutDashboard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-slate-800 text-base flex items-center gap-2">
              أحدث السجلات والملفات المنشأة
              <span className="text-xs font-semibold bg-slate-200/80 text-slate-700 px-2.5 py-0.5 rounded-full">
                {totalFilteredCount} سجل
              </span>
            </h2>
            <p className="text-xs text-slate-500">سجل النشاطات والملفات المنشأة مؤخراً في كافة أقسام النظام</p>
          </div>
        </div>

        {/* Action Bar: Search, Category Filter, View Mode Toggle */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="بحث بالرقم أو البيان..."
              className="text-xs ps-9 pe-7 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent w-44 md:w-52"
            />
            {searchQuery && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="text-xs py-1.5 px-2.5 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">كل الأقسام</option>
            <option value="invoices">فواتير مبيعات</option>
            <option value="workOrders">أوامر تصنيع</option>
            <option value="purchases">فواتير مشتريات</option>
            <option value="letters">مراسلات</option>
            <option value="shipping">أوامر نقل</option>
            <option value="estimates">تقديرات كلفة</option>
          </select>

          <div className="flex items-center bg-slate-200/80 p-0.5 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => onSetViewMode('table')}
              title="عرض الجدول"
              className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-md text-xs font-bold transition-all ${
                viewMode === 'table'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>جدول</span>
            </button>

            <button
              type="button"
              onClick={() => onSetViewMode('cards')}
              title="عرض البطاقات"
              className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-md text-xs font-bold transition-all ${
                viewMode === 'cards'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>بطاقات</span>
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'table' && (
        <DashboardActivityTable
          activities={displayedActivities}
          searchQuery={searchQuery}
          onNavigate={onNavigate}
          onResetFilters={onResetFilters}
        />
      )}

      {viewMode === 'cards' && (
        <DashboardActivityCards
          activities={displayedActivities}
          searchQuery={searchQuery}
          onNavigate={onNavigate}
          onResetFilters={onResetFilters}
        />
      )}

      {totalFilteredCount > displayLimit && (
        <div className="p-3 bg-slate-50 border-t border-slate-200 text-center">
          <button
            onClick={onLoadMore}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            عرض المزيد من السجلات ({totalFilteredCount - displayLimit} سجل إضافي)
            <ChevronLeft className="w-3.5 h-3.5 rotate-270" />
          </button>
        </div>
      )}
    </div>
  );
};
