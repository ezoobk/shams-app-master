/**
 * Per-unit pricing helpers shared by the materials page and the invoice editor:
 * - price tiers: one material, several sell prices by material grade ("عادي", "ممتاز", …);
 * - dimensions: an invoice line's quantity computed from measured pieces (width × height × count for
 *   m², length × count for m), so workshops that price by the meter don't need a calculator.
 */
import { getUnit, resolveUnitCode } from './units';

export interface PriceTier {
  name: string;
  price: number;
}

/** One measured piece on an invoice line, in centimetres. `height` is ignored for length units. */
export interface DimensionRow {
  width: number;
  height?: number;
  count: number;
  label?: string;
}

export const MAX_PRICE_TIERS = 8;
export const MAX_DIMENSION_ROWS = 100;

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Drops blank/duplicate tier names and negative prices; keeps order; caps the list. */
export function normalizePriceTiers(raw: unknown): PriceTier[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: PriceTier[] = [];
  for (const t of raw) {
    if (!t || typeof t !== 'object') continue;
    const name = String((t as { name?: unknown }).name ?? '').trim();
    const price = num((t as { price?: unknown }).price);
    if (!name || price < 0 || seen.has(name)) continue;
    seen.add(name);
    out.push({ name, price: round3(price) });
    if (out.length >= MAX_PRICE_TIERS) break;
  }
  return out;
}

export type MeasureMode = 'area' | 'length' | null;

/** Which dimension calculator fits a unit: m² → width×height, m → length; others → none. */
export function measureModeForUnit(unit: unknown, unitCode?: unknown): MeasureMode {
  const code = getUnit(unitCode)?.code ?? resolveUnitCode(unit);
  if (code === 'm2') return 'area';
  if (code === 'm') return 'length';
  return null;
}

export function normalizeDimensionRows(raw: unknown, mode: MeasureMode): DimensionRow[] {
  if (!Array.isArray(raw) || !mode) return [];
  const out: DimensionRow[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const width = num(o.width);
    const height = num(o.height);
    const count = num(o.count) || 1;
    if (width <= 0 || count <= 0 || (mode === 'area' && height <= 0)) continue;
    const label = typeof o.label === 'string' && o.label.trim() ? o.label.trim() : undefined;
    out.push({ width, ...(mode === 'area' ? { height } : {}), count, ...(label ? { label } : {}) });
    if (out.length >= MAX_DIMENSION_ROWS) break;
  }
  return out;
}

export const NEGATIVE_PRICE_ERROR = 'السعر لا يمكن أن يكون سالباً. أدخل صفراً أو أكثر.';

/** Line quantity in the unit (m² or m) from pieces measured in cm, rounded to 3 decimals. */
export function computeDimensionQty(rows: readonly DimensionRow[], mode: MeasureMode): number {
  if (!mode) return 0;
  let total = 0;
  for (const r of rows) {
    total += mode === 'area' ? ((r.width * (r.height ?? 0)) / 10000) * r.count : (r.width / 100) * r.count;
  }
  return round3(total);
}

/** Short printable summary: "120×150 ×2، 80×100" (cm). */
export function formatDimensions(rows: readonly DimensionRow[], mode: MeasureMode): string {
  return rows
    .map((r) => {
      const size = mode === 'area' ? `${r.width}×${r.height ?? 0}` : `${r.width}`;
      const count = r.count !== 1 ? ` ×${r.count}` : '';
      return `${r.label ? `${r.label}: ` : ''}${size}${count}`;
    })
    .join('، ');
}
