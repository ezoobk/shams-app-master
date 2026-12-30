import { describe, expect, it } from 'vitest';
import { CODE128_WIDTHS, code128Svg, code128Values, materialByCode, newBarcodes } from '../src/config/barcode';

describe('Code 128', () => {
  it('has a different pattern for every symbol, each 11 wide and the stop 13', () => {
    expect(CODE128_WIDTHS).toHaveLength(107);
    expect(new Set(CODE128_WIDTHS).size).toBe(107);
    const width = (w: string) => [...w].reduce((s, d) => s + Number(d), 0);
    expect(CODE128_WIDTHS.slice(0, 106).every((w) => w.length === 6 && width(w) === 11)).toBe(true);
    expect(width(CODE128_WIDTHS[106])).toBe(13);
    // Bars of every symbol add up to an even width: a wrong digit in the table breaks this.
    expect(CODE128_WIDTHS.slice(0, 106).every((w) => (Number(w[0]) + Number(w[2]) + Number(w[4])) % 2 === 0)).toBe(true);
  });

  it('adds the check symbol', () => {
    // 104 + 48·1 + 42·2 + 42·3 + 17·4 + 18·5 + 19·6 + 35·7 = 879, and 879 mod 103 = 55.
    expect(code128Values('PJJ123C')).toEqual([104, 48, 42, 42, 17, 18, 19, 35, 55, 106]);
    expect(code128Values('20000001')).toEqual([105, 20, 0, 0, 1, (105 + 20 + 4) % 103, 106]);
  });

  it('refuses what it cannot hold', () => {
    expect(code128Values('حديد')).toBeNull();
    expect(code128Svg('')).toBeNull();
    expect(code128Svg('20000001')).toContain(`viewBox="0 0 ${20 + 6 * 11 + 13} 1"`);
  });
});

describe('scanning', () => {
  const list = [
    { code: '20000001', barcode: null },
    { code: 'A-1', barcode: '20000001' },
    { code: 'B-2', barcode: '20000007' },
  ];
  it('finds the exact barcode before the code, in any case', () => {
    expect(materialByCode(' 20000001 ', list)).toBe(list[1]);
    expect(materialByCode('b-2', list)).toBe(list[2]);
    expect(materialByCode('2000', list)).toBeNull();
    expect(materialByCode('', list)).toBeNull();
  });
  it('gives numbers after the last one used', () => {
    expect(newBarcodes([], 1)).toEqual(['20000001']);
    expect(newBarcodes(list, 2)).toEqual(['20000008', '20000009']);
  });
});
