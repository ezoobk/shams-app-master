import { useState } from 'react';
import { Plus, Ruler, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Input, Select } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
import type { InvoiceItem, MasterMaterial } from '../../../../types';
import { normalizeMaterialId } from '../../../../config/compositeMaterials';
import { altUnitFactor, materialUnits, priceInUnit, sameUnit } from '../../../../config/materialDetails';
import { normalizeUnitPair } from '../../../../config/units';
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
/** A material sold in several units has its unit chosen from «وحدة البيع», which changes the price with it; typed, it would not. */
export const unitIsChosen = (
  item: { isMaterial?: boolean; materialId?: unknown },
  materialsById: ReadonlyMap<string, Pick<MasterMaterial, 'altUnits'>>
): boolean => !!item.isMaterial && !!materialsById.get(normalizeMaterialId(item.materialId))?.altUnits?.length;

export function InvoiceLinePricingControls({ item, material, onPatch }: InvoiceLinePricingControlsProps) {
  const tiers = normalizePriceTiers(material?.priceTiers);
  const mode = measureModeForUnit(item.unit, item.unitCode);
  const dims = normalizeDimensionRows(item.dimensions, mode);
  const [open, setOpen] = useState(false);

  const units = material?.altUnits?.length ? materialUnits(material) : [];
  const factor = material ? altUnitFactor(item.unit, material) : 1;
  const inUnit = (price: number) => Math.round(price * factor * 1000) / 1000;

  if (tiers.length === 0 && !mode && units.length === 0) return null;

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
      {units.length > 0 && material && (
        <Select
          aria-label="وحدة البيع"
          className="w-auto text-xs font-semibold"
          value={units.find((u) => sameUnit(u, item.unit)) ?? ''}
          onChange={(e) => {
            const next = e.target.value;
            if (!next) return;
            onPatch({
              ...normalizeUnitPair(next, null),
              dimensions: undefined,
              sellPrice: priceInUnit(item.sellPrice, item.unit, next, material, [material.defaultPrice, ...tiers.map((t) => t.price)]),
            });
          }}
        >
          {!units.some((u) => sameUnit(u, item.unit)) && <option value="">الوحدة: {item.unit}</option>}
          {units.map((u) => (
            <option key={u} value={u}>
              {sameUnit(u, material.unit) ? u : `${u} (${altUnitFactor(u, material)} ${material.unit})`}
            </option>
          ))}
        </Select>
      )}
      {tiers.length > 0 && (
        <Select
          aria-label="درجة الخامة"
          className="w-auto text-xs font-semibold"
          value={item.priceTier && tiers.some((t) => t.name === item.priceTier) ? item.priceTier : ''}
          onChange={(e) => {
            const tier = tiers.find((t) => t.name === e.target.value);
            onPatch(tier ? { priceTier: tier.name, sellPrice: inUnit(tier.price) } : { priceTier: undefined });
          }}
        >
          <option value="">الدرجة: سعر يدوي</option>
          {tiers.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name} · {inUnit(t.price)}
            </option>
          ))}
        </Select>
      )}
      {mode && (
        <Button
          variant="soft"
          size="sm"
          icon={Ruler}
          onClick={() => setOpen(true)}
          title={mode === 'area' ? 'احسب المساحة من العرض × الارتفاع' : 'احسب الطول من القياسات'}
        >
          {dims.length > 0 ? `القياسات (${dims.length})` : 'احسب من القياسات'}
        </Button>
      )}
      {dims.length > 0 && (
        <span className="text-ink-muted tabular-nums truncate max-w-full">{formatDimensions(dims, mode)} سم</span>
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
                : { dimensions: undefined },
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

  const parsed = normalizeDimensionRows(rows, mode);
  const total = computeDimensionQty(parsed, mode);
  const set = (key: number, patch: Partial<DraftRow>) =>
    setRows((p) => p.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const cols = mode === 'area' ? 'grid-cols-[1fr_4.5rem_4.5rem_3.5rem_2.5rem]' : 'grid-cols-[1fr_5rem_3.5rem_2.5rem]';
  const num = 'min-w-0 px-1.5 text-center tabular-nums';

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Ruler className="w-5 h-5 text-brand-primary" aria-hidden="true" />
          {mode === 'area' ? 'حساب المساحة من القياسات' : 'حساب الطول من القياسات'}
        </span>
      }
      description={`القياسات بالسنتيمتر. الكمية = ${
        mode === 'area' ? 'العرض × الارتفاع × العدد ÷ 10000' : 'الطول × العدد ÷ 100'
      }.`}
      footer={
        <div className="flex flex-wrap items-center gap-3 justify-between w-full">
          <span className="font-semibold text-ink">
            الكمية: <span className="text-lg font-bold tabular-nums">{total}</span> {unitLabel}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              إلغاء
            </Button>
            <Button onClick={() => onApply(parsed)}>اعتماد الكمية</Button>
          </div>
        </div>
      }
    >
      <div className="space-y-2 text-sm">
        <div className={`grid gap-2 text-xs font-medium text-ink-muted ${cols}`}>
          <span>الوصف (اختياري)</span>
          <span className="text-center">{mode === 'area' ? 'العرض' : 'الطول'}</span>
          {mode === 'area' && <span className="text-center">الارتفاع</span>}
          <span className="text-center">العدد</span>
          <span />
        </div>
        {rows.map((r) => (
          <div key={r.key} className={`grid gap-2 items-center ${cols}`}>
            <Input
              className="min-w-0"
              placeholder="نافذة الصالة"
              aria-label="الوصف"
              value={r.label}
              onChange={(e) => set(r.key, { label: e.target.value })}
            />
            <Input
              className={num}
              type="number"
              min="0"
              step="any"
              dir="ltr"
              aria-label={mode === 'area' ? 'العرض بالسنتيمتر' : 'الطول بالسنتيمتر'}
              value={r.width}
              onChange={(e) => set(r.key, { width: e.target.value })}
            />
            {mode === 'area' && (
              <Input
                className={num}
                type="number"
                min="0"
                step="any"
                dir="ltr"
                aria-label="الارتفاع بالسنتيمتر"
                value={r.height}
                onChange={(e) => set(r.key, { height: e.target.value })}
              />
            )}
            <Input
              className={num}
              type="number"
              min="1"
              step="1"
              dir="ltr"
              aria-label="العدد"
              value={r.count}
              onChange={(e) => set(r.key, { count: e.target.value })}
            />
            <IconButton
              icon={Trash2}
              label="حذف القياس"
              onClick={() => setRows((p) => (p.length > 1 ? p.filter((x) => x.key !== r.key) : [draft()]))}
              className="hover:text-danger-ink hover:bg-danger-soft"
            />
          </div>
        ))}
        {rows.length < MAX_DIMENSION_ROWS && (
          <Button
            variant="ghost"
            size="sm"
            icon={Plus}
            onClick={() => setRows((p) => [...p, draft()])}
            className="text-brand-ink"
          >
            إضافة قياس
          </Button>
        )}
      </div>
    </Modal>
  );
}
