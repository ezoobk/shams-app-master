import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ClipboardCheck } from 'lucide-react';
import { fetchAdjustments, type StockAdjustment } from '../../api/inventoryApi';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { normalizeMaterialId } from '../../config/compositeMaterials';
import { formatQty, MOVEMENT_KINDS } from '../../config/inventory';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';

/** Every count and adjustment, with what each material was before and after it. */
export function StockAdjustments() {
  const { masterMaterials } = useMaterials();
  const { state } = useInventory();
  const warehouseOf = (id: string) => ((state?.warehouses.length ?? 0) > 1 ? state!.warehouses.find((w) => w.id === id)?.name : undefined);
  const [rows, setRows] = useState<StockAdjustment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const names = useMemo(() => new Map(masterMaterials.map((m) => [normalizeMaterialId(m.id), m.name])), [masterMaterials]);

  useEffect(() => {
    const load = async () => {
      const res = await fetchAdjustments();
      if (res.success && res.data) {
        setRows(res.data);
        setError(null);
      } else setError(res.error || 'تعذر التحميل.');
    };
    void load();
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail === 'inventory') void load();
    };
    window.addEventListener('shams-db-change', onChange);
    return () => window.removeEventListener('shams-db-change', onChange);
  }, []);

  if (error) {
    return (
      <div role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
        {error}
      </div>
    );
  }
  if (!rows) return <LoadingSkeleton />;
  if (rows.length === 0) return <EmptyState icon={ClipboardCheck} title="لا يوجد جرد أو تسوية بعد" />;
  return (
    <ul className="divide-y divide-border-subtle border border-border-subtle rounded-card bg-surface-card">
      {rows.map((a) => {
        const changed = a.lines.filter((l) => l.delta !== 0);
        return (
          <li key={a.id}>
            <button
              type="button"
              aria-expanded={open === a.id}
              onClick={() => setOpen(open === a.id ? null : a.id)}
              className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-start hover:bg-surface-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-primary"
            >
              <span className="font-mono text-sm" dir="ltr">
                {a.id}
              </span>
              <Badge tone={a.kind === 'adjust' ? 'warning' : 'brand'}>{MOVEMENT_KINDS[a.kind]}</Badge>
              <span className="font-bold text-sm text-ink">{a.reason}</span>
              {warehouseOf(a.warehouseId) && <span className="text-xs text-ink-muted">{warehouseOf(a.warehouseId)}</span>}
              <span className="text-xs text-ink-muted ms-auto">
                <span dir="ltr">{a.date}</span> · {a.createdBy ?? '—'} · تغيّر {changed.length} من {a.lines.length}
              </span>
              <ChevronDown className={`w-4 h-4 text-ink-muted transition-transform ${open === a.id ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {open === a.id && (
              <div className="overflow-x-auto border-t border-border-subtle">
                <table className="w-full text-sm">
                  <thead className="text-ink-muted">
                    <tr>
                      <th className="px-4 py-2 text-start font-bold">المادة</th>
                      <th className="px-3 py-2 text-center font-bold">قبل</th>
                      <th className="px-3 py-2 text-center font-bold">بعد</th>
                      <th className="px-3 py-2 text-center font-bold">الفرق</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {(changed.length > 0 ? changed : a.lines).map((l) => (
                      <tr key={l.materialId}>
                        <td className="px-4 py-2 text-ink">{names.get(l.materialId) ?? l.materialId}</td>
                        <td className="px-3 py-2 text-center tabular-nums" dir="ltr">{formatQty(l.before)}</td>
                        <td className="px-3 py-2 text-center tabular-nums" dir="ltr">{formatQty(l.after)}</td>
                        <td className="px-3 py-2 text-center font-bold tabular-nums" dir="ltr">
                          {l.delta > 0 ? '+' : ''}
                          {formatQty(l.delta)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
