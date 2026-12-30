import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Eye, EyeOff, Inbox, Megaphone, Pencil, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useNavigation } from '../../context/NavigationContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useToast } from '../../context/ToastContext';
import {
  MAX_ACTIVE_REQUESTS,
  PURCHASE_REQUEST_LIMITS,
  REQUEST_STATUS_LABELS,
  deadlineText,
  libyaToday,
  type PurchaseRequestInput,
  type PurchaseRequestView,
} from '../../config/purchaseRequests';
import {
  createPurchaseRequest,
  deletePurchaseRequest,
  fetchOwnPurchaseRequests,
  updatePurchaseRequest,
} from '../../api/purchaseRequestApi';
import { PurchaseRequestFormModal } from './PurchaseRequestFormModal';
import { OffersModal } from './OffersModal';
import { notifyOffersSeen } from './useNewOffersCount';

const STATUS_TONE = { open: 'success', frozen: 'warning', awarded: 'brand', closed: 'neutral' } as const;

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const toInput = (r: PurchaseRequestView): PurchaseRequestInput => ({
  item: r.item,
  quantity: r.quantity,
  unit: r.unit,
  city: r.city,
  deadline: r.deadline,
  note: r.note,
  contactName: r.contactName,
  contactPhone: r.contactPhone,
  contactWhatsapp: r.contactWhatsapp,
  contactEmail: r.contactEmail,
});

