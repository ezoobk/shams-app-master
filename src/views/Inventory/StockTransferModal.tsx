import { useMemo, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { saveTransfer } from '../../api/inventoryApi';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input, Select } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { normalizeMaterialId } from '../../config/compositeMaterials';
import { EPS, stockMap } from '../../config/inventory';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useToast } from '../../context/ToastContext';
import { filledLines, StockEntryTable, type StockEntries } from './StockEntryTable';

/** Moves materials from one warehouse to another. */
export function StockTransferModal({ onClose }: { onClose: () => void }) {
  const { state, refresh } = useInventory();
  const { masterMaterials } = useMaterials();
  const toast = useToast();
  const warehouses = useMemo(() => state?.warehouses ?? [], [state]);
  const holds = (id: string) => (state?.items ?? []).some((i) => i.tracked && (i.byWarehouse[id] ?? 0) > EPS);
  const sources = warehouses.filter((w) => w.isActive || holds(w.id));
  const [from, setFrom] = useState(() => (sources.find((w) => w.isDefault && holds(w.id)) ?? sources.find((w) => holds(w.id)) ?? sources[0])?.id ?? '');
  const targets = warehouses.filter((w) => w.isActive && w.id !== from);
  const [chosen, setChosen] = useState('');
  const to = targets.some((w) => w.id === chosen) ? chosen : (targets[0]?.id ?? '');
  const [entries, setEntries] = useState<StockEntries>({});
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const rows = useMemo(() => {
    const items = stockMap(state?.items ?? []);
    return masterMaterials
      .map((m) => ({
        id: normalizeMaterialId(m.id),
        name: m.name,
        unit: m.unit || '',
        code: m.code,
        barcode: m.barcode,
        onHand: items.get(normalizeMaterialId(m.id))?.byWarehouse[from] ?? 0,
      }))
      .filter((r) => r.onHand > EPS)
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }, [masterMaterials, state, from]);
  const lines = filledLines(rows, entries).filter((l) => l.qty > 0);
  const above = rows.find((r) => Number(entries[r.id]?.qty) > r.onHand + EPS);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const res = await saveTransfer({ from, to, note: note.trim() || null, lines: lines.map(({ materialId, qty }) => ({ materialId, qty })) });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error || 'تعذر التحويل.');
      return;
    }
    toast.success(`حُفظ التحويل ${res.data?.id ?? ''}`);
    onClose();
    void refresh();
  };

  return (
    <Modal
      isOpen
      size="xl"
      closeOnBackdrop={false}
      onClose={onClose}
      title="تحويل بين المخازن"
      description="ينقص الرصيد من المخزن الأول ويزيد في الثاني. لا يتغير مجموع ما عندك ولا متوسط التكلفة."
      footer={
        <>
          <span className={`me-auto text-sm ${above ? 'text-danger-ink' : 'text-ink-muted'}`}>
            {above ? `كمية «${above.name}» أكبر من الموجود في المخزن.` : `${lines.length} مادة`}
          </span>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={ArrowLeftRight} loading={saving} disabled={lines.length === 0 || !!above || !to} onClick={() => void save()}>
            تحويل
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="من">
            {({ id }) => (
              <Select id={id} value={from} onChange={(e) => setFrom(e.target.value)}>
                {sources.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="إلى">
            {({ id }) => (
              <Select id={id} value={to} onChange={(e) => setChosen(e.target.value)}>
                {targets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="ملاحظة" className="sm:col-span-2">
            {({ id }) => <Input id={id} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={ArrowLeftRight} title="لا توجد كميات في هذا المخزن" />
        ) : (
          <StockEntryTable
            rows={rows}
            entries={entries}
            onChange={(id, patch) => setEntries((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { qty: '', cost: '' }), ...patch } }))}
            qtyLabel="الكمية"
            mode="take"
          />
        )}
      </div>
    </Modal>
  );
}
