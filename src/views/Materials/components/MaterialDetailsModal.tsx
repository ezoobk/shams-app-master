import { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Button';
import { UnitSelect } from '../../../components/ui/UnitSelect';
import { Field, Input, NumberInput, Select, Textarea } from '../../../components/ui/Field';
import { newBarcodes } from '../../../config/barcode';
import { isKitKind } from '../../../config/compositeMaterials';
import { cleanAltUnits, materialCodeOwner, materialCodeTakenMessage, type LastPurchase } from '../../../config/materialDetails';
import type { MasterMaterial, MaterialCategory, Supplier } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';

interface MaterialDetailsModalProps {
  material: MasterMaterial;
  materials: MasterMaterial[];
  categories: MaterialCategory[];
  /** Empty when the user may not see suppliers. */
  suppliers: Supplier[];
  /** From finished purchases; undefined when there is none or the user may not see purchases. */
  lastPurchase?: LastPurchase;
  onClose: () => void;
  onSave: (material: MasterMaterial) => Promise<boolean>;
}

/** Code, barcode, category, usual supplier, description and the on/off switch of one material. */
export function MaterialDetailsModal({ material, materials, categories, suppliers, lastPurchase, onClose, onSave }: MaterialDetailsModalProps) {
  const [form, setForm] = useState({
    code: material.code ?? '',
    barcode: material.barcode ?? '',
    categoryId: material.categoryId ?? '',
    supplierId: material.supplierId ?? '',
    description: material.description ?? '',
    isActive: material.isActive !== false,
    altUnits: (material.altUnits ?? []).map((u) => ({ unit: u.unit, factor: String(u.factor) })),
  });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));

  const taken = materialCodeOwner({ id: material.id, code: form.code, barcode: form.barcode }, materials);
  const takenError = (field: 'code' | 'barcode') =>
    taken?.field === field ? materialCodeTakenMessage(field, taken.owner.name) : undefined;

  const setUnit = (i: number, patch: Partial<(typeof form.altUnits)[number]>) => set({ altUnits: form.altUnits.map((u, j) => (j === i ? { ...u, ...patch } : u)) });
  const units = cleanAltUnits(form.altUnits, material.unit);
  /** A half-written, repeated or same-as-own unit would be dropped silently. */
  const unitsProblem = units.length < form.altUnits.length;

  const handleSave = async () => {
    if (taken || unitsProblem || saving) return;
    setSaving(true);
    const ok = await onSave({
      ...material,
      code: form.code.trim() || null,
      barcode: form.barcode.trim() || null,
      categoryId: form.categoryId || null,
      supplierId: form.supplierId || null,
      description: form.description.trim() || null,
      isActive: form.isActive,
      altUnits: units,
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`بيانات المادة: ${material.name}`}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} loading={saving} disabled={!!taken || unitsProblem} onClick={() => void handleSave()}>
            حفظ
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="كود المادة" error={takenError('code')}>
            {({ id }) => <Input id={id} dir="ltr" value={form.code} invalid={taken?.field === 'code'} onChange={(e) => set({ code: e.target.value })} />}
          </Field>
          <Field label="الباركود" error={takenError('barcode')}>
            {({ id }) => (
              <div className="flex gap-2">
                <Input id={id} dir="ltr" value={form.barcode} invalid={taken?.field === 'barcode'} onChange={(e) => set({ barcode: e.target.value })} />
                {!form.barcode && (
                  <Button variant="secondary" title="لمادة ليس عليها باركود من المصنع" onClick={() => set({ barcode: newBarcodes(materials, 1)[0] })}>
                    إنشاء
                  </Button>
                )}
              </div>
            )}
          </Field>
          <Field label="التصنيف" hint={categories.length === 0 ? 'أضف التصنيفات من زر «التصنيفات» في الصفحة.' : undefined}>
            {({ id }) => (
              <Select id={id} value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
                <option value="">بدون تصنيف</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {suppliers.length > 0 && (
            <Field label="المورد المعتاد">
              {({ id }) => (
                <Select id={id} value={form.supplierId} onChange={(e) => set({ supplierId: e.target.value })}>
                  <option value="">غير محدد</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
        </div>
        {!isKitKind(material.kind) && (
          <section aria-label="وحدات أخرى" className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-medium text-ink">وحدات أخرى تُشترى أو تُباع بها</h3>
                <p className="text-xs text-ink-muted">مثال: اللفة = 25 {material.unit || 'متر'}. يبقى الرصيد بوحدة المادة.</p>
              </div>
              <Button variant="soft" size="sm" icon={Plus} onClick={() => set({ altUnits: [...form.altUnits, { unit: '', factor: '' }] })}>
                إضافة وحدة
              </Button>
            </div>
            {form.altUnits.map((u, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 text-sm text-ink">
                <UnitSelect className="flex-1 basis-40" label={`الوحدة الأخرى ${i + 1}`} unit={u.unit} onChange={({ unit }) => setUnit(i, { unit })} />
                <span aria-hidden="true">=</span>
                <NumberInput dir="ltr" className="w-24 text-center" min={0} step="any" aria-label={`كم ${material.unit} في الوحدة ${i + 1}`} value={u.factor} onChange={(e) => setUnit(i, { factor: e.target.value })} />
                <span>{material.unit}</span>
                <IconButton icon={Trash2} variant="ghost" className="text-danger-ink" label={`حذف الوحدة ${i + 1}`} onClick={() => set({ altUnits: form.altUnits.filter((_, j) => j !== i) })} />
              </div>
            ))}
            {unitsProblem && <p className="text-xs text-danger-ink">اختر لكل وحدة اسماً غير «{material.unit}» ولا يتكرر، واكتب كم تساوي.</p>}
          </section>
        )}
        <Field label="الوصف">
          {({ id }) => <Textarea id={id} rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} />}
        </Field>
        {lastPurchase && (
          <p className="rounded-control bg-surface-muted px-3 py-2 text-sm text-ink">
            آخر شراء:{' '}
            <span className="font-bold tabular-nums" dir="ltr">
              {formatCurrency(lastPurchase.price)}
            </span>{' '}
            من «{lastPurchase.supplierName}» بتاريخ <span dir="ltr">{lastPurchase.date}</span>
          </p>
        )}
        <label className="flex items-start gap-3 min-h-11 cursor-pointer">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-brand-primary"
            checked={form.isActive}
            onChange={(e) => set({ isActive: e.target.checked })}
          />
          <span className="text-sm">
            <span className="block font-bold text-ink">المادة مفعّلة</span>
            <span className="block text-ink-muted">الموقوفة لا تُعرض عند الإضافة إلى تقدير أو فاتورة أو بيع، وتبقى في الوثائق السابقة.</span>
          </span>
        </label>
      </div>
    </Modal>
  );
}
