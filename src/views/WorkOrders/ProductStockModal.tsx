import { useCallback, useEffect, useMemo, useState } from 'react';
import { PackageMinus, Save } from 'lucide-react';
import { fetchProductionStock, issueProduction, type ProductionStock, type ProductionStockLine } from '../../api/inventoryApi';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { NumberInput, Select } from '../../components/ui/Field';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { Modal } from '../../components/ui/Modal';
import { activeMaterials } from '../../config/materialDetails';
import { normalizeMaterialId } from '../../config/compositeMaterials';
import { formatQty, roundQty } from '../../config/inventory';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';
import { WarehouseField } from '../Inventory/WarehouseField';

interface Props {
  serial: string;
  title: string;
  canIssue: boolean;
  onClose: () => void;
}

interface Draft {
  qty: string;
  materialId: string;
}

const Qty = ({ value }: { value: number }) => (
  <span className="tabular-nums" dir="ltr">
    {formatQty(value)}
  </span>
);

/** Takes a product's materials out of stock, line by line or a whole section, at the estimated quantities or others. */
export function ProductStockModal({ serial, title, canIssue, onClose }: Props) {
  const { worksOf, masterMaterials } = useMaterials();
  const { availableOf, refresh, severalWarehouses, state } = useInventory();
  const [chosenWarehouse, setChosenWarehouse] = useState<string | null>(null);
  const warehouseId = chosenWarehouse ?? state?.warehouses.find((w) => w.isDefault)?.id ?? null;
  /** What the material has now: the linked one, or the one being chosen for the line. */
  const availableNow = (l: ProductionStockLine) => {
    const chosen = l.materialId ?? drafts[l.key]?.materialId;
    return chosen && (severalWarehouses || !l.materialId) ? availableOf(chosen, severalWarehouses ? warehouseId : null) : l.available;
  };
  const toast = useToast();
  const [data, setData] = useState<ProductionStock | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [later, setLater] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetchProductionStock(serial);
    if (res.success && res.data) {
      setData(res.data);
      setError(null);
    } else setError(res.error || 'تعذر تحميل مواد المنتج.');
  }, [serial]);

  useEffect(() => {
    void load();
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail === 'inventory') void load();
    };
    window.addEventListener('shams-db-change', onChange);
    return () => window.removeEventListener('shams-db-change', onChange);
  }, [load]);

  const sections = useMemo(() => {
    const names = new Map(worksOf.map((w) => [String(w.id), w.name]));
    const groups = new Map<string, ProductionStockLine[]>();
    for (const line of data?.lines ?? []) groups.set(line.sectionId, [...(groups.get(line.sectionId) ?? []), line]);
    return [...groups].map(([id, lines]) => ({ id, name: names.get(id) ?? 'بنود أخرى', lines }));
  }, [data, worksOf]);

  const linkable = useMemo(
    () =>
      activeMaterials(masterMaterials)
        .filter((m) => availableOf(m.id) !== null)
        .sort((a, b) => a.name.localeCompare(b.name, 'ar')),
    [masterMaterials, availableOf]
  );

  const issuable = (l: ProductionStockLine) => l.problem === null || l.problem === 'unit';
  /** The estimated quantity the first time, then what was issued plus what was left for later. */
  const suggested = (l: ProductionStockLine) => (l.problem === 'unit' ? '' : String(roundQty(l.issued + l.pending) || l.planned));
  const openLines = (lines: ProductionStockLine[]) =>
    setDrafts((prev) => ({
      ...prev,
      ...Object.fromEntries(lines.map((l) => [l.key, prev[l.key] ?? { qty: suggested(l), materialId: l.materialId ?? '' }])),
    }));
  const closeLines = (keys: string[]) => {
    setDrafts((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !keys.includes(k))));
    setLater((prev) => new Set([...prev].filter((k) => !keys.includes(k))));
  };

  const save = async (group: string, lines: Array<{ key: string; name: string }>) => {
    const ready = lines.filter((l) => drafts[l.key]);
    const bad = ready.find((l) => drafts[l.key].qty.trim() === '' || !(Number(drafts[l.key].qty) >= 0));
    if (bad) {
      toast.warning(`اكتب كمية «${bad.name}».`);
      return;
    }
    const unlinked = ready.find((l) => !drafts[l.key].materialId && data?.lines.some((d) => d.key === l.key));
    if (unlinked) {
      toast.warning(`اختر مادة للبند «${unlinked.name}».`);
      return;
    }
    setSaving(group);
    const res = await issueProduction(
      serial,
      ready.map((l) => ({
        key: l.key,
        issued: Number(drafts[l.key].qty),
        later: later.has(l.key),
        materialId: drafts[l.key].materialId || null,
      })),
      warehouseId
    );
    setSaving(null);
    if (!res.success) {
      toast.error(res.error || 'تعذر الصرف.');
      return;
    }
    toast.success('حُفظ الصرف');
    closeLines(ready.map((l) => l.key));
    void load();
    void refresh();
  };

  const renderLine = (l: ProductionStockLine) => {
    const draft = drafts[l.key];
    const diff = roundQty(l.issued - l.planned);
    return (
      <li key={l.key} className="px-4 py-3 space-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div className="min-w-0 flex-1 basis-48">
            <div className="font-bold text-sm text-ink">{l.name}</div>
            <div className="text-xs text-ink-muted flex flex-wrap gap-x-3">
              <span>
                المقدّر <Qty value={l.planned} /> {l.unit}
              </span>
              {availableNow(l) !== null && (
                <span className={availableNow(l)! <= 0 ? 'text-danger-ink' : ''}>
                  المتوفر <Qty value={availableNow(l)!} />
                </span>
              )}
              {l.cost !== undefined && l.issued > 0 && (
                <span>
                  التكلفة <span dir="ltr">{formatCurrency(l.cost)}</span>
                </span>
              )}
            </div>
          </div>
          {l.problem === 'unlinked' && <Badge tone="warning">غير مرتبط بمادة</Badge>}
          {l.problem === 'untracked' && <Badge tone="neutral">غير متابَعة في المخزون</Badge>}
          {l.problem === 'unit' && <Badge tone="warning">وحدة البند غير وحدة المادة</Badge>}
          {l.issued > 0 && (
            <Badge tone={diff === 0 || !l.settled ? 'success' : 'info'}>
              صُرف <Qty value={l.issued} />
              {l.settled && diff !== 0 && (
                <>
                  {diff > 0 ? '، زيادة ' : '، أقل بـ '}
                  <Qty value={Math.abs(diff)} />
                </>
              )}
            </Badge>
          )}
          {l.settled && l.issued === 0 && <Badge tone="neutral">بلا صرف</Badge>}
          {!l.settled && l.issued > 0 && l.pending > 0 && (
            <Badge tone="warning">
              باقٍ <Qty value={l.pending} />
            </Badge>
          )}
          {canIssue && !draft && l.problem !== 'untracked' && (
            <Button size="sm" variant={l.issued > 0 || l.settled ? 'ghost' : 'secondary'} icon={PackageMinus} onClick={() => openLines([l])}>
              {l.issued > 0 || l.settled ? 'تعديل' : l.problem === 'unlinked' ? 'ربط وصرف' : 'صرف'}
            </Button>
          )}
        </div>
        {draft && (
          <div className="flex flex-wrap items-center gap-2 rounded-control bg-surface-muted px-3 py-2">
            {l.problem === 'unlinked' && l.issued === 0 && (
              <Select
                className="w-56"
                aria-label={`المادة للبند ${l.name}`}
                value={draft.materialId}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [l.key]: { ...draft, materialId: e.target.value } }))}
              >
                <option value="">اختر المادة</option>
                {linkable.map((m) => (
                  <option key={m.id} value={normalizeMaterialId(m.id)}>
                    {m.name} ({m.unit})
                  </option>
                ))}
              </Select>
            )}
            <label className="flex items-center gap-2 text-xs text-ink-muted">
              {l.issued > 0 ? 'إجمالي المصروف' : 'الكمية'}
              <NumberInput
                dir="ltr"
                className="w-28 text-center"
                min={0}
                step="any"
                aria-label={`الكمية المصروفة: ${l.name}`}
                value={draft.qty}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [l.key]: { ...draft, qty: e.target.value } }))}
              />
            </label>
            {Number(draft.qty) < l.planned && (
              <label className="flex items-center gap-2 text-xs text-ink min-h-9 cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand-primary"
                  checked={later.has(l.key)}
                  onChange={() =>
                    setLater((prev) => {
                      const next = new Set(prev);
                      if (!next.delete(l.key)) next.add(l.key);
                      return next;
                    })
                  }
                />
                سأصرف الباقي لاحقاً
              </label>
            )}
            <span className="ms-auto flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => closeLines([l.key])}>
                إلغاء
              </Button>
              <Button size="sm" icon={Save} loading={saving === l.key} disabled={saving !== null} onClick={() => void save(l.key, [l])}>
                تأكيد
              </Button>
            </span>
          </div>
        )}
      </li>
    );
  };

  return (
    <Modal
      isOpen
      size="xl"
      closeOnBackdrop={false}
      onClose={onClose}
      title="صرف المواد"
      description={`${title} · ${serial}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          إغلاق
        </Button>
      }
    >
      {error ? (
        <div role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
          {error}
        </div>
      ) : !data ? (
        <LoadingSkeleton />
      ) : data.lines.length === 0 && data.removed.length === 0 ? (
        <EmptyState icon={PackageMinus} title="لا توجد مواد في هذا المنتج" />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            الكميات المقترحة من التقدير، ويمكنك زيادتها أو إنقاصها. الكمية التي تؤكدها هنا تُعتبر نهائية للبند، إلا إذا اخترت «سأصرف الباقي لاحقاً».
          </p>
          {canIssue && (
            <WarehouseField className="sm:w-72" label="الصرف من" value={warehouseId} onChange={setChosenWarehouse} hint="وعند إنقاص المصروف يعود الفرق إليه أولاً" />
          )}
          {sections.map((s) => {
            const waiting = s.lines.filter((l) => issuable(l) && l.issued === 0 && !l.settled && l.planned > 0);
            const open = s.lines.filter((l) => drafts[l.key]);
            return (
              <Card flush key={s.id}>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-border-subtle bg-surface-muted/50">
                  <h3 className="font-bold text-ink">{s.name}</h3>
                  {canIssue &&
                    (open.length > 1 ? (
                      <Button size="sm" icon={Save} loading={saving === s.id} disabled={saving !== null} onClick={() => void save(s.id, open)}>
                        تأكيد صرف {open.length} بنود
                      </Button>
                    ) : (
                      waiting.length > 0 && (
                        <Button size="sm" variant="soft" icon={PackageMinus} onClick={() => openLines(waiting)}>
                          صرف القسم
                        </Button>
                      )
                    ))}
                </div>
                <ul className="divide-y divide-border-subtle">{s.lines.map(renderLine)}</ul>
              </Card>
            );
          })}
          {data.removed.length > 0 && (
            <Card flush>
              <h3 className="font-bold text-ink px-4 py-3 border-b border-border-subtle bg-surface-muted/50">صُرفت لبنود حُذفت من المنتج</h3>
              <ul className="divide-y divide-border-subtle">
                {data.removed.map((r) => (
                  <li key={r.key} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <span className="flex-1 font-bold text-ink">{r.name}</span>
                    <span>
                      صُرف <Qty value={r.issued} /> {r.unit}
                    </span>
                    {canIssue && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={saving === r.key}
                        disabled={saving !== null}
                        onClick={async () => {
                          setSaving(r.key);
                          const res = await issueProduction(serial, [{ key: r.key, issued: 0, later: false }], warehouseId);
                          setSaving(null);
                          if (!res.success) toast.error(res.error || 'تعذر الإرجاع.');
                          else {
                            toast.success('رجعت الكمية إلى المخزون');
                            void load();
                            void refresh();
                          }
                        }}
                      >
                        إرجاع إلى المخزون
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}
    </Modal>
  );
}
