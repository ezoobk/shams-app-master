import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Crown, Search, ShieldCheck, ShieldOff, UserCheck, UserX, Users } from 'lucide-react';
import {
  fetchAdminPlatformUsers,
  setAdminPlatformUserActive,
  type AdminPlatformUserView,
  type AdminTenantSummary,
} from '../../api/superAdminApi';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { TENANT_STATUS_BADGE } from './constants';
import { groupPlatformUsers, type PlatformUserFilter } from './platformUsers';

interface PlatformUsersTabProps {
  /** Companies for the picker (already loaded by the dashboard; no users are fetched until asked). */
  tenants: AdminTenantSummary[];
  /** Opens the company in «إدارة الشركات» (status, plan, units). */
  onOpenTenant: (tenantId: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const FILTERS: Array<{ id: PlatformUserFilter; label: string }> = [
  { id: 'all', label: 'كل المستخدمين' },
  { id: 'active', label: 'النشطون' },
  { id: 'inactive', label: 'الموقوفون' },
  { id: 'admins', label: 'المدراء' },
  { id: 'no2fa', label: 'مدراء بلا تحقق ثنائي' },
];

const formatDate = (iso: string) => (iso ? new Date(iso).toLocaleDateString('ar-LY') : '—');

/** Every company user on the platform, grouped by company: who they are, their role and whether they can sign in. */
const MIN_SEARCH = 2;

export const PlatformUsersTab: React.FC<PlatformUsersTabProps> = ({ tenants, onOpenTenant, onNotify }) => {
  const [tenantId, setTenantId] = useState('');
  const [users, setUsers] = useState<AdminPlatformUserView[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const requestSeq = useRef(0);
  const [target, setTarget] = useState<AdminPlatformUserView | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const suspending = Boolean(target?.isActive);
  const reasonOk = !suspending || reason.trim().length >= 3;

  const openChange = (u: AdminPlatformUserView) => {
    setReason('');
    setTarget(u);
  };
  const submitChange = async () => {
    if (!target || !reasonOk) return;
    setBusy(true);
    const res = await setAdminPlatformUserActive(target.tenantId, target.id, {
      active: !target.isActive,
      reason: reason.trim() || undefined,
    });
    setBusy(false);
    if (!res.success) {
      onNotify(res.error || 'تعذر تغيير حالة المستخدم.', true);
      return;
    }
    onNotify(
      target.isActive
        ? `أُوقف «${target.displayName}» وخرج من جلساته المفتوحة.`
        : `فُعّل «${target.displayName}» ويمكنه تسجيل الدخول من جديد.`
    );
    setTarget(null);
    await load();
  };
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PlatformUserFilter>('all');
  const term = search.trim();
  const hasQuery = Boolean(tenantId) || term.length >= MIN_SEARCH;

  /** Fetches only for a chosen company or a search of 2+ letters; otherwise shows nothing. */
  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    if (!tenantId && term.length < MIN_SEARCH) {
      setUsers([]);
      setLoadError('');
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await fetchAdminPlatformUsers({ search: term.length >= MIN_SEARCH ? term : '', tenantId });
    if (seq !== requestSeq.current) return;
    setLoading(false);
    if (res.success && Array.isArray(res.data)) {
      setUsers(res.data);
      setLoadError('');
    } else {
      setUsers([]);
      setLoadError(res.error || 'تعذر جلب المستخدمين.');
    }
  }, [tenantId, term]);

  useEffect(() => {
    const t = setTimeout(() => void load(), tenantId && term.length < MIN_SEARCH ? 0 : 350);
    return () => clearTimeout(t);
  }, [load, tenantId, term]);
  const [closed, setClosed] = useState<Set<string>>(() => new Set());
  const groups = useMemo(() => groupPlatformUsers(users, '', filter), [users, filter]);
  const shown = groups.reduce((n, g) => n + g.users.length, 0);
  const toggle = (id: string) =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم المستخدم أو الاسم أو الشركة…"
            aria-label="بحث في المستخدمين"
            className="ps-9"
          />
        </div>
        <Select
          value={tenantId}
          onChange={(e) => setTenantId(e.target.value)}
          aria-label="اختيار الشركة"
          className="sm:w-64"
        >
          <option value="">كل الشركات (ابحث للعرض)</option>
          {[...tenants]
            .sort((a, b) => a.name.localeCompare(b.name, 'ar'))
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.activeUsersCount})
              </option>
            ))}
        </Select>
        <Select
          value={filter}
          onChange={(e) => setFilter(e.target.value as PlatformUserFilter)}
          aria-label="تصفية المستخدمين"
          className="sm:w-56"
        >
          {FILTERS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </Select>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => setClosed(new Set())}>
            فتح الكل
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setClosed(new Set(groups.map((g) => g.tenantId)))}>
            طيّ الكل
          </Button>
        </div>
      </Card>

      <p className="text-sm text-ink-muted" role="status">
        {!hasQuery
          ? ''
          : loading
            ? 'جارٍ البحث…'
            : `${shown} مستخدم في ${groups.length} شركة${shown !== users.length ? ` (من أصل ${users.length})` : ''}${
                users.length >= 500 ? ' — تظهر أول 500 نتيجة، ضيّق البحث' : ''
              }`}
      </p>

      {loadError ? (
        <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
          {loadError}
        </p>
      ) : !hasQuery ? (
        <EmptyState
          icon={Search}
          title="ابحث عن مستخدم أو اختر شركة"
          description={`لا يُعرض أي مستخدم قبل البحث. اكتب ${MIN_SEARCH} أحرف على الأقل من الاسم أو اسم الدخول أو الشركة، أو اختر شركة من القائمة.`}
        />
      ) : loading && users.length === 0 ? null : groups.length === 0 ? (
        <EmptyState icon={Users} title="لا يوجد مستخدمون مطابقون" description="غيّر البحث أو التصفية أو الشركة." />
      ) : (
        groups.map((g) => {
          const isOpen = !closed.has(g.tenantId);
          const status = TENANT_STATUS_BADGE[g.tenantStatus] ?? { label: g.tenantStatus, tone: 'neutral' as const };
          const panelId = `tenant-users-${g.tenantId}`;
          return (
            <Card key={g.tenantId} flush className="overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-3">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggle(g.tenantId)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong"
                >
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    aria-hidden
                  />
                  <span className="truncate font-bold text-ink">{g.tenantName}</span>
                  <bdi className="text-xs text-ink-muted">{g.tenantSlug}</bdi>
                  <Badge tone={status.tone}>{status.label}</Badge>
                  <Badge tone="neutral">
                    {g.activeCount} نشط من {g.users.length}
                  </Badge>
                </button>
                <Button variant="secondary" size="sm" onClick={() => onOpenTenant(g.tenantId)}>
                  إدارة الشركة
                </Button>
              </div>
              {isOpen && (
                <div id={panelId} className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-surface-muted text-xs text-ink-muted">
                      <tr>
                        <th className="px-4 py-2 text-start font-bold">المستخدم</th>
                        <th className="px-4 py-2 text-start font-bold">الدور</th>
                        <th className="px-4 py-2 text-start font-bold">الصفحات</th>
                        <th className="px-4 py-2 text-start font-bold">التحقق الثنائي</th>
                        <th className="px-4 py-2 text-start font-bold">الحالة</th>
                        <th className="px-4 py-2 text-start font-bold">أُضيف في</th>
                        <th className="px-4 py-2 text-start font-bold"><span className="sr-only">إجراء</span></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {g.users.map((u) => (
                        <tr key={u.id} className={u.isActive ? '' : 'text-ink-muted'}>
                          <td className="px-4 py-2">
                            <div className="flex items-center gap-1.5 font-bold text-ink">
                              {u.displayName}
                              {u.isOwner && <Crown className="h-3.5 w-3.5 text-warning-ink" aria-label="مالك الشركة" />}
                            </div>
                            <bdi className="text-xs text-ink-muted">{u.username}</bdi>
                            {u.jobTitle && <span className="text-xs text-ink-muted"> · {u.jobTitle}</span>}
                          </td>
                          <td className="px-4 py-2">
                            <Badge tone={u.role === 'admin' ? 'brand' : 'neutral'}>
                              {u.isOwner ? 'مالك' : u.role === 'admin' ? 'مدير' : 'مستخدم'}
                            </Badge>
                          </td>
                          <td className="px-4 py-2">{u.role === 'admin' ? 'كل الصفحات' : `${u.pagesCount} صفحة`}</td>
                          <td className="px-4 py-2">
                            {u.twoFactorEnabled ? (
                              <span className="inline-flex items-center gap-1 text-success-ink">
                                <ShieldCheck className="h-4 w-4" aria-hidden /> مفعّل
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-ink-muted">
                                <ShieldOff className="h-4 w-4" aria-hidden /> غير مفعّل
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2">
                            <Badge tone={u.isActive ? 'success' : 'neutral'}>{u.isActive ? 'نشط' : 'موقوف'}</Badge>
                          </td>
                          <td className="px-4 py-2 text-xs">{formatDate(u.createdAt)}</td>
                          <td className="px-4 py-2 text-end">
                            {u.isOwner ? (
                              <span className="text-xs text-ink-muted" title="لإيقاف الشركة كلها استعمل «تجميد» في إدارة الشركات">
                                —
                              </span>
                            ) : (
                              <Button
                                variant={u.isActive ? 'ghost' : 'soft'}
                                size="sm"
                                icon={u.isActive ? UserX : UserCheck}
                                onClick={() => openChange(u)}
                                aria-label={`${u.isActive ? 'إيقاف' : 'تفعيل'} ${u.displayName}`}
                              >
                                {u.isActive ? 'إيقاف' : 'تفعيل'}
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          );
        })
      )}
      <Modal
        isOpen={target !== null}
        onClose={() => !busy && setTarget(null)}
        role="alertdialog"
        size="md"
        title={target ? `${suspending ? 'إيقاف' : 'تفعيل'} «${target.displayName}»` : ''}
        description={target ? `${target.tenantName} · ${target.username}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setTarget(null)} disabled={busy}>
              إلغاء
            </Button>
            <Button
              variant={suspending ? 'danger' : 'primary'}
              icon={suspending ? UserX : UserCheck}
              loading={busy}
              disabled={!reasonOk}
              onClick={() => void submitChange()}
            >
              {suspending ? 'إيقاف المستخدم' : 'تفعيل المستخدم'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          {suspending ? (
            <ul className="list-disc space-y-1 ps-5 text-ink">
              <li>يخرج فوراً من كل الأجهزة المفتوح عليها، خلال ثوانٍ.</li>
              <li>لا يستطيع تسجيل الدخول حتى يُعاد تفعيله.</li>
              <li>بياناته وما سجّله في الشركة يبقى كما هو.</li>
            </ul>
          ) : (
            <p className="text-ink">يستطيع تسجيل الدخول من جديد بنفس كلمة المرور وصلاحياته السابقة.</p>
          )}
          <Field
            label={suspending ? 'سبب الإيقاف' : 'ملاحظة (اختيارية)'}
            required={suspending}
            hint="يُحفظ في سجل التدقيق مع اسمك ووقت التغيير."
          >
            {(ids) => (
              <Textarea
                id={ids.id}
                aria-describedby={ids.describedBy}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                maxLength={500}
              />
            )}
          </Field>
        </div>
      </Modal>
    </div>
  );
};
