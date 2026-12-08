import { useEffect, useState } from 'react';
import { Plus, Ruler, Trash2, X } from 'lucide-react';
import type { InvoiceItem, MasterMaterial } from '../../../../types';
import {
  MAX_DIMENSION_ROWS,
  computeDimensionQty,
  formatDimensions,
  measureModeForUnit,
  normalizeDimensionRows,
  normalizePriceTiers,
  type DimensionRow,
  type MeasureMode,
} from '../../../../config/linePricing';

interface InvoiceLinePricingControlsProps {
  item: InvoiceItem;
  material?: MasterMaterial;
  onPatch: (patch: Partial<InvoiceItem>) => void;
}

/**
 * Per-unit pricing helpers under an editable invoice line: pick the material grade (fills the unit
 * price) and, for m² / m lines, compute the quantity from measured pieces.
 */
export function InvoiceLinePricingControls({ item, material, onPatch }: InvoiceLinePricingControlsProps) {
  const tiers = normalizePriceTiers(material?.priceTiers);
  const mode = measureModeForUnit(item.unit, item.unitCode);
  const dims = normalizeDimensionRows(item.dimensions, mode);
  const [open, setOpen] = useState(false);

  if (tiers.length === 0 && !mode) return null;

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
      {tiers.length > 0 && (
        <select
          aria-label="درجة الخامة"
          className="p-1.5 border border-indigo-200 bg-indigo-50 text-indigo-800 rounded font-bold outline-none"
          value={item.priceTier && tiers.some((t) => t.name === item.priceTier) ? item.priceTier : ''}
          onChange={(e) => {
            const tier = tiers.find((t) => t.name === e.target.value);
            onPatch(tier ? { priceTier: tier.name, sellPrice: tier.price } : { priceTier: undefined });
          }}
        >
          <option value="">الدرجة: سعر يدوي</option>
          {tiers.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name} · {t.price}
            </option>
          ))}
        </select>
      )}
      {mode && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1 p-1.5 rounded border border-amber-200 bg-amber-50 text-amber-800 font-bold hover:bg-amber-100"
          title={mode === 'area' ? 'احسب المساحة من العرض × الارتفاع' : 'احسب الطول من القياسات'}
        >
          <Ruler className="w-3.5 h-3.5" aria-hidden="true" />
          {dims.length > 0 ? `القياسات (${dims.length})` : 'احسب من القياسات'}
        </button>
      )}
      {dims.length > 0 && (
        <span className="text-slate-500 tabular-nums truncate max-w-full" dir="rtl">
          {formatDimensions(dims, mode)} سم
        </span>
      )}
      {open && mode && (
        <DimensionsModal
          mode={mode}
          unitLabel={item.unit || (mode === 'area' ? 'م²' : 'متر')}
          initial={dims}
          onClose={() => setOpen(false)}
          onApply={(rows) => {
            onPatch(
              rows.length > 0
                ? { dimensions: rows, requestedQty: computeDimensionQty(rows, mode) }
                : { dimensions: undefined }
            );
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

interface DraftRow {
  key: number;
  label: string;
  width: string;
  height: string;
  count: string;
}
let seq = 0;
const draft = (r?: DimensionRow): DraftRow => ({
  key: ++seq,
  label: r?.label ?? '',
  width: r ? String(r.width) : '',
  height: r?.height ? String(r.height) : '',
  count: r ? String(r.count) : '1',
});

function DimensionsModal({
  mode,
  unitLabel,
  initial,
  onClose,
  onApply,
}: {
  mode: Exclude<MeasureMode, null>;
  unitLabel: string;
  initial: DimensionRow[];
  onClose: () => void;
  onApply: (rows: DimensionRow[]) => void;
}) {
  const [rows, setRows] = useState<DraftRow[]>(() => (initial.length > 0 ? initial.map(draft) : [draft()]));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const parsed = normalizeDimensionRows(rows, mode);
  const total = computeDimensionQty(parsed, mode);
  const set = (key: number, patch: Partial<DraftRow>) => setRows((p) => p.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const cell = 'min-w-0 w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500 tabular-nums text-center';

  return (
    <div className="fixed inset-0 z-[110] bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dims-title"
        className="bg-white w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92dvh] flex flex-col text-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 p-4 border-b border-slate-200">
          <h2 id="dims-title" className="font-black text-slate-800 flex items-center gap-2">
            <Ruler className="w-5 h-5 text-amber-600" aria-hidden="true" />
            {mode === 'area' ? 'حساب المساحة من القياسات' : 'حساب الطول من القياسات'}
          </h2>
          <button type="button" onClick={onClose} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2">
          <p className="text-xs text-slate-500">
            القياسات بالسنتيمتر. الكمية = {mode === 'area' ? 'العرض × الارتفاع × العدد ÷ 10000' : 'الطول × العدد ÷ 100'}.
          </p>
          <div className={`grid gap-2 text-xs font-bold text-slate-500 ${mode === 'area' ? 'grid-cols-[1fr_4.5rem_4.5rem_3.5rem_2rem]' : 'grid-cols-[1fr_5rem_3.5rem_2rem]'}`}>
            <span>الوصف (اختياري)</span>
            <span className="text-center">{mode === 'area' ? 'العرض' : 'الطول'}</span>
            {mode === 'area' && <span className="text-center">الارتفاع</span>}
            <span className="text-center">العدد</span>
            <span />
          </div>
          {rows.map((r) => (
            <div
              key={r.key}
              className={`grid gap-2 items-center ${mode === 'area' ? 'grid-cols-[1fr_4.5rem_4.5rem_3.5rem_2rem]' : 'grid-cols-[1fr_5rem_3.5rem_2rem]'}`}
            >
              <input className={`${cell} text-start`} placeholder="نافذة الصالة" aria-label="الوصف" value={r.label} onChange={(e) => set(r.key, { label: e.target.value })} />
              <input className={cell} type="number" min="0" step="any" aria-label={mode === 'area' ? 'العرض بالسنتيمتر' : 'الطول بالسنتيمتر'} value={r.width} onChange={(e) => set(r.key, { width: e.target.value })} />
              {mode === 'area' && (
                <input className={cell} type="number" min="0" step="any" aria-label="الارتفاع بالسنتيمتر" value={r.height} onChange={(e) => set(r.key, { height: e.target.value })} />
              )}
              <input className={cell} type="number" min="1" step="1" aria-label="العدد" value={r.count} onChange={(e) => set(r.key, { count: e.target.value })} />
              <button
                type="button"
                onClick={() => setRows((p) => (p.length > 1 ? p.filter((x) => x.key !== r.key) : [draft()]))}
                className="p-1.5 rounded text-red-500 hover:bg-red-50"
                aria-label="حذف القياس"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {rows.length < MAX_DIMENSION_ROWS && (
            <button
              type="button"
              onClick={() => setRows((p) => [...p, draft()])}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 hover:text-blue-700"
            >
              <Plus className="w-4 h-4" /> إضافة قياس
            </button>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 flex flex-wrap items-center gap-3 justify-between">
          <span className="font-bold text-slate-700">
            الكمية: <span className="text-lg font-black tabular-nums">{total}</span> {unitLabel}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg font-bold text-slate-600 hover:bg-slate-100">
              إلغاء
            </button>
            <button
              type="button"
              onClick={() => onApply(parsed)}
              className="px-5 py-2 rounded-lg font-bold bg-blue-600 text-white hover:bg-blue-700"
            >
              اعتماد الكمية
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
