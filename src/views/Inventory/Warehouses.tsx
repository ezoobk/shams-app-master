import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Pencil, Plus, Power, Star, Warehouse as WarehouseIcon } from 'lucide-react';
import { createWarehouse, fetchTransfers, updateWarehouse } from '../../api/inventoryApi';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { normalizeMaterialId } from '../../config/compositeMaterials';
import { activeWarehouses, formatQty, type StockTransfer, type Warehouse } from '../../config/inventory';
import { useConfirm } from '../../context/ConfirmContext';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';
import { StockTransferModal } from './StockTransferModal';

/** The company's warehouses and what moved between them. */
export function Warehouses({ canManage, canAdjust }: { canManage: boolean; canAdjust: boolean }) {
  const { state, refresh } = useInventory();
  const { masterMaterials } = useMaterials();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Warehouse | 'new' | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const names = useMemo(() => new Map(masterMaterials.map((m) => [normalizeMaterialId(m.id), m])), [masterMaterials]);
  const warehouses = state?.warehouses ?? [];
  const nameOf = (id: string) => warehouses.find((w) => w.id === id)?.name ?? id;

  // Loaded again whenever stock changes, because `state` is.
  useEffect(() => {
    let current = true;
    void fetchTransfers().then((res) => {
      if (!current) return;
      if (res.success && res.data) {
        setTransfers(res.data);
        setError(null);
      } else setError(res.error || 'تعذر تحميل التحويلات.');
    });
    return () => {
      current = false;
    };
  }, [state]);

  const run = async (action: Promise<{ success: boolean; error?: string }>, done: string) => {
    setBusy(true);
    const res = await action;
    setBusy(false);
    if (!res.success) {
      toast.error(res.error || 'تعذر الحفظ.');
      return false;
    }
    toast.success(done);
    void refresh();
    return true;
  };

  const saveName = async () => {
    if (!editing || !name.trim() || busy) return;
    const ok = await run(editing === 'new' ? createWarehouse(name.trim()) : updateWarehouse(editing.id, { name: name.trim() }), 'حُفظ المخزن');
    if (ok) setEditing(null);
  };

  const makeMain = async (w: Warehouse) => {
    const ok = await confirm({
      title: 'تغيير المخزن الرئيسي',
      message: `سيصير «${w.name}» هو المخزن المقترح في الفواتير الجديدة، ومنه تُصرف المواد عند تغيير المنتج إلى جاهز. الفواتير السابقة تبقى على مخزنها.`,
      confirmLabel: 'اجعله الرئيسي',
      variant: 'primary',
    });
    if (ok) await run(updateWarehouse(w.id, { isDefault: true }), `المخزن الرئيسي الآن: ${w.name}`);
  };

  const stats = (w: Warehouse) => {
    const held = (state?.items ?? []).filter((i) => i.tracked && (i.byWarehouse[w.id] ?? 0) !== 0);
    return { count: held.length, value: held.reduce((s, i) => s + (i.byWarehouse[w.id] ?? 0) * (i.avgCost ?? 0), 0) };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-muted">
          {activeWarehouses(state).length < 2 ? 'عندك مخزن واحد. أضف مخزناً آخر إذا كنت توزع موادك على أكثر من مكان.' : 'تختار المخزن في كل فاتورة، وتنقل المواد بين المخازن بالتحويل.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {canAdjust && activeWarehouses(state).length > 1 && (
            <Button icon={ArrowLeftRight} onClick={() => setMoving(true)}>
              تحويل بين المخازن
            </Button>
          )}
          {canManage && (
            <Button
              variant="secondary"
              icon={Plus}
              onClick={() => {
                setName('');
                setEditing('new');
              }}
            >
              مخزن جديد
            </Button>
          )}
        </div>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {warehouses.map((w) => {
          const { count, value } = stats(w);
          return (
            <li key={w.id}>
              <Card className="h-full space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <WarehouseIcon className="w-5 h-5 text-brand-primary shrink-0" aria-hidden="true" />
                  <h3 className="font-bold text-ink">{w.name}</h3>
                  {w.isDefault && <Badge tone="brand">الرئيسي</Badge>}
                  {!w.isActive && <Badge tone="neutral">موقوف</Badge>}
                </div>
                <p className="text-sm text-ink-muted">
                  مواد فيه: <span className="font-bold text-ink tabular-nums">{count}</span>
                  {state?.costsVisible && (
                    <>
                      {' · القيمة '}
                      <span className="font-bold text-ink tabular-nums" dir="ltr">
                        {formatCurrency(value)}
                      </span>
                    </>
                  )}
                </p>
                {canManage && (
                  <div className="flex flex-wrap gap-1 -ms-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Pencil}
                      onClick={() => {
                        setName(w.name);
                        setEditing(w);
                      }}
                    >
                      تغيير الاسم
                    </Button>
                    {!w.isDefault && w.isActive && (
                      <Button size="sm" variant="ghost" icon={Star} disabled={busy} onClick={() => void makeMain(w)}>
                        اجعله الرئيسي
                      </Button>
                    )}
                    {!w.isDefault && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={Power}
                        disabled={busy}
                        onClick={() => void run(updateWarehouse(w.id, { isActive: !w.isActive }), w.isActive ? 'توقف المخزن' : 'عاد المخزن')}
                      >
                        {w.isActive ? 'إيقاف' : 'تشغيل'}
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ul>

      {(transfers.length > 0 || error || warehouses.length > 1) && (
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-ink">التحويلات</h3>
          {error ? (
            <div role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
              {error}
            </div>
          ) : transfers.length === 0 ? (
            <EmptyState icon={ArrowLeftRight} title="لا توجد تحويلات بعد" />
          ) : (
            <ul className="divide-y divide-border-subtle border border-border-subtle rounded-card bg-surface-card">
              {transfers.map((t) => (
                <li key={t.id} className="px-4 py-3 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-sm" dir="ltr">
                      {t.id}
                    </span>
                    <span className="font-bold text-sm text-ink">
                      من {nameOf(t.fromId)} إلى {nameOf(t.toId)}
                    </span>
                    <span className="text-xs text-ink-muted ms-auto">
                      <span dir="ltr">{t.date}</span> · {t.createdBy ?? '—'}
                    </span>
                  </div>
                  <p className="text-sm text-ink-muted">
                    {t.lines.map((l, i) => (
                      <span key={l.materialId}>
                        {i > 0 && '، '}
                        {names.get(l.materialId)?.name ?? l.materialId}: <bdi className="tabular-nums">{formatQty(l.qty)}</bdi> {names.get(l.materialId)?.unit}
                      </span>
                    ))}
                    {t.note && ` · ${t.note}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {editing && (
        <Modal
          isOpen
          size="sm"
          onClose={() => setEditing(null)}
          title={editing === 'new' ? 'مخزن جديد' : 'تغيير اسم المخزن'}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                إلغاء
              </Button>
              <Button type="submit" form="warehouse-name" loading={busy} disabled={!name.trim()}>
                حفظ
              </Button>
            </>
          }
        >
          <form
            id="warehouse-name"
            onSubmit={(e) => {
              e.preventDefault();
              void saveName();
            }}
          >
            <Field label="اسم المخزن" required>
              {({ id }) => <Input id={id} data-autofocus maxLength={80} placeholder="مثال: الورشة" value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
          </form>
        </Modal>
      )}
      {moving && <StockTransferModal onClose={() => setMoving(false)} />}
    </div>
  );
}
