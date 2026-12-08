import { useEffect, useMemo, useState } from 'react';
import { Layers, Plus, Trash2, X } from 'lucide-react';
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
    const candidate = { id: draftId, name: name || 'المادة الجديدة', kind: 'kit', components, yieldQty, defaultPrice: 0 };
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
      kind: 'kit',
      components,
      yieldQty: normalizeYieldQty(yieldQty),
      defaultPrice: preview.cost ?? 0,
    };
    const ok = await onSave(kit);
    setSaving(false);
    if (ok) onClose();
  };

  const input = 'w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500';

  return (
    <div className="fixed inset-0 z-[110] bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="composite-modal-title"
        className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 p-4 border-b border-slate-200">
          <h2 id="composite-modal-title" className="font-black text-slate-800 flex items-center gap-2">
            <Layers className="w-5 h-5 text-amber-600" aria-hidden="true" />
            {material ? 'تعديل مادة مركبة' : 'مادة مركبة جديدة'}
          </h2>
          <button type="button" onClick={onClose} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <p className="text-xs text-slate-500 leading-relaxed">
            المادة المركبة تجمع عدة مواد في بند واحد (مثل طقم إكسسوارات). سعرها يُحسب تلقائياً من أسعار مكوناتها، ويتحدّث عند
            تغيّر أي منها، ويمكن استخدامها في التقديرات والفواتير كأي مادة.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-xs font-bold text-slate-600">الاسم الكامل (مطلوب)</span>
              <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: طقم إكسسوارات نافذة سحاب" />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-600">الاسم المختصر</span>
              <input className={input} value={shortName} onChange={(e) => setShortName(e.target.value)} placeholder="اختياري" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <div className="block min-w-0">
                <span className="text-xs font-bold text-slate-600">الوحدة</span>
                <UnitSelect
                  unit={unit}
                  unitCode={unitCode}
                  onChange={(u) => {
                    setUnit(u.unit);
                    setUnitCode(u.unitCode);
                  }}
                />
              </div>
              <label className="block">
                <span className="text-xs font-bold text-slate-600">المكونات تنتج</span>
                <input
                  className={`${input} tabular-nums`}
                  type="number"
                  min="0.001"
                  step="any"
                  value={yieldQty}
                  onChange={(e) => setYieldQty(e.target.value)}
                  title="كم وحدة من هذه المادة تنتجها الكميات أدناه"
                />
              </label>
            </div>
          </div>

          <div>
            <div className="text-sm font-bold text-slate-700 mb-2">
              المكونات <span className="text-xs font-normal text-slate-500">(لكل {normalizeYieldQty(yieldQty)} {unit || 'وحدة'})</span>
            </div>
            <ul className="space-y-2">
              {rows.map((r) => {
                const comp = byId.get(r.materialId);
                const line = comp ? round3(Number(comp.defaultPrice || 0) * (Number.parseFloat(r.qty) || 0)) : null;
                return (
                  <li key={r.key} className="flex flex-wrap sm:flex-nowrap items-center gap-2 rounded-lg border border-slate-200 p-2">
                    <select
                      className={`${input} flex-1 min-w-0 basis-full sm:basis-auto`}
                      value={r.materialId}
                      onChange={(e) => updateRow(r.key, { materialId: e.target.value })}
                      aria-label="المادة"
                    >
                      <option value="">اختر مادة…</option>
                      {options.map((m) => (
                        <option key={String(m.id)} value={normalizeMaterialId(m.id)}>
                          {m.name}
                          {m.kind === 'kit' ? ' (مركبة)' : ''} · {formatCurrency(m.defaultPrice)}/{m.unit || 'وحدة'}
                        </option>
                      ))}
                    </select>
                    <input
                      className={`${input} w-24 tabular-nums`}
                      type="number"
                      min="0"
                      step="any"
                      value={r.qty}
                      onChange={(e) => updateRow(r.key, { qty: e.target.value })}
                      aria-label="الكمية"
                    />
                    <span className="text-xs text-slate-500 w-14 truncate">{comp?.unit || ''}</span>
                    <span className="text-sm font-bold text-slate-700 tabular-nums w-24 text-end">
                      {line === null ? '—' : formatCurrency(line)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRows((prev) => (prev.length > 1 ? prev.filter((x) => x.key !== r.key) : [newRow()]))}
                      className="p-2 rounded text-red-500 hover:bg-red-50"
                      aria-label="حذف المكوّن"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, newRow()])}
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 hover:text-blue-700"
            >
              <Plus className="w-4 h-4" /> إضافة مكوّن
            </button>
          </div>

          {preview.error ? (
            <div role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm font-bold text-red-700">
              {preview.error}
            </div>
          ) : (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-600">تكلفة الوحدة المحسوبة</span>
              <span className="text-lg font-black text-slate-900 tabular-nums">
                {formatCurrency(preview.cost ?? 0)} <span className="text-xs text-slate-500">/ {unit || 'وحدة'}</span>
              </span>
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
            disabled={!canSave}
            className="px-6 py-2 rounded-lg font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? 'جارٍ الحفظ…' : 'حفظ المادة المركبة'}
          </button>
        </div>
      </div>
    </div>
  );
}
