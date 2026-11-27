import { describe, it, expect } from 'vitest';
import {
  areCalculatorSpecsValid,
  buildSectionsToRender,
  calcMaterialLineTotal,
  computeEstimatePricingLocal,
  computeMaterialsTotalCost,
  computeSectionSubtotal,
  didSectionMaterialsChange,
  findMasterMaterialMatch,
  hasDuplicateEstimateSpecs,
} from '../src/views/Estimates/CostCalculator/utils/costCalculatorMath';
import type { Estimate, EstimateMaterial, MasterMaterial, WorksOf } from '../src/types';

function makeMat(overrides: Partial<EstimateMaterial> = {}): EstimateMaterial {
  return {
    id: 1,
    itemName: 'هيكل',
    name: 'حديد',
    qty: 1,
    unit: 'طن',
    worksOf: 'w1',
    price: 0,
    masterId: null,
    isVisible: true,
    ...overrides,
  };
}

describe('CostCalculator pure pricing math & helpers', () => {
  it('computes line totals, section subtotals, and LYD 3-decimal totals accurately', () => {
    const mats: EstimateMaterial[] = [
      makeMat({ id: 1, worksOf: 'w1', qty: 2.5, price: 100 }),
      makeMat({ id: 2, worksOf: 'w1', qty: 3, price: 33.3333 }),
      makeMat({ id: 3, worksOf: 'w2', qty: 4, price: 50 }),
    ];

    expect(calcMaterialLineTotal(2.5, 100)).toBe(250);
    expect(calcMaterialLineTotal(3, 33.3333)).toBe(100);
    expect(computeSectionSubtotal(mats, 'w1')).toBeCloseTo(349.9999, 4);
    expect(computeMaterialsTotalCost(mats)).toBe(550);

    const byPct = computeEstimatePricingLocal({ materials: mats, profitPercentage: 20 });
    expect(byPct).toEqual({
      totalCost: 550,
      profit: 110,
      profitPercentage: 20,
      sellPrice: 660,
    });

    const bySell = computeEstimatePricingLocal({ materials: mats, sellPrice: 687.5 });
    expect(bySell).toEqual({
      totalCost: 550,
      profit: 137.5,
      profitPercentage: 25,
      sellPrice: 687.5,
    });
  });

  it('handles empty materials, zero cost, negative values, and NaN/undefined inputs without NaN or Infinity', () => {
    expect(computeMaterialsTotalCost([])).toBe(0);
    expect(calcMaterialLineTotal(undefined, Number.NaN)).toBe(0);
    expect(calcMaterialLineTotal(-5, 100)).toBe(0);
    expect(calcMaterialLineTotal(5, -20)).toBe(0);

    const zeroCostWithSellPrice = computeEstimatePricingLocal({
      materials: [],
      sellPrice: 500,
    });
    expect(zeroCostWithSellPrice).toEqual({
      totalCost: 0,
      profit: 500,
      profitPercentage: 0,
      sellPrice: 500,
    });
    expect(Number.isFinite(zeroCostWithSellPrice.profitPercentage)).toBe(true);

    const nanMargin = computeEstimatePricingLocal({
      materials: [makeMat({ qty: Number.NaN, price: 100 }), makeMat({ qty: 2, price: undefined as unknown as number })],
      profitPercentage: 'abc',
    });
    expect(nanMargin).toEqual({
      totalCost: 0,
      profit: 0,
      profitPercentage: 0,
      sellPrice: 0,
    });

    const zeroPct = computeEstimatePricingLocal({
      materials: [makeMat({ qty: 2, price: 150 })],
      profitPercentage: 0,
    });
    expect(zeroPct).toEqual({
      totalCost: 300,
      profit: 0,
      profitPercentage: 0,
      sellPrice: 300,
    });
  });

  it('validates mandatory dimensions/specs and detects duplicate estimates', () => {
    expect(
      areCalculatorSpecsValid({
        desc: 'مقطورة',
        chassis: 'ستيل',
        length: 12,
        width: 2.5,
        height: 1.8,
        notes: '',
        categoryId: '',
      })
    ).toBe(true);

    expect(
      areCalculatorSpecsValid({
        desc: 'مقطورة',
        chassis: 'ستيل',
        length: 12,
        width: 2.5,
        height: 0,
        notes: '',
        categoryId: '',
      })
    ).toBe(false);

    const existing: Estimate[] = [
      {
        id: 'E-1',
        date: '2026-01-01',
        desc: 'مقطورة  3 محور',
        chassis: 'ستيل',
        length: 12,
        width: 2.5,
        height: 1.5,
        notes: '',
        materials: [],
        wages: 0,
        totalCost: 1000,
        sellPrice: 1300,
      },
    ];

    expect(
      hasDuplicateEstimateSpecs(
        existing,
        { desc: 'مقطورة 3 محور', chassis: 'ستيل', length: '12', width: '2.5', height: '1.5', notes: '', categoryId: '' },
        true,
        'E-1'
      )
    ).toBe(true);

    expect(
      hasDuplicateEstimateSpecs(
        existing,
        { desc: 'مقطورة 3 محور', chassis: 'ستيل', length: '12', width: '2.5', height: '1.5', notes: '', categoryId: '' },
        false,
        'E-1'
      )
    ).toBe(false);
  });

  it('detects section material changes accurately and appends orphaned deleted sections', () => {
    const oldMats = [
      makeMat({ worksOf: 'sec1', name: 'لوح', qty: 2, price: 50, unit: 'قطعة', isVisible: true }),
      makeMat({ worksOf: 'sec1', name: 'مخفي', qty: 1, price: 99, isVisible: false }),
    ];
    const unchangedVisibleOnly = [
      makeMat({ worksOf: 'sec1', name: 'لوح', qty: 2, price: 50, unit: 'قطعة', isVisible: true }),
      makeMat({ worksOf: 'sec1', name: 'مخفي', qty: 9, price: 99, isVisible: false }),
    ];
    expect(didSectionMaterialsChange(oldMats, unchangedVisibleOnly, 'sec1')).toBe(false);

    const changedQty = [
      makeMat({ worksOf: 'sec1', name: 'لوح', qty: 3, price: 50, unit: 'قطعة', isVisible: true }),
    ];
    expect(didSectionMaterialsChange(oldMats, changedQty, 'sec1')).toBe(true);

    const worksOf: WorksOf[] = [{ id: 'sec1', name: 'حدادة' }];
    const rendered = buildSectionsToRender(worksOf, [
      makeMat({ worksOf: 'sec1' }),
      makeMat({ worksOf: 'legacy_999' }),
    ]);
    expect(rendered).toHaveLength(2);
    expect(rendered[1]).toMatchObject({ id: 'legacy_999', isDeleted: true });

    const masters: MasterMaterial[] = [
      { id: 42, name: 'صفيحة فولاذ', shortName: 'صفيحة', defaultPrice: 120, unit: 'لوح' },
    ];
    expect(findMasterMaterialMatch(makeMat({ masterId: '42.0', name: 'أي اسم' }), masters)?.id).toBe(42);
    expect(findMasterMaterialMatch(makeMat({ masterId: null, name: 'صفيحة' }), masters)?.id).toBe(42);
  });
});
