import React from 'react';
import { Calendar, LayoutGrid, List, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { Field, Input, Select } from '../../../../components/ui/Field';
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

const VIEW_OPTIONS = [
  { mode: 'table', label: 'عرض كجدول', icon: List },
  { mode: 'cards', label: 'عرض كبطاقات', icon: LayoutGrid },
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
    <Card className="space-y-4 !p-4 sm:!p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-ink">
          <SlidersHorizontal className="h-4 w-4 text-brand-ink" aria-hidden />
          <span>خيارات التصفية والبحث</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" icon={RotateCcw} onClick={onResetFilters}>
              إعادة ضبط الفلاتر
            </Button>
          )}
          <div
            role="group"
            aria-label="طريقة العرض"
            className="flex items-center gap-0.5 rounded-control bg-surface-muted p-0.5"
          >
            {VIEW_OPTIONS.map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                aria-label={label}
                title={label}
                onClick={() => onViewModeChange(mode)}
                className={`flex h-9 w-9 items-center justify-center rounded-control transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong ${
                  viewMode === mode ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="بحث بالبيان، الكود، المستخدم..."
            aria-label="بحث في السجل"
            className="ps-9"
          />
        </div>

        <Select value={selectedUser} onChange={(e) => onUserChange(e.target.value)} aria-label="المستخدم">
          <option value="all">جميع المستخدمين</option>
          {userOptions.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>

        <Select value={selectedEntity} onChange={(e) => onEntityChange(e.target.value)} aria-label="القسم">
          <option value="all">جميع الأقسام والموديولات</option>
          {entityOptions.map((entity) => (
            <option key={entity} value={entity}>
              {entity}
            </option>
          ))}
        </Select>

        <Select
          value={dateFilter}
          onChange={(e) => onDateFilterChange(e.target.value as AuditDatePreset)}
          aria-label="الفترة الزمنية"
        >
          <option value="all">كافة الفترات الزمنية</option>
          <option value="today">اليوم فقط</option>
          <option value="week">آخر 7 أيام</option>
          <option value="month">آخر 30 يوماً</option>
          <option value="custom">نطاق زمني مخصص...</option>
        </Select>
      </div>

      {dateFilter === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 rounded-control bg-surface-muted p-3">
          <Calendar className="mb-2.5 h-4 w-4 text-ink-muted" aria-hidden />
          <Field label="من تاريخ" className="w-full sm:w-44">
            {({ id }) => (
              <Input
                id={id}
                type="date"
                value={customStartDate}
                onChange={(e) => onCustomStartChange(e.target.value)}
                className="font-mono"
              />
            )}
          </Field>
          <Field label="إلى تاريخ" className="w-full sm:w-44">
            {({ id }) => (
              <Input
                id={id}
                type="date"
                value={customEndDate}
                onChange={(e) => onCustomEndChange(e.target.value)}
                className="font-mono"
              />
            )}
          </Field>
        </div>
      )}

      <div
        className="flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-3"
        role="group"
        aria-label="نوع العملية"
      >
        <span className="me-1 text-xs font-semibold text-ink-muted">نوع العملية:</span>
        {ACTION_FILTER_PILLS.map((btn) => {
          const active = selectedAction === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              aria-pressed={active}
              onClick={() => onActionChange(btn.id)}
              className={`min-h-9 rounded-control px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong ${
                active ? 'bg-brand-primary text-white shadow-card' : 'bg-surface-muted text-ink-muted hover:text-ink'
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>
    </Card>
  );
};
