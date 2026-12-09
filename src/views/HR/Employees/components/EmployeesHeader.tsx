import React from 'react';
import { CheckCircle2, LayoutGrid, Plus, RefreshCw, Table2, Users } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import { PageHeader } from '../../../../components/ui/PageHeader';
import { Button } from '../../../../components/ui/Button';

interface EmployeesHeaderProps {
  canSync: boolean;
  canCreate: boolean;
  isSyncing: boolean;
  onMatchActive: () => void;
  onSyncEmployees: () => void;
  onCreateNew: () => void;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

const VIEW_MODES = [
  { id: 'table', label: 'عرض كجدول', icon: Table2 },
  { id: 'cards', label: 'عرض كبطاقات', icon: LayoutGrid },
] as const;

/** Page header with ZKTeco sync controls, create button, and Table/Cards view switcher. */
export const EmployeesHeader: React.FC<EmployeesHeaderProps> = ({
  canSync,
  canCreate,
  isSyncing,
  onMatchActive,
  onSyncEmployees,
  onCreateNew,
  viewMode,
  onViewModeChange,
}) => (
  <>
    <PageHeader
      title="دليل وسجلات الموظفين"
      subtitle="إدارة بيانات الموظفين، ربط الورديات، وتحديد أنظمة الرواتب وسعر ساعات العمل الإضافي"
      icon={Users}
    />
    <div className="flex w-full flex-wrap items-center gap-2">
      {canSync && (
        <Button
          variant="secondary"
          icon={CheckCircle2}
          className="flex-1 sm:flex-none"
          onClick={onMatchActive}
          disabled={isSyncing}
          title="مطابقة الموظفين مع جهاز البصمة وحذف الموظفين القدامى غير المسجلين"
        >
          مطابقة مع الجهاز
        </Button>
      )}
      {canSync && (
        <Button
          variant="secondary"
          icon={RefreshCw}
          loading={isSyncing}
          className="flex-1 sm:flex-none"
          onClick={onSyncEmployees}
          title="سحب وتحديث بيانات الموظفين المسجلين في جهاز البصمة"
        >
          {isSyncing ? 'جاري السحب...' : 'سحب الموظفين من الجهاز'}
        </Button>
      )}
      {canCreate && (
        <Button icon={Plus} className="flex-1 sm:flex-none" onClick={onCreateNew}>
          إضافة موظف جديد
        </Button>
      )}
      <div
        role="group"
        aria-label="وضع عرض الموظفين"
        className="ms-auto flex shrink-0 items-center gap-0.5 rounded-control bg-surface-muted p-0.5 print:hidden"
      >
        {VIEW_MODES.map(m => {
          const Icon = m.icon;
          const active = viewMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              aria-label={m.label}
              title={m.label}
              onClick={() => onViewModeChange(m.id)}
              className={`flex h-9 w-9 items-center justify-center rounded-control transition-colors ${
                active ? 'bg-surface-card text-brand-primary shadow-card' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          );
        })}
      </div>
    </div>
  </>
);
