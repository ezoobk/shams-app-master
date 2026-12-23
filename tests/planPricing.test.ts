import { describe, expect, it } from 'vitest';
import { computeCheckout, discountFor, normalizeCustomPrices, planBillingCycles, setupFeeApplies } from '../src/config/planPricing';
import { PLAN_CODE_PATTERN, DISCOUNT_CODE_PATTERN } from '../src/config/planEditing';

const starter = {
  priceMonthly: 90,
  priceQuarterly: 0,
  priceSemiannual: 450,
  priceYearly: 750,
  billingCycles: ['monthly', 'semiannual', 'yearly'],
  setupFee: 250,
  setupFeeWaivedCycles: ['yearly'],
};

describe('plan pricing', () => {
  it('lists only the cycles a plan sells, in display order', () => {
    expect(planBillingCycles(starter)).toEqual(['monthly', 'semiannual', 'yearly']);
    expect(planBillingCycles({ billingCycles: [] })).toEqual(['monthly', 'quarterly', 'semiannual', 'yearly']);
    expect(planBillingCycles({ billingCycles: ['yearly', 'bogus', 'monthly'] })).toEqual(['monthly', 'yearly']);
  });

  it('charges the setup fee once, except on waived cycles', () => {
    expect(setupFeeApplies(starter, 'monthly', false)).toBe(true);
    expect(setupFeeApplies(starter, 'yearly', false)).toBe(false);
    expect(setupFeeApplies(starter, 'monthly', true)).toBe(false);
    expect(computeCheckout({ plan: starter, cycle: 'monthly', setupFeePaid: false }).total).toBe(340);
    expect(computeCheckout({ plan: starter, cycle: 'yearly', setupFeePaid: false }).total).toBe(750);
    expect(computeCheckout({ plan: starter, cycle: 'semiannual', setupFeePaid: true }).total).toBe(450);
  });

  it('uses the company price for a cycle and keeps the plan price for comparison', () => {
    const q = computeCheckout({ plan: starter, cycle: 'yearly', customPrices: { yearly: 600 }, setupFeePaid: true });
    expect(q).toMatchObject({ listAmount: 600, planAmount: 750, hasCustomPrice: true, total: 600 });
    expect(computeCheckout({ plan: starter, cycle: 'monthly', customPrices: { yearly: 600 }, setupFeePaid: true }).listAmount).toBe(90);
  });

  it('discounts the cycle price only, never below zero, never the setup fee', () => {
    expect(discountFor(90, { kind: 'percent', value: 10 })).toBe(9);
    expect(discountFor(90, { kind: 'fixed', value: 500 })).toBe(90);
    expect(discountFor(90, { kind: 'percent', value: 150 })).toBe(90);
    expect(discountFor(90, null)).toBe(0);
    const q = computeCheckout({ plan: starter, cycle: 'monthly', setupFeePaid: false, discount: { kind: 'fixed', value: 1000 } });
    expect(q).toMatchObject({ listAmount: 90, discountAmount: 90, setupFeeAmount: 250, total: 250 });
  });

  it('keeps only valid company prices', () => {
    expect(normalizeCustomPrices({ monthly: 80, yearly: '700', quarterly: -1, semiannual: null, bogus: 5 })).toEqual({ monthly: 80, yearly: 700 });
    expect(normalizeCustomPrices(null)).toEqual({});
    expect(normalizeCustomPrices([1, 2])).toEqual({});
  });

  it('accepts plan and discount codes in the stored format only', () => {
    expect(PLAN_CODE_PATTERN.test('workshop')).toBe(true);
    expect(PLAN_CODE_PATTERN.test('pro-2')).toBe(true);
    expect(PLAN_CODE_PATTERN.test('Pro')).toBe(false);
    expect(PLAN_CODE_PATTERN.test('2pro')).toBe(false);
    expect(DISCOUNT_CODE_PATTERN.test('DUHA25')).toBe(true);
    expect(DISCOUNT_CODE_PATTERN.test('duha25')).toBe(false);
    expect(DISCOUNT_CODE_PATTERN.test('AB')).toBe(false);
  });
});
