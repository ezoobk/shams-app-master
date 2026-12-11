import { describe, expect, it } from 'vitest';
import { normalizeUnitPair, resolveUnitCode } from '../src/config/units';

describe('standard units', () => {
  it('resolves common Arabic spellings to standard codes', () => {
    expect(resolveUnitCode('ق')).toBe('pcs');
    expect(resolveUnitCode(' متر ')).toBe('m');
    expect(resolveUnitCode('م.ط')).toBe('m');
    expect(resolveUnitCode('متر مربع')).toBe('m2');
    expect(resolveUnitCode('م٢')).toBe('m2');
    expect(resolveUnitCode('كيلو')).toBe('kg');
    expect(resolveUnitCode('كغ')).toBe('kg');
    expect(resolveUnitCode('ش')).toBeNull();
    expect(resolveUnitCode('')).toBeNull();
  });

  it('normalizes unit/code pairs (code wins, text resolved, unknown kept)', () => {
    expect(normalizeUnitPair('anything', 'm2')).toEqual({ unit: 'م²', unitCode: 'm2' });
    expect(normalizeUnitPair('قطع', null)).toEqual({ unit: 'قطعة', unitCode: 'pcs' });
    expect(normalizeUnitPair(' برميل ', 'bogus')).toEqual({ unit: 'برميل', unitCode: null });
  });
});
