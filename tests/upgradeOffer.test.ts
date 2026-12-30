import { describe, expect, it } from 'vitest';
import { VIEW_FEATURES } from '../src/config/featureMap';
import { cheapestPlanWith, isOpenForAnotherActivity, MODULE_PITCH_AR } from '../src/config/upgradeOffer';

const plan = (code: string, monthly: number, features: string[], extra: object = {}) => ({
  code, nameAr: code, currency: 'د.ل', features, priceMonthly: monthly, priceQuarterly: monthly * 2,
  priceSemiannual: monthly * 4, priceYearly: monthly * 8, billingCycles: ['monthly' as const, 'yearly' as const],
  setupFee: 0, setupFeeWaivedCycles: [], ...extra,
});
const plans = [
  plan('enterprise', 145, ['work_orders', 'hr']),
  plan('starter', 100, ['invoices', 'contracting_work_orders']),
  plan('pro', 130, ['work_orders', 'hr']),
];

describe('the page of a plan-locked module', () => {
  it('names the cheapest plan that opens it', () => {
    expect(cheapestPlanWith('work_orders', plans)).toEqual({
      planCode: 'pro', planNameAr: 'pro', price: 130, cycleLabelAr: 'شهري', currency: 'د.ل',
    });
    // Full HR brings attendance along.
    expect(cheapestPlanWith('attendance', plans)?.planCode).toBe('pro');
    expect(cheapestPlanWith('pos', plans)).toBeNull();
  });

  it('shows the price of a cycle the plan is really sold for', () => {
    const yearlyOnly = [plan('pro', 130, ['work_orders'], { billingCycles: ['yearly'] })];
    expect(cheapestPlanWith('work_orders', yearlyOnly)).toMatchObject({ price: 1040, cycleLabelAr: 'سنوي' });
  });

  it('tells a company that its own plan opens the module for contractors', () => {
    expect(isOpenForAnotherActivity('work_orders', ['contracting_work_orders'])).toBe(true);
    expect(isOpenForAnotherActivity('hr', ['contracting_work_orders'])).toBe(false);
    expect(isOpenForAnotherActivity('work_orders', ['invoices'])).toBe(false);
  });

  it('describes every module that has a page', () => {
    for (const feature of Object.values(VIEW_FEATURES)) expect(MODULE_PITCH_AR[feature!]?.points.length).toBeGreaterThan(0);
  });
});
