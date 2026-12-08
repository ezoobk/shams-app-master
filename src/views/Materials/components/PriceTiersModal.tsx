import { useEffect, useState } from 'react';
import { Plus, Tags, Trash2, X } from 'lucide-react';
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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

  const input = 'min-w-0 p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500';

  return (
    <div className="fixed inset-0 z-[110] bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tiers-modal-title"
        className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 p-4 border-b border-slate-200">
          <h2 id="tiers-modal-title" className="font-black text-slate-800 flex items-center gap-2 min-w-0">
            <Tags className="w-5 h-5 text-indigo-600 shrink-0" aria-hidden="true" />
            <span className="truncate">أسعار البيع حسب الدرجة: {material.name}</span>
          </h2>
          <button type="button" onClick={onClose} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <p className="text-xs text-slate-500 leading-relaxed">
            عند إضافة هذه المادة إلى فاتورة تختار الدرجة فيُعبّأ سعر الوحدة تلقائياً. السعر المرجعي ({formatCurrency(material.defaultPrice)}/
            {material.unit || 'وحدة'}) يبقى كما هو للتقديرات. اترك القائمة فارغة لإلغاء الدرجات.
          </p>
          <ul className="space-y-2">
            {rows.map((r) => (
              <li key={r.key} className="flex items-center gap-2">
                <input
                  className={`${input} flex-1`}
                  placeholder="اسم الدرجة (مثل: ممتاز)"
                  aria-label="اسم الدرجة"
                  value={r.name}
                  onChange={(e) => setRows((prev) => prev.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))}
                />
                <input
                  className={`${input} w-28 tabular-nums`}
                  type="number"
                  min="0"
                  step="any"
                  placeholder="السعر"
                  aria-label="سعر الوحدة"
                  value={r.price}
                  onChange={(e) => setRows((prev) => prev.map((x) => (x.key === r.key ? { ...x, price: e.target.value } : x)))}
                />
                <button
                  type="button"
                  onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                  className="p-2 rounded text-red-500 hover:bg-red-50"
                  aria-label="حذف الدرجة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
          {rows.length < MAX_PRICE_TIERS && (
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, row()])}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 hover:text-blue-700"
            >
              <Plus className="w-4 h-4" /> إضافة درجة
            </button>
          )}
          {(duplicate || incomplete) && (
            <div role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm font-bold text-red-700">
              {duplicate ? `اسم الدرجة «${duplicate}» مكرر.` : 'أدخل سعراً لكل درجة لها اسم.'}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg font-bold text-slate-600 hover:bg-slate-100">
            إلغاء
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!!duplicate || incomplete || saving}
            className="px-6 py-2 rounded-lg font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'جارٍ الحفظ…' : 'حفظ الأسعار'}
          </button>
        </div>
      </div>
    </div>
  );
}
