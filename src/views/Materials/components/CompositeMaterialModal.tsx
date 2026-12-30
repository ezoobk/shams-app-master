import { useMemo, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Button';
import { Field, Input, Select } from '../../../components/ui/Field';
import { useInventory } from '../../../context/InventoryContext';
import type { MasterMaterial } from '../../../types';
import {
  CompositeMaterialError,
  computeCompositeCosts,
  normalizeComponents,
  normalizeMaterialId,
  normalizeYieldQty,
  round3,
} from '../../../config/compositeMaterials';
import { formatCurrency } from '../../../utils/formatters';
import { UnitSelect } from '../../../components/ui/UnitSelect';

interface DraftRow {
  key: number;
  materialId: string;
  qty: string;
}

interface CompositeMaterialModalProps {
  /** Kit being edited, or null to create a new one. */
  material: MasterMaterial | null;
  materials: MasterMaterial[];
  onClose: () => void;
  onSave: (kit: MasterMaterial) => Promise<boolean>;
}

let rowSeq = 0;
const newRow = (materialId = '', qty = '1'): DraftRow => ({ key: ++rowSeq, materialId, qty });

/** Create or edit a composite material (kit): pick components and quantities; cost is previewed live. */
export function CompositeMaterialModal({ material, materials, onClose, onSave }: CompositeMaterialModalProps) {
  const editingId = material ? normalizeMaterialId(material.id) : null;
  const [name, setName] = useState(material?.name ?? '');
  const [shortName, setShortName] = useState(material?.shortName ?? '');
  const [unit, setUnit] = useState(material?.unit || 'طقم');
  const [unitCode, setUnitCode] = useState<string | null>(material ? (material.unitCode ?? null) : 'set');
  const [yieldQty, setYieldQty] = useState(String(material?.yieldQty ?? 1));
  const [rows, setRows] = useState<DraftRow[]>(() => {
    const existing = normalizeComponents(material?.components);
    return existing.length > 0 ? existing.map((c) => newRow(c.materialId, String(c.qty))) : [newRow()];
  });
  const [saving, setSaving] = useState(false);
  const { enabled: stockOn } = useInventory();
  const [kind, setKind] = useState<'kit' | 'semi'>(material?.kind === 'semi' ? 'semi' : 'kit');

  const options = useMemo(
    () =>
      materials
        .filter((m) => normalizeMaterialId(m.id) !== editingId)
        .sort((a, b) => a.name.localeCompare(b.name, 'ar')),
    [materials, editingId]
  );
  const byId = useMemo(() => new Map(materials.map((m) => [normalizeMaterialId(m.id), m])), [materials]);

  const draftId = editingId ?? '__draft__';
  const components = normalizeComponents(rows.map((r) => ({ materialId: r.materialId, qty: r.qty })));

  // Cheap enough to recompute each render (a few hundred materials at most).
  const preview = (() => {
    const others = materials.filter((m) => normalizeMaterialId(m.id) !== draftId);
    const candidate = { id: draftId, name: name || 'المادة الجديدة', kind, components, yieldQty, defaultPrice: 0 };
    try {
      const costs = computeCompositeCosts([...others, candidate]);
      return { cost: costs.get(draftId) ?? 0, error: null as string | null };
    } catch (err) {
      return { cost: null, error: err instanceof CompositeMaterialError ? err.message : 'تركيب غير صالح' };
    }
  })();

  const canSave = name.trim() !== '' && components.length > 0 && preview.error === null && !saving;

  const updateRow = (key: number, patch: Partial<DraftRow>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    const kit: MasterMaterial = {
      ...(material ?? { id: Date.now(), worksOfIds: [] }),
      name: name.trim(),
      shortName: shortName.trim(),
      unit: unit.trim() || 'طقم',
      unitCode: unit.trim() ? unitCode : 'set',
      kind,
      components,
      yieldQty: normalizeYieldQty(yieldQty),
      defaultPrice: preview.cost ?? 0,
    };
    const ok = await onSave(kit);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={material ? 'تعديل مادة مركبة' : 'مادة مركبة جديدة'}
      description="المادة المركبة تجمع عدة مواد في بند واحد (مثل طقم إكسسوارات). سعرها يُحسب تلقائياً من أسعار مكوناتها، ويتحدّث عند تغيّر أي منها، ويمكن استخدامها في التقديرات والفواتير كأي مادة."
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} loading={saving} disabled={!canSave} onClick={() => void handleSave()}>
            {saving ? 'جارٍ الحفظ…' : 'حفظ المادة المركبة'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="الاسم الكامل" required className="sm:col-span-2">
            {({ id }) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: طقم إكسسوارات نافذة سحاب" />}
          </Field>
          <Field label="الاسم المختصر">
            {({ id }) => <Input id={id} value={shortName} onChange={(e) => setShortName(e.target.value)} placeholder="اختياري" />}
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-sm font-medium text-ink">الوحدة</span>
              <UnitSelect
                unit={unit}
                unitCode={unitCode}
                onChange={(u) => {
                  setUnit(u.unit);
                  setUnitCode(u.unitCode);
                }}
              />
            </div>
            <Field label="المكونات تنتج">
              {({ id }) => (
                <Input
                  id={id}
                  className="tabular-nums"
                  type="number"
                  min="0.001"
                  step="any"
                  dir="ltr"
                  value={yieldQty}
                  onChange={(e) => setYieldQty(e.target.value)}
                  title="كم وحدة من هذه المادة تنتجها الكميات أدناه"
                />
              )}
            </Field>
          </div>
        </div>

        {(stockOn || material?.kind === 'semi') && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-bold text-ink mb-2">كيف تُخصم من المخزون؟</legend>
            {(
              [
                ['kit', 'عند البيع أو الاستعمال', 'لا رصيد لها، وتُخصم مكوناتها وقتها. مثل طقم إكسسوارات.'],
                ['semi', 'تُصنع مسبقاً ولها رصيد', 'تنقص مكوناتها عندما تسجل تصنيعها في صفحة المخزون، ثم يُخصم البيع من رصيدها. مثل إطار جاهز.'],
              ] as const
            ).map(([value, label, text]) => (
              <label key={value} className="flex items-start gap-3 min-h-11 cursor-pointer">
                <input type="radio" name="composite-kind" className="mt-1 h-4 w-4 accent-brand-primary" checked={kind === value} onChange={() => setKind(value)} />
                <span className="text-sm">
                  <span className="block font-bold text-ink">{label}</span>
                  <span className="block text-ink-muted">{text}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        <div>
          <h3 className="text-sm font-bold text-ink mb-2">
            المكونات <span className="text-xs font-normal text-ink-muted">(لكل {normalizeYieldQty(yieldQty)} {unit || 'وحدة'})</span>
          </h3>
          <ul className="space-y-2">
            {rows.map((r, i) => {
              const comp = byId.get(r.materialId);
              const line = comp ? round3(Number(comp.defaultPrice || 0) * (Number.parseFloat(r.qty) || 0)) : null;
              return (
                <li key={r.key} className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-control border border-border-subtle p-2">
                  <Select
                    className="flex-1 min-w-0 basis-full sm:basis-auto"
                    value={r.materialId}
                    onChange={(e) => updateRow(r.key, { materialId: e.target.value })}
                    aria-label={`مادة المكوّن ${i + 1}`}
                  >
                    <option value="">اختر مادة…</option>
                    {options.map((m) => (
                      <option key={String(m.id)} value={normalizeMaterialId(m.id)}>
                        {m.name}
                        {m.kind === 'kit' ? ' (مركبة)' : m.kind === 'semi' ? ' (شبه مصنّعة)' : ''} · {formatCurrency(m.defaultPrice)}/{m.unit || 'وحدة'}
                      </option>
                    ))}
                  </Select>
                  <Input
                    className="w-24 tabular-nums"
                    type="number"
                    min="0"
                    step="any"
                    dir="ltr"
                    value={r.qty}
                    onChange={(e) => updateRow(r.key, { qty: e.target.value })}
                    aria-label={`كمية المكوّن ${i + 1}`}
                  />
                  <span className="text-xs text-ink-muted w-14 truncate">{comp?.unit || ''}</span>
                  <span className="text-sm font-bold text-ink tabular-nums w-24 text-end ms-auto sm:ms-0" dir="ltr">
                    {line === null ? '—' : formatCurrency(line)}
                  </span>
                  <IconButton
                    icon={Trash2}
                    size="sm"
                    label={`حذف المكوّن ${i + 1}`}
                    onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((x) => x.key !== r.key) : [newRow()]))}
                    className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                  />
                </li>
              );
            })}
          </ul>
          <Button variant="ghost" size="sm" icon={Plus} onClick={() => setRows((prev) => [...prev, newRow()])} className="mt-2">
            إضافة مكوّن
          </Button>
        </div>

        {preview.error ? (
          <div role="alert" className="rounded-control bg-danger-soft p-3 text-sm font-bold text-danger-ink">
            {preview.error}
          </div>
        ) : (
          <div className="rounded-control bg-surface-muted p-3 flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-ink-muted">تكلفة الوحدة المحسوبة</span>
            <span className="text-lg font-bold text-ink tabular-nums">
              <span dir="ltr">{formatCurrency(preview.cost ?? 0)}</span> <span className="text-xs text-ink-muted">/ {unit || 'وحدة'}</span>
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
}
