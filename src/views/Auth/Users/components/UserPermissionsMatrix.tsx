import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, KeyRound, Wand2 } from 'lucide-react';
import { ACTION_LABELS, PAGE_PERMISSIONS } from '../../../../context/AuthContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import {
  ROLE_TEMPLATES,
  grantedCount,
  permissionSections,
  templatePermissions,
} from '../../../../config/userRoleTemplates';

interface UserPermissionsMatrixProps {
  role: 'admin' | 'user';
  permissions: Record<string, string[]>;
  onToggleAction: (pageId: string, action: string) => void;
  onToggleAllPageActions: (pageId: string, enableAll: boolean) => void;
  /** Replaces every permission at once (a ready role, or clearing all). */
  onSetPermissions: (permissions: Record<string, string[]>) => void;
}

/** Dashboard actions shown in two sub-groups. */
const DASHBOARD_GROUPS = [
  {
    title: 'بطاقات المعلومات',
    actions: [
      'view',
      'view_stats',
      'view_invoices_summary',
      'view_purchases_summary',
      'view_wo_movements',
      'view_hr_card',
      'view_recent_activity',
    ],
  },
  {
    title: 'أزرار الاختصارات',
    actions: ['qa_estimates', 'qa_final_invoices', 'qa_work_orders', 'qa_shipping', 'qa_letters', 'view_hr_shortcuts'],
  },
];

const PermChip: React.FC<{ label: string; selected: boolean; onToggle: () => void }> = ({ label, selected, onToggle }) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onToggle}
    className={`flex min-h-8 items-center gap-1.5 rounded-control border px-2.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong ${
      selected
        ? 'border-brand-primary bg-brand-primary text-white'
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

/**
 * Page permissions, compact: pages grouped by section and collapsed, each showing how many of its actions
 * are granted; a ready role fills everything in one click and can then be adjusted.
 */
export const UserPermissionsMatrix: React.FC<UserPermissionsMatrixProps> = ({
  role,
  permissions,
  onToggleAction,
  onToggleAllPageActions,
  onSetPermissions,
}) => {
  const confirm = useConfirm();
  const isAdmin = role === 'admin';
  const sections = useMemo(() => permissionSections(), []);
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const toggleOpen = (pageId: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(pageId)) next.delete(pageId);
      else next.add(pageId);
      return next;
    });
  const allPages = sections.flatMap((s) => s.pages);
  const pagesWithAccess = allPages.filter((p) => grantedCount(p, permissions).granted > 0).length;
  const hasAny = pagesWithAccess > 0;

  const applyTemplate = async (id: string) => {
    const t = ROLE_TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    if (
      hasAny &&
      !(await confirm({
        title: `تطبيق دور «${t.label}»`,
        message: `ستُستبدل الصلاحيات المحددة الآن بصلاحيات دور «${t.label}» (${t.description}). يمكنك تعديلها بعد ذلك صفحة صفحة.`,
        confirmLabel: 'تطبيق',
        variant: 'primary',
      }))
    )
      return;
    onSetPermissions(templatePermissions(id));
  };

  const header = (
    <h4 id="user-perms-title" className="mb-3 flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
      <KeyRound className="h-4 w-4 shrink-0 text-brand-ink" aria-hidden />
      صلاحيات الصفحات والإجراءات
      {!isAdmin && (
        <Badge tone={hasAny ? 'brand' : 'neutral'}>
          {hasAny ? `يصل إلى ${pagesWithAccess} من ${allPages.length} صفحة` : 'لا صلاحيات بعد'}
        </Badge>
      )}
    </h4>
  );

  if (isAdmin) {
    return (
      <section className="mt-6 mb-6" aria-labelledby="user-perms-title">
        {header}
        <p className="rounded-control border border-border-subtle bg-surface-muted p-3 text-sm text-ink-muted">
          المدير يملك كل الصلاحيات تلقائياً، فلا حاجة لاختيارها. لتحديد صلاحيات بعينها اختر الدور «مستخدم».
        </p>
      </section>
    );
  }

  const chipsFor = (pageId: string, actions: string[]) => {
    const mine = permissions[pageId] || [];
    return actions
      .filter((a) => PAGE_PERMISSIONS[pageId]?.actions.includes(a))
      .map((action) => (
        <PermChip
          key={action}
          label={ACTION_LABELS[action] || action}
          selected={mine.includes(action)}
          onToggle={() => onToggleAction(pageId, action)}
        />
      ));
  };

  return (
    <section className="mt-6 mb-6" aria-labelledby="user-perms-title">
      {header}

      <div className="mb-3 rounded-control border border-border-subtle bg-surface-muted p-3">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink">
          <Wand2 className="h-3.5 w-3.5 text-brand-ink" aria-hidden />
          ابدأ من دور جاهز ثم عدّل ما تريد:
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ROLE_TEMPLATES.map((t) => (
            <Button key={t.id} variant="secondary" size="sm" title={t.description} onClick={() => void applyTemplate(t.id)}>
              {t.label}
            </Button>
          ))}
          {hasAny && (
            <Button variant="ghost" size="sm" onClick={() => onSetPermissions({})}>
              إلغاء كل الصلاحيات
            </Button>
          )}
        </div>
      </div>

      <div className="mb-2 flex justify-end gap-1">
        <Button variant="ghost" size="sm" onClick={() => setOpen(new Set(allPages))}>
          فتح الكل
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setOpen(new Set())}>
          طيّ الكل
        </Button>
      </div>

      <div className="space-y-3">
        {sections.map((section) => (
          <div key={section.id}>
            <div className="mb-1 px-1 text-xs font-black text-ink-muted">{section.label}</div>
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-control border border-border-subtle bg-surface-card">
              {section.pages.map((pageId) => {
                const config = PAGE_PERMISSIONS[pageId];
                const { granted, total } = grantedCount(pageId, permissions);
                const isOpen = open.has(pageId);
                const all = granted === total && total > 0;
                const panelId = `perm-panel-${pageId}`;
                return (
                  <li key={pageId}>
                    <div className={`flex items-center gap-2 px-3 py-2 ${granted > 0 ? 'bg-brand-soft/30' : ''}`}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggleOpen(pageId)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong rounded"
                      >
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
                          aria-hidden
                        />
                        <span className="truncate font-bold text-ink">{config.label}</span>
                        <Badge tone={granted === 0 ? 'neutral' : all ? 'success' : 'brand'} className="shrink-0">
                          {granted === 0 ? 'بلا وصول' : all ? 'كامل' : `${granted} من ${total}`}
                        </Badge>
                      </button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="shrink-0"
                        onClick={() => onToggleAllPageActions(pageId, !all)}
                      >
                        {all ? 'إلغاء الكل' : 'الكل'}
                      </Button>
                    </div>
                    {isOpen && (
                      <div id={panelId} className="border-t border-border-subtle px-3 py-3">
                        {pageId === 'dashboard' ? (
                          <div className="space-y-3">
                            {DASHBOARD_GROUPS.map((g) => (
                              <div key={g.title}>
                                <div className="mb-1.5 text-xs font-bold text-ink-muted">{g.title}</div>
                                <div className="flex flex-wrap gap-1.5">{chipsFor(pageId, g.actions)}</div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">{chipsFor(pageId, config.actions)}</div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
};
