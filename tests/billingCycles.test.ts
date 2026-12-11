import { describe, it, expect } from 'vitest';
import {
  BILLING_CYCLES,
  BILLING_CYCLE_DAYS,
  billingCycleLabelAr,
  cycleSavingsPercent,
  isBillingCycle,
  priceForCycle,
} from '../src/config/billingCycles';

const PRO = { priceMonthly: 350, priceQuarterly: 990, priceSemiannual: 1890, priceYearly: 3500 };

describe('Phase 3: billing cycles', () => {
  it('supports a 180-day semi-annual cycle between quarterly and yearly', () => {
    expect(BILLING_CYCLES).toEqual(['monthly', 'quarterly', 'semiannual', 'yearly']);
    expect(BILLING_CYCLE_DAYS.semiannual).toBe(180);
    expect(isBillingCycle('semiannual')).toBe(true);
    expect(isBillingCycle('weekly')).toBe(false);
    expect(billingCycleLabelAr('semiannual')).toBe('نصف سنوي');
  });

  it('prices each cycle from the plan and falls back to 6 × monthly without a semi-annual price', () => {
    expect(priceForCycle(PRO, 'monthly')).toBe(350);
    expect(priceForCycle(PRO, 'quarterly')).toBe(990);
    expect(priceForCycle(PRO, 'semiannual')).toBe(1890);
    expect(priceForCycle(PRO, 'yearly')).toBe(3500);
    expect(priceForCycle({ ...PRO, priceSemiannual: 0 }, 'semiannual')).toBe(2100);
  });

  it('reports savings versus paying monthly', () => {
    expect(cycleSavingsPercent(PRO, 'monthly')).toBe(0);
    expect(cycleSavingsPercent(PRO, 'semiannual')).toBe(10);
    expect(cycleSavingsPercent(PRO, 'yearly')).toBe(17);
    expect(cycleSavingsPercent({ ...PRO, priceQuarterly: 2000 }, 'quarterly')).toBe(0);
  });
});
