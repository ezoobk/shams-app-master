import { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Field';
import type { MasterMaterial } from '../../../types';
import { MAX_PRICE_TIERS, normalizePriceTiers } from '../../../config/linePricing';
import { formatCurrency } from '../../../utils/formatters';

interface PriceTiersModalProps {
  material: MasterMaterial;
  onClose: () => void;
  onSave: (material: MasterMaterial) => Promise<boolean>;
}

interface Row {
  key: number;
  name: string;
  price: string;
}

let seq = 0;
const row = (name = '', price = ''): Row => ({ key: ++seq, name, price });

/** Edit a material's sell prices by grade (عادي / ممتاز / …), offered as choices on invoice lines. */
export function PriceTiersModal({ material, onClose, onSave }: PriceTiersModalProps) {
  const [rows, setRows] = useState<Row[]>(() => {
    const tiers = normalizePriceTiers(material.priceTiers);
    return tiers.length > 0 ? tiers.map((t) => row(t.name, String(t.price))) : [row('عادي'), row('ممتاز')];
  });
  const [saving, setSaving] = useState(false);

  const names = rows.map((r) => r.name.trim()).filter(Boolean);
  const duplicate = names.find((n, i) => names.indexOf(n) !== i);
  const tiers = normalizePriceTiers(rows.map((r) => ({ name: r.name, price: r.price })));
  const incomplete = rows.some((r) => r.name.trim() !== '' && r.price.trim() === '');

  const handleSave = async () => {
    if (duplicate || incomplete || saving) return;
    setSaving(true);
    const ok = await onSave({ ...material, priceTiers: tiers });
    setSaving(false);
    if (ok) onClose();
  };

  const updateRow = (key: number, patch: Partial<Row>) => setRows((prev) => prev.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`أسعار البيع حسب الدرجة: ${material.name}`}
      description={
        <>
          عند إضافة هذه المادة إلى فاتورة تختار الدرجة فيُعبّأ سعر الوحدة تلقائياً. السعر المرجعي (
          <span dir="ltr">{formatCurrency(material.defaultPrice)}</span>/{material.unit || 'وحدة'}) يبقى كما هو للتقديرات. اترك القائمة
          فارغة لإلغاء الدرجات.
        </>
      }
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} loading={saving} disabled={!!duplicate || incomplete} onClick={() => void handleSave()}>
            {saving ? 'جارٍ الحفظ…' : 'حفظ الأسعار'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {rows.length > 0 && (
          <div className="flex items-center gap-2 text-xs font-bold text-ink-muted px-0.5">
            <span className="flex-1">اسم الدرجة</span>
            <span className="w-28">سعر الوحدة</span>
            <span className="w-8" aria-hidden="true" />
          </div>
        )}
        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.key} className="flex items-center gap-2">
              <Input
                className="flex-1 min-w-0"
                placeholder="اسم الدرجة (مثل: ممتاز)"
                aria-label={`اسم الدرجة ${i + 1}`}
                value={r.name}
                onChange={(e) => updateRow(r.key, { name: e.target.value })}
              />
              <Input
                className="w-28 tabular-nums"
                type="number"
                min="0"
                step="any"
                dir="ltr"
                placeholder="السعر"
                aria-label={`سعر الدرجة ${i + 1}`}
                value={r.price}
                onChange={(e) => updateRow(r.key, { price: e.target.value })}
              />
              <IconButton
                icon={Trash2}
                size="sm"
                label={`حذف الدرجة ${r.name || i + 1}`}
                onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
              />
            </li>
          ))}
        </ul>
        {rows.length < MAX_PRICE_TIERS && (
          <Button variant="ghost" size="sm" icon={Plus} onClick={() => setRows((prev) => [...prev, row()])}>
            إضافة درجة
          </Button>
        )}
        {(duplicate || incomplete) && (
          <div role="alert" className="rounded-control bg-danger-soft p-3 text-sm font-bold text-danger-ink">
            {duplicate ? `اسم الدرجة «${duplicate}» مكرر.` : 'أدخل سعراً لكل درجة لها اسم.'}
          </div>
        )}
      </div>
    </Modal>
  );
}
