import React from 'react';
import { Calendar, Grid, List, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import type { AuditDatePreset } from '../types';

const ACTION_FILTER_PILLS = [
  { id: 'all', label: 'الكل' },
  { id: 'create', label: 'إضافة (+)' },
  { id: 'edit', label: 'تعديل' },
  { id: 'delete', label: 'حذف' },
  { id: 'print', label: 'طباعة' },
  { id: 'status_change', label: 'تغيير حالة' },
  { id: 'login', label: 'تسجيل دخول' },
  { id: 'reverted', label: 'تم التراجع عنها ↺' },
] as const;

export interface AuditFiltersBarProps {
  searchQuery: string;
  selectedAction: string;
  selectedUser: string;
  selectedEntity: string;
  dateFilter: AuditDatePreset;
  customStartDate: string;
  customEndDate: string;
  userOptions: Array<{ id: string; name: string }>;
  entityOptions: string[];
  hasActiveFilters: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onSearchChange: (val: string) => void;
  onActionChange: (val: string) => void;
  onUserChange: (val: string) => void;
  onEntityChange: (val: string) => void;
  onDateFilterChange: (val: AuditDatePreset) => void;
  onCustomStartChange: (val: string) => void;
  onCustomEndChange: (val: string) => void;
  onResetFilters: () => void;
}

export const AuditFiltersBar: React.FC<AuditFiltersBarProps> = ({
  searchQuery,
  selectedAction,
  selectedUser,
  selectedEntity,
  dateFilter,
  customStartDate,
  customEndDate,
  userOptions,
  entityOptions,
  hasActiveFilters,
  viewMode,
  onViewModeChange,
  onSearchChange,
  onActionChange,
  onUserChange,
  onEntityChange,
  onDateFilterChange,
  onCustomStartChange,
  onCustomEndChange,
  onResetFilters,
}) => {
  return (
    <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 text-slate-700 font-bold text-sm">
          <SlidersHorizontal className="w-4 h-4 text-blue-600" />
          <span>خيارات التصفية والبحث</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200/80">
            <button
              type="button"
              onClick={() => onViewModeChange('table')}
              className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                viewMode === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'
              }`}
              title="عرض كجدول"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('cards')}
              className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                viewMode === 'cards' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'
              }`}
              title="عرض كبطاقات"
            >
              <Grid className="w-4 h-4" />
            </button>
          </div>
          {hasActiveFilters && (
            <button
              onClick={onResetFilters}
              className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 hover:underline px-2 py-1.5 min-h-[38px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة ضبط الفلاتر</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="بحث بالبيان، الكود، المستخدم..."
            className="w-full pe-3 ps-9 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-sm transition-all"
          />
        </div>

        <select
          value={selectedUser}
          onChange={(e) => onUserChange(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 outline-none text-sm bg-white cursor-pointer font-medium text-slate-700"
        >
          <option value="all">جميع المستخدمين</option>
          {userOptions.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>

        <select
          value={selectedEntity}
          onChange={(e) => onEntityChange(e.target.value)}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 outline-none text-sm bg-white cursor-pointer font-medium text-slate-700"
        >
          <option value="all">جميع الأقسام والموديولات</option>
          {entityOptions.map((entity) => (
            <option key={entity} value={entity}>
              {entity}
            </option>
          ))}
        </select>

        <select
          value={dateFilter}
          onChange={(e) => onDateFilterChange(e.target.value as AuditDatePreset)}
          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 outline-none text-sm bg-white cursor-pointer font-medium text-slate-700"
        >
          <option value="all">كافة الفترات الزمنية</option>
          <option value="today">اليوم فقط</option>
          <option value="week">آخر 7 أيام</option>
          <option value="month">آخر 30 يوماً</option>
          <option value="custom">نطاق زمني مخصص...</option>
        </select>
      </div>

      {dateFilter === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-sm">
          <span className="font-bold text-slate-600 flex items-center gap-1.5 text-xs">
            <Calendar className="w-4 h-4 text-slate-400" /> من تاريخ:
          </span>
          <input
            type="date"
            value={customStartDate}
            onChange={(e) => onCustomStartChange(e.target.value)}
            className="p-2 border border-slate-300 rounded-lg bg-white text-xs font-mono outline-none tabular-nums"
          />
          <span className="font-bold text-slate-600 text-xs">إلى تاريخ:</span>
          <input
            type="date"
            value={customEndDate}
            onChange={(e) => onCustomEndChange(e.target.value)}
            className="p-2 border border-slate-300 rounded-lg bg-white text-xs font-mono outline-none tabular-nums"
          />
        </div>
      )}

      <div className="flex items-center gap-1.5 flex-wrap pt-1">
        <span className="text-xs font-bold text-slate-400 me-1">نوع العملية:</span>
        {ACTION_FILTER_PILLS.map((btn) => (
          <button
            key={btn.id}
            onClick={() => onActionChange(btn.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              selectedAction === btn.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>
    </div>
  );
};
