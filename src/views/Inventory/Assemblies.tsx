import { useEffect, useMemo, useState } from 'react';
import { Hammer, Undo2 } from 'lucide-react';
import { cancelAssembly, fetchAssemblies } from '../../api/inventoryApi';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { normalizeMaterialId } from '../../config/compositeMaterials';
import { activeWarehouses, formatQty, type StockAssembly } from '../../config/inventory';
import { useConfirm } from '../../context/ConfirmContext';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';
import { AssemblyModal } from './AssemblyModal';

/** Semi-finished materials made ahead of their use. */
export function Assemblies({ canAdjust }: { canAdjust: boolean }) {
  const { state, refresh } = useInventory();
  const { masterMaterials } = useMaterials();
  const toast = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState<StockAssembly[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const byId = useMemo(() => new Map(masterMaterials.map((m) => [normalizeMaterialId(m.id), m])), [masterMaterials]);
  const several = activeWarehouses(state).length > 1;

  useEffect(() => {
    let current = true;
    void fetchAssemblies().then((res) => {
      if (!current) return;
      if (res.success && res.data) {
        setRows(res.data);
        setError(null);
      } else setError(res.error || 'تعذر التحميل.');
    });
    return () => {
      current = false;
    };
  }, [state]);

  const cancel = async (a: StockAssembly) => {
    const ok = await confirm({
      title: 'إلغاء التصنيع',
      message: `ستعود المواد المستعملة إلى المخزون، وينقص «${byId.get(a.materialId)?.name ?? a.materialId}» بكمية ${formatQty(a.qty)}.`,
      confirmLabel: 'إلغاء العملية',
      cancelLabel: 'رجوع',
      variant: 'danger',
    });
    if (!ok) return;
    setBusy(a.id);
    const res = await cancelAssembly(a.id);
    setBusy(null);
    if (!res.success) toast.error(res.error || 'تعذر الإلغاء.');
    else toast.success('أُلغيت العملية وعادت المواد');
    void refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-muted">مواد تصنعها قبل طلبها، مثل إطار جاهز. تنقص مكوناتها عند تصنيعها، ثم تبيعها أو تستعملها من رصيدها.</p>
        {canAdjust && (
          <Button icon={Hammer} onClick={() => setMaking(true)}>
            تسجيل تصنيع
          </Button>
        )}
      </div>
      {error ? (
        <div role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
          {error}
        </div>
      ) : !rows ? (
        <LoadingSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState icon={Hammer} title="لم يُسجَّل تصنيع بعد" />
      ) : (
        <ul className="divide-y divide-border-subtle border border-border-subtle rounded-card bg-surface-card">
          {rows.map((a) => (
            <li key={a.id} className={`px-4 py-3 space-y-1 ${a.cancelled ? 'opacity-70' : ''}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-mono text-sm" dir="ltr">
                  {a.id}
                </span>
                <span className="font-bold text-sm text-ink">
                  {byId.get(a.materialId)?.name ?? a.materialId}: <bdi className="tabular-nums">{formatQty(a.qty)}</bdi> {byId.get(a.materialId)?.unit}
                </span>
                {a.value !== undefined && (
                  <span className="text-xs text-ink-muted">
                    تكلفة الوحدة <bdi className="tabular-nums">{formatCurrency(a.value / a.qty)}</bdi>
                  </span>
                )}
                {a.cancelled && <Badge tone="neutral">أُلغي{a.cancelledBy ? ` بواسطة ${a.cancelledBy}` : ''}</Badge>}
                <span className="text-xs text-ink-muted ms-auto">
                  <span dir="ltr">{a.date}</span> · {a.createdBy ?? '—'}
                  {several && ` · ${state?.warehouses.find((w) => w.id === a.warehouseId)?.name ?? ''}`}
                </span>
                {canAdjust && !a.cancelled && (
                  <Button size="sm" variant="ghost" icon={Undo2} loading={busy === a.id} onClick={() => void cancel(a)}>
                    إلغاء
                  </Button>
                )}
              </div>
              <p className="text-sm text-ink-muted">
                استُعمل:{' '}
                {a.parts.map((p, i) => (
                  <span key={p.materialId}>
                    {i > 0 && '، '}
                    {byId.get(p.materialId)?.name ?? p.materialId}: <bdi className="tabular-nums">{formatQty(p.qty)}</bdi> {byId.get(p.materialId)?.unit}
                  </span>
                ))}
                {a.note && ` · ${a.note}`}
              </p>
            </li>
          ))}
        </ul>
      )}
      {making && <AssemblyModal onClose={() => setMaking(false)} />}
    </div>
  );
}
