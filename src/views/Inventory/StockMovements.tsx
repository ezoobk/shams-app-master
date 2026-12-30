import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownUp } from 'lucide-react';
import { fetchMovements } from '../../api/inventoryApi';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input, Select } from '../../components/ui/Field';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { normalizeMaterialId } from '../../config/compositeMaterials';
import { formatQty, movementSource, MOVEMENT_KINDS, type StockMovement } from '../../config/inventory';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';
import { formatCurrency } from '../../utils/formatters';

/** The ledger, newest first: of one material (with the balance after each move) or of all. */
export function StockMovements({ materialId }: { materialId?: string }) {
  const { masterMaterials } = useMaterials();
  const { state } = useInventory();
  const [rows, setRows] = useState<StockMovement[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [kind, setKind] = useState('');
  const materials = useMemo(() => new Map(masterMaterials.map((m) => [normalizeMaterialId(m.id), m])), [masterMaterials]);

  const load = useCallback(
    async (before?: string) => {
      if (!before) setLoading(true);
      const res = await fetchMovements({ materialId, from, to, kind, before, limit: 100 });
      setLoading(false);
      if (!res.success || !res.data) {
        setError(res.error || 'تعذر تحميل الحركة.');
        return;
      }
      const data = res.data;
      setError(null);
      setMore(data.more);
      setRows((prev) => (before ? [...prev, ...data.rows] : data.rows));
    },
    [materialId, from, to, kind]
  );

  useEffect(() => {
    void load();
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail === 'inventory') void load();
    };
    window.addEventListener('shams-db-change', onChange);
    return () => window.removeEventListener('shams-db-change', onChange);
  }, [load]);

  const costs = rows.some((r) => r.value !== undefined);
  // Stopped ones count too: older moves were in them.
  const warehouses = (state?.warehouses.length ?? 0) > 1 ? new Map(state!.warehouses.map((w) => [w.id, w.name])) : null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-[repeat(2,10rem)_14rem] gap-2">
        <Input type="date" aria-label="من تاريخ" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input type="date" aria-label="إلى تاريخ" value={to} onChange={(e) => setTo(e.target.value)} />
        <Select className="w-full col-span-2 sm:col-span-1" aria-label="نوع الحركة" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">كل الحركات</option>
          {Object.entries(MOVEMENT_KINDS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </div>
      {error && (
        <div role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
          {error}
        </div>
      )}
      {loading ? (
        <LoadingSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState icon={ArrowDownUp} title="لا توجد حركات" />
      ) : (
        <div className="overflow-x-auto border border-border-subtle rounded-card bg-surface-card">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted text-ink-muted">
              <tr>
                <th className="px-3 py-2.5 text-start font-bold">التاريخ</th>
                {!materialId && <th className="px-3 py-2.5 text-start font-bold">المادة</th>}
                <th className="px-3 py-2.5 text-start font-bold">الحركة</th>
                {warehouses && <th className="px-3 py-2.5 text-start font-bold">المخزن</th>}
                <th className="px-3 py-2.5 text-center font-bold">الكمية</th>
                <th className="px-3 py-2.5 text-center font-bold">الرصيد بعدها</th>
                {costs && <th className="px-3 py-2.5 text-center font-bold">القيمة</th>}
                <th className="px-3 py-2.5 text-start font-bold">بواسطة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {rows.map((r) => {
                const material = materials.get(r.materialId);
                return (
                  <tr key={r.id}>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums" dir="ltr">
                      {r.date}
                    </td>
                    {!materialId && <td className="px-3 py-2.5 font-bold text-ink">{material?.name ?? r.materialId}</td>}
                    <td className="px-3 py-2.5">
                      <span className="font-medium text-ink">{MOVEMENT_KINDS[r.kind] ?? r.kind}</span>
                      <span className="block text-xs text-ink-muted">
                        {movementSource(r)}
                        {r.note ? ` · ${r.note}` : ''}
                      </span>
                    </td>
                    {warehouses && <td className="px-3 py-2.5 text-ink-muted">{warehouses.get(r.warehouseId) ?? r.warehouseId}</td>}
                    <td
                      className={`px-3 py-2.5 text-center font-bold tabular-nums ${r.qty < 0 ? 'text-danger-ink' : r.qty > 0 ? 'text-success-ink' : 'text-ink-muted'}`}
                      dir="ltr"
                    >
                      {r.qty === 0 ? '—' : `${r.qty > 0 ? '+' : ''}${formatQty(r.qty)}`}
                    </td>
                    <td className="px-3 py-2.5 text-center tabular-nums" dir="ltr">
                      {formatQty(r.balance)}
                    </td>
                    {costs && (
                      <td className="px-3 py-2.5 text-center tabular-nums">
                        <span dir="ltr">{formatCurrency(r.value ?? 0)}</span>
                        {r.estimated && (
                          <Badge tone="warning" className="ms-1" title="لم تكن للمادة تكلفة معروفة، فحُسبت بآخر سعر لها">
                            تقديرية
                          </Badge>
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-ink-muted">{r.createdBy ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {more && !loading && (
        <div className="text-center">
          <Button variant="secondary" size="sm" onClick={() => void load(rows[rows.length - 1].id)}>
            عرض الأقدم
          </Button>
        </div>
      )}
    </div>
  );
}
