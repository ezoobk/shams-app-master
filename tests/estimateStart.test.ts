import { describe, expect, it } from 'vitest';
import type { Estimate, EstimateMaterial, MasterItem, MasterMaterial, WorksOf } from '../src/types';
import { INDUSTRY_KEYS, INDUSTRY_PROFILES } from '../src/config/industryProfiles';
import { mergeStarterCatalog, type StarterCatalog } from '../src/views/Settings/industryStarterData';
import {
  blankEstimateStart,
  copyEstimateForNew,
  librarySectionRows,
  rowsWithNewSections,
} from '../src/views/Estimates/CostCalculator/utils/estimateStart';
import { missingEstimatePrice } from '../src/views/Estimates/CostCalculator/utils/costCalculatorMath';

const worksOf: WorksOf[] = [
  { id: 'cut', name: 'التقطيع' },
  { id: 'build', name: 'التجميع' },
  { id: 'paint', name: 'الدهان' },
];
const row = (id: string, worksOfId: string, extra: Partial<EstimateMaterial> = {}): EstimateMaterial => ({
  id,
  itemName: id,
  name: '',
  qty: 0,
  price: 0,
  worksOf: worksOfId,
  ...extra,
});

describe('starting a blank estimate', () => {
  const rows = [row('a', 'cut'), row('b', 'build'), row('c', 'paint'), row('d', 'paint')];

  it('every section ticked keeps today\'s behaviour: no own list', () => {
    const start = blankEstimateStart(['paint', 'cut', 'build'], worksOf, rows);
    expect(start.sectionIds).toBeNull();
    expect(start.materials).toHaveLength(4);
  });

  it('some sections ticked: an own list in library order, only their rows', () => {
    const start = blankEstimateStart(['paint', 'cut'], worksOf, rows);
    expect(start.sectionIds).toEqual(['cut', 'paint']);
    expect(start.materials.map((m) => m.id)).toEqual(['a', 'c', 'd']);
  });
});

describe('a company without sections', () => {
  it('its first sections bring their items and keep what was typed', () => {
    const items: MasterItem[] = [{ id: 'I1', worksOfId: 'cut', name: 'لوح' }, { id: 'I2', worksOfId: 'paint', name: 'طلاء' }];
    const typed = row('mine', 'paint', { name: 'دهان' });
    const rows = rowsWithNewSections([row('', ''), typed], worksOf, items);
    expect(rows.map((m) => [m.worksOf, m.itemName])).toEqual([['paint', 'mine'], ['cut', 'لوح']]);
  });

  it('an estimate without a price is noticed before it is saved', () => {
    const priced = row('a', 'cut', { name: 'خشب', qty: 2, price: 5 });
    expect(missingEstimatePrice([], '', 'profitPercentage')).toBe('empty');
    expect(missingEstimatePrice([row('a', 'cut')], '', 'profitPercentage')).toBe('empty');
    expect(missingEstimatePrice([{ ...priced, price: 0 }], '0', 'profitPercentage')).toBe('zero');
    expect(missingEstimatePrice([priced], '', 'profitPercentage')).toBeNull();
    expect(missingEstimatePrice([], '250', 'sellPrice')).toBeNull();
    expect(missingEstimatePrice([priced], '0', 'sellPrice')).toBe('zero');
    expect(missingEstimatePrice([priced], '', 'sellPrice')).toBeNull();
  });
});