/** «طلبات الشراء العامة»: what the company wants to buy, published on the landing site. */
export const PublicRequestsView: React.FC = () => {
  const { hasPermission, currentUser } = useAuth();
  const { appSettings } = useSettings();
  const confirm = useConfirm();
  const toast = useToast();
  const [list, setList] = useState<PurchaseRequestView[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<{ mode: 'create' | 'edit'; request?: PurchaseRequestView; initial: PurchaseRequestInput } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [offersFor, setOffersFor] = useState<PurchaseRequestView | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canCreate = hasPermission('publicRequests', 'create');
  const canEdit = hasPermission('publicRequests', 'edit');
  const canDelete = hasPermission('publicRequests', 'delete');

  const load = useCallback(async () => {
    const res = await fetchOwnPurchaseRequests();
    if (res.success && res.data) {
      setList(res.data);
      setLoadError('');
    } else {
      setLoadError(res.error || 'تعذر تحميل الطلبات.');
      setList((prev) => prev ?? []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activeCount = useMemo(() => (list ?? []).filter((r) => r.status === 'open' || r.status === 'frozen').length, [list]);

  const replace = (updated: PurchaseRequestView) => setList((l) => (l ?? []).map((r) => (r.id === updated.id ? updated : r)));

  const openCreate = (from?: { item: string; quantity: number; unit: string }) => {
    setFormError('');
    setForm({
      mode: 'create',
      initial: {
        item: from?.item.slice(0, PURCHASE_REQUEST_LIMITS.item) ?? '',
        quantity: from?.quantity ?? 0,
        unit: from?.unit.slice(0, PURCHASE_REQUEST_LIMITS.unit) ?? '',
        city: (appSettings.address || '').split(/[-،,]/)[0]?.trim().slice(0, 80) ?? '',
        deadline: addDays(libyaToday(), 14),
        note: '',
        contactName: currentUser?.displayName || '',
        contactPhone: (appSettings.phones || '').split(/[،,\n]|\s-\s/)[0]?.trim() ?? '',
        contactWhatsapp: '',
        contactEmail: appSettings.email || '',
      },
    });
  };

  // Arriving from the stock shortages: the form opens once, filled with what is missing.
  const { navParams, clearNavParams } = useNavigation();
  const asked = navParams.purchaseRequest;
  const taken = useRef(false);
  useEffect(() => {
    if (!asked || taken.current || list === null) return;
    taken.current = true;
    clearNavParams();
    if (!canCreate) return;
    if (activeCount >= MAX_ACTIVE_REQUESTS) toast.warning(`عندك ${MAX_ACTIVE_REQUESTS} طلبات ظاهرة، وهو الحد. أغلق أحدها أولاً.`);
    else openCreate(asked);
  });

  const submit = async (value: PurchaseRequestInput) => {
    if (!form) return;
    setSaving(true);
    setFormError('');
    const res =
      form.mode === 'create' ? await createPurchaseRequest(value) : await updatePurchaseRequest(form.request!.id, value);
    setSaving(false);
    if (!res.success || !res.data) {
      setFormError(res.error || 'تعذر الحفظ.');
      return;
    }
    const saved = res.data;
    if (form.mode === 'create') {
      setList((l) => [saved, ...(l ?? [])]);
      toast.success('نُشر الطلب في صفحة «طلبات شراء».');
    } else {
      replace(saved);
      toast.success(saved.isPublic ? 'حُفظ التعديل والطلب ظاهر.' : 'حُفظ التعديل.');
    }
    setForm(null);
  };

  const setPublished = async (r: PurchaseRequestView, publish: boolean) => {
    setBusyId(r.id);
    const res = await updatePurchaseRequest(r.id, toInput(r), publish);
    setBusyId(null);
    if (!res.success || !res.data) {
      toast.error(res.error || 'تعذر الحفظ.');
      return;
    }
    replace(res.data);
    toast.success(publish ? (res.data.isPublic ? 'الطلب ظاهر من جديد.' : 'حُفظ، لكنه ما زال مجمّداً من إدارة المنصة.') : 'جُمّد الطلب واختفى من الموقع.');
  };

  const remove = async (r: PurchaseRequestView) => {
    const ok = await confirm({
      title: 'حذف الطلب',
      message: `سيُحذف طلب «${r.item}» مع ${r.offersCount} عرض وصلت عليه، ولا يمكن استرجاعه. للإخفاء فقط استعمل «تجميد».`,
      confirmLabel: 'حذف نهائي',
      variant: 'danger',
    });
    if (!ok) return;
    setBusyId(r.id);
    const res = await deletePurchaseRequest(r.id);
    setBusyId(null);
    if (!res.success) {
      toast.error(res.error || 'تعذر الحذف.');
      return;
    }
    setList((l) => (l ?? []).filter((x) => x.id !== r.id));
    notifyOffersSeen();
    toast.success('حُذف الطلب.');
  };

  return (
    <PageContainer>
      <PageHeader
        title="طلبات الشراء العامة"
        subtitle={`انشر ما تحتاج شراءه في الموقع التعريفي، فيتواصل معك الموردون أو يرسلون عروضهم هنا. منشور أو مجمّد الآن: ${activeCount} من ${MAX_ACTIVE_REQUESTS}.`}
        icon={Megaphone}
        actions={
          <div className="flex flex-wrap gap-2">
            <a href="?page=requests" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 self-center text-sm font-bold text-brand-ink hover:underline">
              <ExternalLink className="h-4 w-4" aria-hidden /> فتح الصفحة العامة
            </a>
            {canCreate && (
              <Button icon={Plus} onClick={() => openCreate()} disabled={activeCount >= MAX_ACTIVE_REQUESTS}>
                طلب جديد
              </Button>
            )}
          </div>
        }
      />

      {loadError && (
        <p role="alert" className="mb-4 rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">
          {loadError}
        </p>
      )}

      {list === null ? (
        <p className="text-sm text-ink-muted" role="status">
          جارٍ التحميل…
        </p>
      ) : list.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="لا توجد طلبات بعد"
          description="أضف طلب شراء ليظهر للموردين في صفحة «طلبات شراء»."
          action={canCreate ? <Button icon={Plus} onClick={() => openCreate()}>طلب جديد</Button> : undefined}
        />
      ) : (
        <ul className="space-y-3">
          {list.map((r) => {
            const editable = r.status !== 'awarded';
            return (
              <li key={r.id} className="rounded-card border border-border-subtle bg-surface-card p-4 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-ink">{r.item}</h2>
                      <Badge tone={r.adminFrozen ? 'danger' : STATUS_TONE[r.status]}>
                        {r.adminFrozen ? 'مجمّد من إدارة المنصة' : REQUEST_STATUS_LABELS[r.status]}
                      </Badge>
                      {r.isPublic && <Badge tone="info">ظاهر في الموقع</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-ink-muted">
                      <bdi className="tabular-nums">{r.quantity}</bdi> {r.unit}
                      {r.city && <> · {r.city}</>} · آخر موعد <bdi className="tabular-nums">{r.deadline}</bdi>
                      {(r.status === 'open' || r.status === 'frozen') && <> ({deadlineText(r.deadline)})</>}
                    </p>
                  </div>
                  <Button variant={r.newOffersCount > 0 ? 'primary' : 'secondary'} size="sm" icon={Inbox} onClick={() => setOffersFor(r)}>
                    العروض {r.offersCount}
                    {r.newOffersCount > 0 && <span className="ms-1 rounded-full bg-white/25 px-1.5 text-xs">{r.newOffersCount} جديد</span>}
                  </Button>
                </div>

                {r.adminFrozen && (
                  <p className="mt-3 flex items-start gap-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-ink">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>
                      جمّدته إدارة المنصة، ولن يظهر حتى تفكّه هي. السبب: <b>{r.adminFreezeReason}</b>. يمكنك تعديله ثم التواصل مع الدعم.
                    </span>
                  </p>
                )}

                {(canEdit || canDelete) && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-border-subtle pt-3">
                    {canEdit && editable && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={Pencil}
                        onClick={() => {
                          setFormError('');
                          setForm({ mode: 'edit', request: r, initial: toInput(r) });
                        }}
                      >
                        تعديل
                      </Button>
                    )}
                    {canEdit && r.status === 'open' && (
                      <Button size="sm" variant="ghost" icon={EyeOff} loading={busyId === r.id} onClick={() => void setPublished(r, false)}>
                        تجميد (إخفاء)
                      </Button>
                    )}
                    {canEdit && r.status === 'frozen' && (
                      <Button size="sm" variant="soft" icon={Eye} loading={busyId === r.id} disabled={r.adminFrozen} onClick={() => void setPublished(r, true)}>
                        إظهار من جديد
                      </Button>
                    )}
                    {canEdit && r.status === 'closed' && (
                      <span className="self-center text-xs text-ink-muted">انتهى موعده. عدّل آخر موعد لنشره من جديد.</span>
                    )}
                    {canDelete && (
                      <Button size="sm" variant="ghost" icon={Trash2} loading={busyId === r.id} className="ms-auto text-danger-ink" onClick={() => void remove(r)}>
                        حذف
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {form && (
        <PurchaseRequestFormModal
          isOpen
          title={form.mode === 'create' ? 'طلب شراء جديد' : 'تعديل طلب الشراء'}
          submitLabel={form.mode === 'create' ? 'نشر الطلب' : 'حفظ التعديل'}
          initial={form.initial}
          saving={saving}
          error={formError}
          onClose={() => setForm(null)}
          onSubmit={(v) => void submit(v)}
        />
      )}

      {offersFor && (
        <OffersModal
          request={offersFor}
          canDecide={canEdit}
          onChanged={(u) => replace(u)}
          onClose={() => {
            setOffersFor(null);
            void load();
            notifyOffersSeen();
          }}
        />
      )}
    </PageContainer>
  );
};
