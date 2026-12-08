import React from 'react';
import { ChevronDown, LayoutDashboard, LayoutGrid, Search, Table as TableIcon } from 'lucide-react';
import { Card, CardHeader } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input, Select } from '../../../components/ui/Field';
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
    <Card as="section" flush>
      <CardHeader
        divided
        icon={LayoutDashboard}
        title={
          <span className="flex flex-wrap items-center gap-2">
            أحدث السجلات
            <Badge>{totalFilteredCount} سجل</Badge>
          </span>
        }
        description="الملفات والنشاطات المنشأة مؤخراً في كل أقسام النظام"
        actions={
          <>
            <div className="relative">
              <Search className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="بحث بالرقم أو البيان…"
                aria-label="بحث في أحدث السجلات"
                className="ps-9 w-48 md:w-56"
              />
            </div>
            <Select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              aria-label="تصفية حسب القسم"
              className="w-auto"
            >
              <option value="all">كل الأقسام</option>
              <option value="invoices">فواتير مبيعات</option>
              <option value="workOrders">أوامر تصنيع</option>
              <option value="purchases">فواتير مشتريات</option>
              <option value="letters">مراسلات</option>
              <option value="shipping">أوامر نقل</option>
              <option value="estimates">تقديرات كلفة</option>
            </Select>
            <div role="group" aria-label="طريقة العرض" className="flex items-center p-0.5 rounded-control bg-surface-muted">
              {(
                [
                  ['table', TableIcon, 'جدول'],
                  ['cards', LayoutGrid, 'بطاقات'],
                ] as const
              ).map(([mode, Icon, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={viewMode === mode}
                  onClick={() => onSetViewMode(mode)}
                  className={`h-9 px-3 flex items-center gap-1.5 rounded-[calc(var(--radius-control)-2px)] text-xs font-semibold transition-colors ${
                    viewMode === mode ? 'bg-surface-card text-ink shadow-card' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </>
        }
      />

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
        <div className="p-3 bg-surface-app border-t border-border-subtle text-center">
          <Button variant="ghost" size="sm" iconEnd={ChevronDown} onClick={onLoadMore}>
            عرض المزيد ({totalFilteredCount - displayLimit} سجل إضافي)
          </Button>
        </div>
      )}
    </Card>
  );
};