describe('copying a previous estimate', () => {
  const masters: MasterMaterial[] = [
    { id: 'M1', name: 'خشب', defaultPrice: 120, unit: 'لوح' },
    { id: 'M2', name: 'دهان', defaultPrice: 40, unit: 'علبة' },
  ];
  const source = {
    id: '1700000000000',
    desc: 'مطبخ',
    chassis: '',
    length: 3,
    width: 0.6,
    height: 2.4,
    notes: 'ملاحظة',
    categoryId: 'K',
    sellPrice: 1500,
    totalCost: 1000,
    profitPercentage: 50,
    sectionIds: ['cut', 'paint'],
    attachments: [{ id: 'x', name: 'صورة' }],
    materials: [
      row('r1', 'cut', { name: 'خشب', qty: 4, price: 100, masterId: 'M1' }),
      row('r2', 'paint', { name: 'دهان', qty: 2, price: 40, masterId: 'M2' }),
      row('r3', 'paint', { name: 'يدوي', qty: 1, price: 15, masterId: null, isVisible: false }),
    ],
  } as unknown as Estimate;

  it('takes today\'s library prices and keeps rows without a library material as they were', () => {
    const copy = copyEstimateForNew(source, masters);
    expect(copy.materials.map((m) => m.price)).toEqual([120, 40, 15]);
    expect(copy.repricedCount).toBe(1);
    expect(copy.materials.map((m) => m.qty)).toEqual([4, 2, 1]);
    expect(copy.materials[2].isVisible).toBe(false);
  });

  it('copies specs, sections and profit, with new row ids', () => {
    const copy = copyEstimateForNew(source, masters);
    expect(copy.specs).toEqual({
      desc: 'مطبخ',
      chassis: '',
      length: 3,
      width: 0.6,
      height: 2.4,
      notes: 'ملاحظة',
      categoryId: 'K',
    });
    expect(copy.sectionIds).toEqual(['cut', 'paint']);
    expect(copy.profitPercentage).toBe(50);
    const oldIds = new Set(source.materials.map((m) => m.id));
    expect(copy.materials.some((m) => oldIds.has(m.id))).toBe(false);
  });

  it('an estimate that followed every section stays that way', () => {
    const copy = copyEstimateForNew({ ...source, sectionIds: null } as Estimate, masters);
    expect(copy.sectionIds).toBeNull();
  });
});

describe('adding a library section to one estimate', () => {
  it('adds an empty row per library item of that section, in library order', () => {
    const items: MasterItem[] = [
      { id: 'i2', worksOfId: 'paint', name: 'وجه ثاني', orderIndex: 2 },
      { id: 'i1', worksOfId: 'paint', name: 'أساس', orderIndex: 1 },
      { id: 'i3', worksOfId: 'cut', name: 'تقطيع' },
    ];
    const rows = librarySectionRows('paint', items);
    expect(rows.map((r) => [r.itemName, r.worksOf, r.qty])).toEqual([
      ['أساس', 'paint', 0],
      ['وجه ثاني', 'paint', 0],
    ]);
  });
});

describe('industry starter data (no templates any more)', () => {
  const empty: StarterCatalog = { estimateCategories: [], masterMaterials: [], worksOf: [], masterItems: [] };

  it('files starter materials under the same-named section the company already has', () => {
    const { starter } = INDUSTRY_PROFILES.blacksmith;
    const own = { id: 'mine', name: starter.worksOf[0].name, orderIndex: 1 };
    const merged = mergeStarterCatalog({ ...empty, worksOf: [own] }, starter);
    const ids = new Set(merged.worksOf.map((w) => String(w.id)));
    expect(merged.masterMaterials.some((m) => m.worksOfIds?.includes('mine'))).toBe(true);
    expect(merged.masterMaterials.every((m) => m.worksOfIds?.every((id) => ids.has(id)))).toBe(true);
  });

  it('every starter item belongs to a starter section', () => {
    for (const key of INDUSTRY_KEYS) {
      const { starter } = INDUSTRY_PROFILES[key];
      expect('workTemplates' in starter).toBe(false);
      for (const it of starter.masterItems) {
        expect(starter.worksOf.some((w) => w.id === it.worksOfId)).toBe(true);
      }
    }
  });

  it('loading twice changes nothing, and items land under a same-named section the company had', () => {
    const starter = INDUSTRY_PROFILES.carpentry.starter;
    const once = mergeStarterCatalog(empty, starter);
    expect(mergeStarterCatalog(once, starter)).toEqual(once);

    const existing: StarterCatalog = {
      ...empty,
      worksOf: [{ id: 'W1', name: 'التقطيع' }],
      masterItems: [{ id: 'I1', worksOfId: 'W1', name: 'تقطيع الألواح' }],
    };
    const merged = mergeStarterCatalog(existing, starter);
    expect(merged.worksOf.filter((w) => w.name === 'التقطيع')).toHaveLength(1);
    expect(merged.masterItems.filter((i) => i.name === 'تقطيع الألواح')).toHaveLength(1);
  });
});
