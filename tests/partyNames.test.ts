import { describe, it, expect } from 'vitest';
import { findDuplicateParty, findSimilarParties, partyNameKey } from '../src/config/partyNames';

describe('partyNameKey', () => {
  it('treats generic business words and the article as noise', () => {
    expect(partyNameKey('شركة السلام')).toBe(partyNameKey('السلام'));
    expect(partyNameKey('مؤسسة النور للتجارة')).toBe(partyNameKey('النور'));
    expect(partyNameKey('  شركة   السلام ')).toBe(partyNameKey('سلام'));
  });

  it('normalizes hamza, ta marbuta, alef maqsura and diacritics', () => {
    expect(partyNameKey('أحمد')).toBe(partyNameKey('احمد'));
    expect(partyNameKey('مكتبة الهدى')).toBe(partyNameKey('مكتبه الهدي'));
    expect(partyNameKey('مُحَمَّد')).toBe(partyNameKey('محمد'));
  });

  it('keeps genuinely different names apart', () => {
    expect(partyNameKey('سالم')).not.toBe(partyNameKey('سالمة'));
    expect(partyNameKey('شركة الإنشاءات الحديثة')).not.toBe(partyNameKey('شركة الإنشاءات'));
  });

  it('falls back to the full name when it only has generic words', () => {
    expect(partyNameKey('الشركة العامة')).not.toBe('');
  });
});

describe('duplicate lookups', () => {
  const customers = [
    { id: 'C1', name: 'شركة السلام' },
    { id: 'C2', name: 'سالم' },
  ];

  it('finds the same business and ignores the record itself', () => {
    expect(findDuplicateParty('السلام', customers)?.id).toBe('C1');
    expect(findDuplicateParty('شركة السلام', customers, 'C1')).toBeNull();
    expect(findDuplicateParty('محمد', customers)).toBeNull();
  });

  it('flags similar names for confirmation only', () => {
    expect(findSimilarParties('سالم للمقاولات', customers).map((c) => c.id)).toEqual(['C2']);
    expect(findSimilarParties('سالم', customers)).toEqual([]);
  });
});
