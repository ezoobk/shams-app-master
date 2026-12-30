import type { MasterMaterial } from '../types';
import { cleanMaterialCode } from './materialDetails';

/** Bar and space widths of Code 128, by symbol value; 103-105 start a code set and 106 ends the code. */
export const CODE128_WIDTHS =
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(
    ' '
  );
const START_B = 104;
const START_C = 105;
const STOP = 106;

/** Symbol values of a text, check symbol included; null when it has letters Code 128 cannot hold (Arabic). */
export function code128Values(text: string): number[] | null {
  if (!/^[\x20-\x7e]{1,60}$/.test(text)) return null;
  const pairs = /^(\d\d)+$/.test(text);
  const data = pairs ? text.match(/\d\d/g)!.map(Number) : [...text].map((c) => c.charCodeAt(0) - 32);
  const start = pairs ? START_C : START_B;
  const check = data.reduce((sum, v, i) => sum + v * (i + 1), start) % 103;
  return [start, ...data, check, STOP];
}

/** The bars as a picture that stretches to its box, with the empty margin readers need on both sides. */
export function code128Svg(text: string): string | null {
  const values = code128Values(text);
  if (!values) return null;
  const quiet = 10;
  let x = quiet;
  let bars = '';
  for (const widths of values.map((v) => CODE128_WIDTHS[v])) {
    [...widths].forEach((w, i) => {
      if (i % 2 === 0) bars += `M${x} 0h${w}v1h-${w}z`;
      x += Number(w);
    });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + quiet} 1" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${bars}"/></svg>`;
}

type Coded = Pick<MasterMaterial, 'code' | 'barcode'>;

/** The material whose barcode, or else whose code, is exactly what was scanned. */
export function materialByCode<T extends Coded>(scanned: unknown, materials: ReadonlyArray<T>): T | null {
  const text = cleanMaterialCode(scanned)?.toLowerCase();
  if (!text) return null;
  const has = (field: keyof Coded) => materials.find((m) => cleanMaterialCode(m[field])?.toLowerCase() === text);
  return has('barcode') ?? has('code') ?? null;
}

/** Numbers for materials that came without a barcode: eight digits from 20000001, none of them in use. */
export function newBarcodes(materials: ReadonlyArray<Coded>, count: number): string[] {
  const used = new Set(materials.flatMap((m) => [m.barcode, m.code]).map((c) => cleanMaterialCode(c)));
  const last = Math.max(20_000_000, ...[...used].filter((c): c is string => !!c && /^2\d{7}$/.test(c)).map(Number));
  return Array.from({ length: count }, (_, i) => String(last + 1 + i));
}
