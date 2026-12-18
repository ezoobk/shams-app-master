import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Megaphone, Search, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import type { AdminTenantSummary } from '../../api/superAdminApi';
import {
  deleteAdminPurchaseRequest,
  fetchAdminPurchaseRequests,
  setAdminPurchaseRequestFrozen,
} from '../../api/purchaseRequestApi';
import { REQUEST_STATUS_LABELS, libyaToday, type AdminPurchaseRequestView } from '../../config/purchaseRequests';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Pagination';
import { pageSlice } from '../../components/ui/pageWindow';

interface Props {
  tenants: AdminTenantSummary[];
  onNotify: (msg: string, isError?: boolean) => void;
}

type Action = { kind: 'freeze' | 'unfreeze' | 'delete'; request: AdminPurchaseRequestView };

const PAGE_SIZE = 20;

/** Every company's public purchase request: freeze (with a reason the company sees), unfreeze or delete. */
export const PurchaseRequestsAdminTab: React.FC<Props> = ({ tenants, onNotify }) => {
  const [search, setSearch] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [list, setList] = useState<AdminPurchaseRequestView[] | null>(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async (q: { search: string; tenantId: string }) => {
    const id = ++seq.current;
    const res = await fetchAdminPurchaseRequests(q);
    if (id !== seq.current) return;
    if (res.success && res.data) {
      setList(res.data);
      setError('');
    } else {
      setList((prev) => prev ?? []);
      setError(res.error || 'تعذر تحميل الطلبات.');
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setPage(1);
      void load({ search, tenantId });
    }, 300);
    return () => window.clearTimeout(t);
  }, [search, tenantId, load]);

  const needsReason = action?.kind !== 'unfreeze';
  const reasonOk = !needsReason || reason.trim().length >= 3;

  const run = async () => {
    if (!action || !reasonOk) return;
    setBusy(true);
    const res =
      action.kind === 'delete'
        ? await deleteAdminPurchaseRequest(action.request.id, reason.trim())
        : await setAdminPurchaseRequestFrozen(action.request.id, action.kind === 'freeze', reason.trim());
    setBusy(false);
    if (!res.success) {
      onNotify(res.error || 'تعذر الحفظ.', true);
      return;
    }
    onNotify(
      action.kind === 'delete' ? 'حُذف الطلب.' : action.kind === 'freeze' ? 'جُمّد الطلب واختفى من الموقع.' : 'فُكّ تجميد الطلب.'
    );
    setAction(null);
    void load({ search, tenantId });
  };

  const today = libyaToday();
  const { pageItems, totalPages, page: current, from, to } = pageSlice(list ?? [], page, PAGE_SIZE);

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالصنف أو المدينة أو الشركة…"
              aria-label="بحث في طلبات الشراء"
              className="ps-9"
            />
          </div>
          <Select value={tenantId} onChange={(e) => setTenantId(e.target.value)} aria-label="الشركة" className="sm:w-64">
            <option value="">كل الشركات</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.slug})
              </option>
            ))}
          </Select>
          <a href="?page=requests" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 self-center text-sm font-bold text-brand-ink hover:underline">
            <ExternalLink className="h-4 w-4" aria-hidden /> الصفحة العامة
          </a>
        </div>
      </Card>

      {error && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">
          {error}
        </p>
      )}

      {list === null ? (
        <p className="text-sm text-ink-muted" role="status">
          جارٍ التحميل…
        </p>
      ) : list.length === 0 ? (
        <EmptyState icon={Megaphone} title="لا توجد طلبات شراء" description="تظهر هنا طلبات الشركات المنشورة في صفحة «طلبات شراء»." />
      ) : (
        <Card>
          <p className="mb-3 text-xs text-ink-muted">
            <bdi className="tabular-nums">
              {from}–{to}
            </bdi>{' '}
            من <bdi className="tabular-nums">{list.length}</bdi> طلب
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-start text-xs text-ink-muted">
                <tr className="border-b border-border-subtle">
                  <th className="px-2 py-2 text-start font-medium">الصنف</th>
                  <th className="px-2 py-2 text-start font-medium">الشركة</th>
                  <th className="px-2 py-2 text-start font-medium">آخر موعد</th>
                  <th className="px-2 py-2 text-start font-medium">الحالة</th>
                  <th className="px-2 py-2 text-start font-medium">العروض</th>
                  <th className="px-2 py-2 text-end font-medium">إجراء</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((r) => {
                  const live = r.status === 'open' && !r.adminFrozen && r.deadline >= today;
                  return (
                    <tr key={r.id} className="border-b border-border-subtle last:border-0 align-top">
                      <td className="px-2 py-2">
                        <span className="font-bold text-ink">{r.item}</span>
                        <span className="block text-xs text-ink-muted">
                          <bdi className="tabular-nums">{r.quantity}</bdi> {r.unit}
                          {r.city && <> · {r.city}</>}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        {r.tenantName}
                        <span className="block text-xs text-ink-muted" dir="ltr">
                          {r.tenantSlug}
                        </span>
                      </td>
                      <td className="px-2 py-2 tabular-nums">{r.deadline}</td>
                      <td className="px-2 py-2">
                        <div className="flex flex-wrap gap-1">
                          {r.adminFrozen ? (
                            <Badge tone="danger">مجمّد من الإدارة</Badge>
                          ) : (
                            <Badge tone={live ? 'success' : 'neutral'}>{live ? 'ظاهر' : REQUEST_STATUS_LABELS[r.status]}</Badge>
                          )}
                        </div>
                        {r.adminFrozen && r.adminFreezeReason && <span className="mt-1 block text-xs text-ink-muted">{r.adminFreezeReason}</span>}
                      </td>
                      <td className="px-2 py-2 tabular-nums">{r.offersCount}</td>
                      <td className="px-2 py-2">
                        <div className="flex justify-end gap-1">
                          {r.adminFrozen ? (
                            <Button size="sm" variant="soft" icon={ShieldCheck} onClick={() => { setReason(''); setAction({ kind: 'unfreeze', request: r }); }}>
                              فكّ التجميد
                            </Button>
                          ) : (
                            <Button size="sm" variant="secondary" icon={ShieldAlert} onClick={() => { setReason(''); setAction({ kind: 'freeze', request: r }); }}>
                              تجميد
                            </Button>
                          )}
                          <Button size="sm" variant="ghost" icon={Trash2} aria-label={`حذف ${r.item}`} className="text-danger-ink" onClick={() => { setReason(''); setAction({ kind: 'delete', request: r }); }}>
                            حذف
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination className="mt-4" currentPage={current} totalPages={totalPages} onPageChange={setPage} />
        </Card>
      )}

      {action && (
        <Modal
          isOpen
          onClose={() => !busy && setAction(null)}
          size="sm"
          title={
            action.kind === 'delete' ? 'حذف طلب الشراء' : action.kind === 'freeze' ? 'تجميد طلب الشراء' : 'فكّ تجميد طلب الشراء'
          }
          description={
            action.kind === 'delete'
              ? `سيُحذف «${action.request.item}» لشركة ${action.request.tenantName} مع عروضه، ولا يمكن استرجاعه.`
              : action.kind === 'freeze'
                ? `يختفي «${action.request.item}» من الموقع، ولا تستطيع الشركة إظهاره حتى تفكّ التجميد. ترى الشركة السبب.`
                : `يمكن للشركة بعدها إظهار «${action.request.item}» من جديد.`
          }
          footer={
            <>
              <Button variant="ghost" onClick={() => setAction(null)} disabled={busy}>
                إلغاء
              </Button>
              <Button variant={action.kind === 'unfreeze' ? 'primary' : 'danger'} loading={busy} disabled={!reasonOk} onClick={() => void run()}>
                {action.kind === 'delete' ? 'حذف نهائي' : action.kind === 'freeze' ? 'تجميد' : 'فكّ التجميد'}
              </Button>
            </>
          }
        >
          <Field label={needsReason ? 'السبب (مطلوب)' : 'ملاحظة (اختياري)'} hint={needsReason ? '3 أحرف على الأقل، يُحفظ في سجل الإدارة' : undefined}>
            {(ids) => (
              <Textarea id={ids.id} aria-describedby={ids.describedBy} rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
            )}
          </Field>
        </Modal>
      )}
    </div>
  );
};
