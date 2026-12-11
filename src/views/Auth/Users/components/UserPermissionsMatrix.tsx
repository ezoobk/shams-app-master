import React from 'react';
import { Check, KeyRound, Layers, LayoutDashboard, Zap } from 'lucide-react';
import { ACTION_LABELS, PAGE_PERMISSIONS } from '../../../../context/AuthContext';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';

interface UserPermissionsMatrixProps {
  role: 'admin' | 'user';
  permissions: Record<string, string[]>;
  onToggleAction: (pageId: string, action: string) => void;
  onToggleAllPageActions: (pageId: string, enableAll: boolean) => void;
}

const DASHBOARD_INFO_ACTIONS = [
  'view',
  'view_stats',
  'view_invoices_summary',
  'view_purchases_summary',
  'view_wo_movements',
  'view_hr_card',
  'view_recent_activity',
];

const DASHBOARD_SHORTCUT_ACTIONS = [
  'qa_estimates',
  'qa_final_invoices',
  'qa_work_orders',
  'qa_shipping',
  'qa_letters',
  'view_hr_shortcuts',
];

interface PermChipProps {
  label: string;
  selected: boolean;
  locked: boolean;
  onToggle: () => void;
}

/** One permission toggle. Admins see every chip selected and locked. */
const PermChip: React.FC<PermChipProps> = ({ label, selected, locked, onToggle }) => (
  <button
    type="button"
    aria-pressed={selected}
    disabled={locked}
    onClick={onToggle}
    className={`flex min-h-9 items-center gap-1.5 rounded-control border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong ${
      selected
        ? locked
          ? 'cursor-default border-transparent bg-brand-soft text-brand-ink'
          : 'border-brand-primary bg-brand-primary text-white'
        : 'border-border-strong bg-surface-card text-ink-muted hover:text-ink'
    }`}
  >
    <span
      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
        selected ? 'border-transparent' : 'border-border-strong'
      }`}
      aria-hidden
    >
      {selected && <Check className="h-2.5 w-2.5" />}
    </span>
    {label}
  </button>
);

const groupBox = (isAdmin: boolean, hasAny: boolean) =>
  `rounded-control border p-4 transition-colors ${
    isAdmin
      ? 'border-border-subtle bg-surface-muted'
      : hasAny
        ? 'border-brand-primary/40 bg-brand-soft/30'
        : 'border-border-subtle bg-surface-card'
  }`;

/** Granular mobile-friendly permission toggles for Dashboard cards/shortcuts and every application module. */
export const UserPermissionsMatrix: React.FC<UserPermissionsMatrixProps> = ({
  role,
  permissions,
  onToggleAction,
  onToggleAllPageActions,
}) => {
  const isAdmin = role === 'admin';

  const chips = (pageId: string, actions: string[], activeActions: string[]) =>
    actions.map((action) => (
      <PermChip
        key={action}
        label={ACTION_LABELS[action] || action}
        selected={isAdmin || activeActions.includes(action)}
        locked={isAdmin}
        onToggle={() => onToggleAction(pageId, action)}
      />
    ));

  return (
    <section className="mt-6 mb-6" aria-labelledby="user-perms-title">
      <h4 id="user-perms-title" className="mb-3 flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
        <KeyRound className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden />
        صلاحيات الصفحات والإجراءات
        {isAdmin && <Badge tone="brand">المدير يملك كافة الصلاحيات تلقائياً</Badge>}
      </h4>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {Object.entries(PAGE_PERMISSIONS).map(([pageId, config]) => {
          const activeActions = permissions[pageId] || [];
          const allSelected = config.actions.length > 0 && config.actions.every((a) => activeActions.includes(a));
          const hasAny = activeActions.length > 0;

          if (pageId === 'dashboard') {
            return (
              <div key={pageId} className={`lg:col-span-2 ${groupBox(isAdmin, hasAny)}`}>
                <div className="mb-4 flex flex-col justify-between gap-3 border-b border-border-subtle pb-3.5 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 items-start gap-3 sm:items-center">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-brand-soft text-brand-ink">
                      <LayoutDashboard className="h-5 w-5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-base font-bold text-ink">
                        {config.label}
                        <Badge tone="brand">تخصيص البطاقات والاختصارات</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        اختر بدقة بطاقات المعلومات والإجماليات وأزرار الاختصارات التي تظهر لهذا المستخدم في لوحة التحكم
                      </p>
                    </div>
                  </div>
                  {!isAdmin && (
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => onToggleAllPageActions(pageId, !allSelected)}
                      className="shrink-0 self-start sm:self-auto"
                    >
                      {allSelected ? 'إلغاء تحديد لوحة التحكم' : 'تحديد كافة بطاقات واختصارات لوحة التحكم'}
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[
                    {
                      title: '1. بطاقات المعلومات والإجماليات المعروضة',
                      icon: Layers,
                      actions: DASHBOARD_INFO_ACTIONS,
                    },
                    { title: '2. أزرار واختصارات الإجراءات السريعة', icon: Zap, actions: DASHBOARD_SHORTCUT_ACTIONS },
                  ].map(({ title, icon: Icon, actions }) => (
                    <div
                      key={title}
                      className="rounded-control border border-border-subtle bg-surface-card p-3.5 sm:p-4"
                    >
                      <div className="mb-3 flex items-center gap-2 border-b border-border-subtle pb-2.5 text-xs font-black text-ink">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-muted text-brand-ink">
                          <Icon className="h-3.5 w-3.5" aria-hidden />
                        </span>
                        {title}
                      </div>
                      <div className="flex flex-wrap gap-2">{chips(pageId, actions, activeActions)}</div>
                    </div>
                  ))}
                </div>
              </div>
            );
          }

          return (
            <div key={pageId} className={groupBox(isAdmin, hasAny)}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2">
                <div className="font-bold text-ink">{config.label}</div>
                {!isAdmin && (
                  <Button variant="ghost" size="sm" onClick={() => onToggleAllPageActions(pageId, !allSelected)}>
                    {allSelected ? 'إلغاء الكل' : 'تحديد الكل'}
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">{chips(pageId, config.actions, activeActions)}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
