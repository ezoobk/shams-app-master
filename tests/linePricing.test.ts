import { describe, expect, it } from 'vitest';
import {
  computeDimensionQty,
  formatDimensions,
  measureModeForUnit,
  normalizeDimensionRows,
  normalizePriceTiers,
} from '../src/config/linePricing';

describe('line pricing', () => {
  it('normalizes price tiers', () => {
    expect(
      normalizePriceTiers([{ name: ' عادي ', price: '120' }, { name: 'عادي', price: 5 }, { name: '', price: 3 }, { name: 'سالب', price: -1 }, { name: 'ممتاز', price: 160.5 }])
    ).toEqual([
      { name: 'عادي', price: 120 },
      { name: 'ممتاز', price: 160.5 },
    ]);
  });

  it('picks the measuring mode from the unit', () => {
    expect(measureModeForUnit('م²')).toBe('area');
    expect(measureModeForUnit('متر مربع')).toBe('area');
    expect(measureModeForUnit('anything', 'm')).toBe('length');
    expect(measureModeForUnit('قطعة')).toBeNull();
  });

  it('computes area and length quantities from cm measurements', () => {
    const area = normalizeDimensionRows(
      [{ width: 120, height: 150, count: 2, label: 'غرفة' }, { width: '80', height: '100', count: '' }, { width: 50, height: 0, count: 1 }],
      'area'
    );
    expect(area).toHaveLength(2);
    expect(computeDimensionQty(area, 'area')).toBe(4.4);
    expect(formatDimensions(area, 'area')).toBe('غرفة: 120×150 ×2، 80×100');
    const len = normalizeDimensionRows([{ width: 250, count: 3 }], 'length');
    expect(computeDimensionQty(len, 'length')).toBe(7.5);
  });
});
