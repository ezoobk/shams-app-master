/**
 * Standard units of measure. A material keeps its display text in `unit` (used by estimates, invoices
 * and prints) and its normalized code in `unitCode`, so quantities can later be summed and converted
 * (inventory, per-unit pricing). Unknown free-text units keep `unitCode = null` ("custom").
 * Shared by the API server and the web client.
 */

export type UnitDimension = 'count' | 'length' | 'area' | 'volume' | 'weight' | 'time';

export interface UnitDef {
  code: string;
  /** Canonical Arabic label stored in `unit`. */
  labelAr: string;
  dimension: UnitDimension;
  /** Other spellings users type; matched after normalizeUnitText. */
  aliases: readonly string[];
}

export const UNITS: readonly UnitDef[] = [
  { code: 'pcs', labelAr: 'قطعة', dimension: 'count', aliases: ['ق', 'قطع', 'قطعه', 'حبة', 'حبه', 'عدد', 'pcs', 'pc', 'piece'] },
  { code: 'set', labelAr: 'طقم', dimension: 'count', aliases: ['اطقم', 'مجموعة', 'مجموعه', 'set', 'kit'] },
  { code: 'item', labelAr: 'بند', dimension: 'count', aliases: ['مقطوعية', 'مقطوعيه', 'item', 'lump'] },
  { code: 'sheet', labelAr: 'لوح', dimension: 'count', aliases: ['الواح', 'ألواح', 'شيت', 'صفيحة', 'صفيحه', 'sheet'] },
  { code: 'bag', labelAr: 'كيس', dimension: 'count', aliases: ['اكياس', 'شوال', 'bag'] },
  { code: 'box', labelAr: 'علبة', dimension: 'count', aliases: ['علبه', 'كرتونة', 'كرتونه', 'كرتون', 'box'] },
  { code: 'roll', labelAr: 'لفة', dimension: 'count', aliases: ['لفه', 'رول', 'roll'] },
  { code: 'm', labelAr: 'متر', dimension: 'length', aliases: ['م', 'متر طولي', 'م ط', 'مط', 'م.ط', 'امتار', 'أمتار', 'm', 'meter', 'metre', 'lm'] },
  { code: 'cm', labelAr: 'سم', dimension: 'length', aliases: ['سنتيمتر', 'سنتي', 'cm'] },
  { code: 'm2', labelAr: 'م²', dimension: 'area', aliases: ['م2', 'م٢', 'متر مربع', 'مربع', 'm2', 'm²', 'sqm'] },
  { code: 'm3', labelAr: 'م³', dimension: 'volume', aliases: ['م3', 'م٣', 'متر مكعب', 'مكعب', 'm3', 'm³'] },
  { code: 'l', labelAr: 'لتر', dimension: 'volume', aliases: ['ل', 'لترات', 'litre', 'liter', 'l', 'ltr'] },
  { code: 'kg', labelAr: 'كجم', dimension: 'weight', aliases: ['كغ', 'كجم', 'كيلو', 'كيلوجرام', 'كيلوغرام', 'كلغ', 'kg', 'kilo'] },
  { code: 'ton', labelAr: 'طن', dimension: 'weight', aliases: ['اطنان', 'ton', 't'] },
  { code: 'hour', labelAr: 'ساعة', dimension: 'time', aliases: ['ساعه', 'ساعات', 'س', 'hour', 'hr', 'h'] },
  { code: 'day', labelAr: 'يوم', dimension: 'time', aliases: ['ايام', 'أيام', 'day'] },
];

export const UNIT_DIMENSION_LABELS_AR: Record<UnitDimension, string> = {
  count: 'عدد',
  length: 'طول',
  area: 'مساحة',
  volume: 'حجم',
  weight: 'وزن',
  time: 'وقت',
};

const UNIT_BY_CODE = new Map(UNITS.map((u) => [u.code, u]));

/** Lower-cases, trims, unifies Arabic letter variants and drops tatweel/dots/extra spaces. */
export function normalizeUnitText(text: unknown): string {
  return String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/[ـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/[.،,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const UNIT_BY_ALIAS = (() => {
  const map = new Map<string, string>();
  for (const u of UNITS) {
    for (const alias of [u.labelAr, u.code, ...u.aliases]) {
      const key = normalizeUnitText(alias);
      if (key && !map.has(key)) map.set(key, u.code);
    }
  }
  return map;
})();

export function isUnitCode(code: unknown): code is string {
  return typeof code === 'string' && UNIT_BY_CODE.has(code);
}

export function getUnit(code: unknown): UnitDef | null {
  return typeof code === 'string' ? (UNIT_BY_CODE.get(code) ?? null) : null;
}

/** Standard unit code for free text ("ق" → "pcs", "متر مربع" → "m2"), or null when unknown. */
export function resolveUnitCode(text: unknown): string | null {
  const key = normalizeUnitText(text);
  return key ? (UNIT_BY_ALIAS.get(key) ?? null) : null;
}

/**
 * Normalizes a `{ unit, unitCode }` pair: a valid code wins and sets the canonical label; otherwise the
 * code is resolved from the text. Unknown text is kept as-is with a null code.
 */
export function normalizeUnitPair(unit: unknown, unitCode: unknown): { unit: string; unitCode: string | null } {
  const byCode = getUnit(unitCode);
  if (byCode) return { unit: byCode.labelAr, unitCode: byCode.code };
  const code = resolveUnitCode(unit);
  if (code) return { unit: UNIT_BY_CODE.get(code)!.labelAr, unitCode: code };
  return { unit: String(unit ?? '').trim(), unitCode: null };
}
