import { useMemo, useState } from 'react';
import { Hammer } from 'lucide-react';
import { saveAssembly } from '../../api/inventoryApi';
import { Button } from '../../components/ui/Button';
import { Field, Input, NumberInput, Select } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { normalizeMaterialId, recipeParts } from '../../config/compositeMaterials';
import { EPS, formatQty, roundQty } from '../../config/inventory';
import { activeMaterials } from '../../config/materialDetails';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utils/formatters';
import { AvailableNote } from './StockBadge';
import { WarehouseField } from './WarehouseField';

/** Records a quantity of a semi-finished material that was made: its parts by the recipe, or as really used. */
export function AssemblyModal({ onClose }: { onClose: () => void }) {
  const { state, refresh, itemOf, availableOf } = useInventory();
  const { masterMaterials } = useMaterials();
  const toast = useToast();
  const semis = useMemo(
    () => activeMaterials(masterMaterials).filter((m) => m.kind === 'semi').sort((a, b) => a.name.localeCompare(b.name, 'ar')),
    [masterMaterials]
  );
  const [materialId, setMaterialId] = useState(() => normalizeMaterialId(semis[0]?.id));
  const [qty, setQty] = useState('1');
  /** Quantities the user changed; the others follow the recipe. */
  const [used, setUsed] = useState<Record<string, string>>({});
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const made = Number(qty) || 0;
  const warehouse = warehouseId ?? state?.warehouses.find((w) => w.isDefault)?.id;
  const parts = useMemo(() => {
    const byId = new Map(masterMaterials.map((m) => [normalizeMaterialId(m.id), m]));
    return [...recipeParts(masterMaterials, materialId, made)].map(([id, planned]) => ({ id, planned, material: byId.get(id) }));
  }, [masterMaterials, materialId, made]);
  const textOf = (p: (typeof parts)[number]) => used[p.id] ?? String(p.planned);
  const bad = parts.some((p) => textOf(p).trim() === '' || !(Number(textOf(p)) >= 0));
  const cost = parts.reduce((s, p) => s + Number(textOf(p)) * (itemOf(p.id)?.avgCost ?? (Number(p.material?.defaultPrice) || 0)), 0);
  const tracked = !!itemOf(materialId);
  const short = parts.some((p) => {
    const available = availableOf(p.id, warehouse);
    return available !== null && Number(textOf(p)) > available + EPS;
  });
  const unit = semis.find((m) => normalizeMaterialId(m.id) === materialId)?.unit ?? '';

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const res = await saveAssembly({
      materialId,
      qty: made,
      warehouseId,
      note: note.trim() || null,
      parts: parts.map((p) => ({ materialId: p.id, qty: Number(textOf(p)) })).filter((p) => p.qty > 0),
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error || 'تعذر الحفظ.');
      return;
    }
    toast.success(`حُفظ ${res.data?.id ?? ''}: زاد الرصيد ${formatQty(made)} ${unit}`);
    onClose();
    void refresh();
  };

  return (
    <Modal
      isOpen
      size="lg"
      closeOnBackdrop={false}
      onClose={onClose}
      title="تسجيل تصنيع"
      description="الكميات المقترحة من تركيب المادة. غيّرها إن استعملت أكثر أو أقل."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Hammer} loading={saving} disabled={!tracked || made < EPS || bad || parts.length === 0} onClick={() => void save()}>
            حفظ التصنيع
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="المادة">
            {({ id }) => (
              <Select
                id={id}
                value={materialId}
                onChange={(e) => {
                  setMaterialId(e.target.value);
                  setUsed({});
                }}
              >
                {semis.map((m) => (
                  <option key={m.id} value={normalizeMaterialId(m.id)}>
                    {m.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={`الكمية المصنوعة${unit ? ` (${unit})` : ''}`}>
            {({ id }) => (
              <NumberInput
                id={id}
                dir="ltr"
                min={0}
                step="any"
                value={qty}
                onChange={(e) => {
                  setQty(e.target.value);
                  setUsed({});
                }}
              />
            )}
          </Field>
          <WarehouseField value={warehouseId} onChange={setWarehouseId} hint="تخرج منه المكونات ويدخله الناتج" />
          <Field label="ملاحظة">{({ id }) => <Input id={id} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        </div>
        {!tracked && (
          <p role="alert" className="rounded-control bg-warning-soft text-warning-ink px-3 py-2 text-sm">
            هذه المادة غير متابَعة في المخزون. افتحها من «غير المتابَعة» في تبويب «الأرصدة» وابدأ متابعتها أولاً.
          </p>
        )}
        <ul className="divide-y divide-border-subtle border border-border-subtle rounded-card">
          {parts.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
              <div className="min-w-0 flex-1 basis-44">
                <div className="font-bold text-sm text-ink">{p.material?.name ?? p.id}</div>
                <div className="text-xs text-ink-muted flex flex-wrap gap-x-3">
                  <span>
                    حسب التركيب <bdi className="tabular-nums">{formatQty(p.planned)}</bdi> {p.material?.unit}
                  </span>
                  <AvailableNote available={availableOf(p.id, warehouse)} unit={p.material?.unit} />
                  {availableOf(p.id, warehouse) === null && <span>تُحسب بسعرها ولا تُخصم</span>}
                </div>
              </div>
              <NumberInput
                dir="ltr"
                className="w-28 text-center"
                min={0}
                step="any"
                aria-label={`الكمية المستعملة: ${p.material?.name ?? p.id}`}
                value={textOf(p)}
                onChange={(e) => setUsed((prev) => ({ ...prev, [p.id]: e.target.value }))}
              />
            </li>
          ))}
        </ul>
        {short && (
          <p role="status" className="rounded-control bg-warning-soft text-warning-ink px-3 py-2 text-sm">
            بعض الكميات أكبر من المتوفر. يمكنك المتابعة، وسيصير رصيدها سالباً.
          </p>
        )}
        {state?.costsVisible && made > 0 && !bad && (
          <p className="text-sm text-ink">
            تكلفة الوحدة تقريباً:{' '}
            <span className="font-bold tabular-nums" dir="ltr">
              {formatCurrency(roundQty(cost / made))}
            </span>
          </p>
        )}
      </div>
    </Modal>
  );
}
