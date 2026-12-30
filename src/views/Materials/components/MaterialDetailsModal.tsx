import { useState } from 'react';
import { Save } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../../components/ui/Field';
import { materialCodeOwner, materialCodeTakenMessage, type LastPurchase } from '../../../config/materialDetails';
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
  });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));

  const taken = materialCodeOwner({ id: material.id, code: form.code, barcode: form.barcode }, materials);
  const takenError = (field: 'code' | 'barcode') =>
    taken?.field === field ? materialCodeTakenMessage(field, taken.owner.name) : undefined;

  const handleSave = async () => {
    if (taken || saving) return;
    setSaving(true);
    const ok = await onSave({
      ...material,
      code: form.code.trim() || null,
      barcode: form.barcode.trim() || null,
      categoryId: form.categoryId || null,
      supplierId: form.supplierId || null,
      description: form.description.trim() || null,
      isActive: form.isActive,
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
          <Button icon={Save} loading={saving} disabled={!!taken} onClick={() => void handleSave()}>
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
              <Input id={id} dir="ltr" value={form.barcode} invalid={taken?.field === 'barcode'} onChange={(e) => set({ barcode: e.target.value })} />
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
