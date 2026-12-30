import { describe, expect, it } from 'vitest';
import {
  formatQty,
  overStock,
  roundQty,
  spreadIssue,
  stockIn,
  stockLevel,
  stockRevalue,
  stockStep,
  stockUnitFactor,
  withStockCosts,
  type StockItem,
  type StockState,
} from '../src/config/inventory';
import { isPriceOutdated } from '../src/views/Estimates/CostCalculator/utils/costCalculatorMath';

const at = (qty: number, value: number, avg: number | null): StockState => ({ qty, value, avg });

describe('average cost', () => {
  it('takes in a purchase', () => {
    expect(stockStep(at(0, 0, null), { qty: 10, value: 100 }).state).toEqual(at(10, 100, 10));
    expect(stockStep(at(10, 100, 10), { qty: 10, value: 200 }).state).toEqual(at(20, 300, 15));
  });

  it('leaves at the average without changing it', () => {
    expect(stockStep(at(20, 300, 15), { qty: -5 })).toMatchObject({ state: at(15, 225, 15), value: -75, variance: 0 });
  });

  it('leaves nothing behind when the stock is emptied', () => {
    const three = stockStep(at(0, 0, null), { qty: 3, value: 10 }).state;
    const left = stockStep(stockStep(three, { qty: -1 }).state, { qty: -1 }).state;
    expect(stockStep(left, { qty: -1 }).state).toMatchObject({ qty: 0, value: 0 });
  });

  it('starts again at the new cost after a negative balance, and records the difference', () => {
    const short = stockStep(at(2, 20, 10), { qty: -5 });
    expect(short.state).toEqual(at(-3, -30, 10));
    expect(stockStep(short.state, { qty: 10, value: 140 })).toEqual({ state: at(7, 98, 14), value: 140, unitCost: 14, variance: -12 });
  });

  it('uses the last known price while there is no average', () => {
    const step = stockStep(at(0, 0, null), { qty: -2, fallback: 8 });
    expect(step).toMatchObject({ value: -16, state: { qty: -2, avg: null } });
    expect(stockStep(step.state, { qty: 2, value: 20 }).state).toEqual(at(0, 0, 10));
  });

  it('never gives a remaining quantity a negative value', () => {
    expect(stockStep(at(12, 120, 10), { qty: -10, value: -200 }).state).toEqual(at(2, 20, 10));
  });

  it('puts a price change on what is still there, and the rest in a cost difference', () => {
    expect(stockRevalue(at(4, 40, 10), 10, 10)).toMatchObject({ state: at(4, 44, 11), value: 10, variance: -6 });
    expect(stockRevalue(at(-1, -10, 10), 10, 10)).toMatchObject({ state: at(-1, -10, 10), variance: -10 });
  });

  it('adds up over any sequence', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let state = at(0, 0, null);
    let qty = 0;
    let value = 0;
    for (let i = 0; i < 5000; i++) {
      const q = roundQty((rnd() - 0.5) * 40) || 1;
      const step = stockStep(state, { qty: q, value: rnd() < 0.5 ? roundQty(q * rnd() * 30) : null, fallback: 5 });
      qty = roundQty(qty + q);
      value = roundQty(value + step.value + step.variance);
      state = step.state;
      expect(state.qty).toBe(qty);
      expect(Math.abs(state.value - value)).toBeLessThan(0.0011);
      expect(state.avg === null || state.avg >= 0).toBe(true);
      if (state.qty > 0) expect(state.value).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('units and levels', () => {
  it('converts a unit only when it knows how', () => {
    const steel = { unit: 'متر', altUnits: [{ unit: 'ربطة', factor: 60 }] };
    expect(stockUnitFactor('م ط', steel)).toBe(1);
    expect(stockUnitFactor('', steel)).toBe(1);
    expect(stockUnitFactor('سم', steel)).toBe(0.01);
    expect(stockUnitFactor('ربطة', steel)).toBe(60);
    expect(stockUnitFactor('لوح', steel)).toBeNull();
    expect(stockUnitFactor('طن', { unit: 'كجم' })).toBe(1000);
  });

  it('names the level of a balance', () => {
    const level = (qty: number, reorderLevel: number | null = null) => stockLevel({ qty, reorderLevel });
    expect([level(-1), level(0), level(3), level(3, 5), level(0, 5), level(6, 5)]).toEqual(['negative', 'out', 'ok', 'low', 'out', 'ok']);
    expect(formatQty(12.5)).toBe('12.5');
  });
});

describe('stock while selling and pricing', () => {
  const item = (materialId: string, qty: number, avgCost: number | null = null, tracked = true): StockItem => ({
    materialId,
    tracked,
    startsOn: '2026-01-01',
    qty,
    reorderLevel: null,
    byWarehouse: {},
    avgCost,
  });
  const materials = [
    { id: '1', name: 'حديد', unit: 'متر', defaultPrice: 12 },
    { id: '2', name: 'لحام', unit: 'كجم', defaultPrice: 15 },
    { id: '9', name: 'طقم', unit: 'طقم', kind: 'kit' as const, yieldQty: 1, defaultPrice: 0, components: [{ materialId: '1', qty: 2 }, { materialId: '2', qty: 1 }] },
  ];

  it('prices estimates at the average, composites included, and leaves the list itself alone', () => {
    const priced = withStockCosts(materials, [item('1', 5, 11), item('2', 5, 99, false)]);
    expect(priced[0]).toMatchObject({ defaultPrice: 11, cardPrice: 12 });
    expect(priced[1]).toBe(materials[1]);
    expect(priced[2].defaultPrice).toBe(37);
    expect(materials[0].defaultPrice).toBe(12);
    expect(withStockCosts(materials, [item('1', 0, null)])).toBe(materials);
  });

  it('asks about a changed price only when it really changed', () => {
    expect(isPriceOutdated(12, { defaultPrice: 11, cardPrice: 12 })).toBe(false);
    expect(isPriceOutdated(11.05, { defaultPrice: 11, cardPrice: 12 })).toBe(false);
    expect(isPriceOutdated(9, { defaultPrice: 11, cardPrice: 12 })).toBe(true);
    expect(isPriceOutdated(11.05, { defaultPrice: 11 })).toBe(true);
  });

  it('adds up what the lines ask for, through composites, less what the document already took', () => {
    const stock = [item('1', 5), item('2', 10)];
    const line = (materialId: string, requestedQty: number) => ({ isMaterial: true, materialId, requestedQty });
    expect(overStock([line('1', 3), line('9', 1)], [], materials, stock)).toEqual([]);
    expect(overStock([line('1', 4), line('9', 1)], [], materials, stock)).toEqual([{ id: '1', name: 'حديد', unit: 'متر', needed: 6, available: 5 }]);
    expect(overStock([line('1', 8)], [line('1', 3)], materials, stock)).toEqual([]);
    expect(overStock([line('1', 8)], [line('1', 8)], materials, [item('1', -3)])).toEqual([]);
    expect(overStock([{ materialId: '1', requestedQty: 50 }], [], materials, stock)).toEqual([]);
  });

  it('keeps a semi-finished material at its own average and balance', () => {
    const semi = [...materials, { id: '7', name: 'إطار', unit: 'قطعة', kind: 'semi' as const, defaultPrice: 50, components: [{ materialId: '1', qty: 2 }] }];
    expect(withStockCosts(semi, [item('1', 5, 11), item('7', 2, 30)])[3].defaultPrice).toBe(30);
    const line = { isMaterial: true, materialId: '7', requestedQty: 3 };
    expect(overStock([line], [], semi, [item('1', 0), item('7', 2)])).toMatchObject([{ id: '7', needed: 3, available: 2 }]);
  });

  it('shows what one warehouse holds', () => {
    const both = { ...item('1', 5), byWarehouse: { a: 4, b: 1 } };
    expect(stockIn([both], 'b')[0].qty).toBe(1);
    expect(stockIn([both], 'c')[0].qty).toBe(0);
    expect(stockIn([both], '')[0].qty).toBe(5);
  });
});

describe('issuing from several warehouses', () => {
  const given = new Map([['a', 4], ['b', 2]]);
  const spread = (total: number, w: string) => Object.fromEntries(spreadIssue(given, total, w));
  it('takes more from the chosen one and gives back to it first', () => {
    expect(spread(9, 'b')).toEqual({ a: 4, b: 5 });
    expect(spread(5, 'b')).toEqual({ a: 4, b: 1 });
    expect(spread(1, 'b')).toEqual({ a: 1 });
    expect(spread(0, 'c')).toEqual({});
    expect(spread(6, 'c')).toEqual({ a: 4, b: 2 });
  });
});
