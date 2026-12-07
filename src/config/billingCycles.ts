/**
 * Billing cycles shared by the API server and the web client. Prices live per cycle on `plans`
 * (`price_monthly`, `price_quarterly`, `price_semiannual`, `price_yearly`).
 */
export const BILLING_CYCLES = ['monthly', 'quarterly', 'semiannual', 'yearly'] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

export const BILLING_CYCLE_DAYS: Record<BillingCycle, number> = {
  monthly: 30,
  quarterly: 90,
  semiannual: 180,
  yearly: 365,
};

/** Number of months a cycle covers (used to show the equivalent monthly price and savings). */
export const BILLING_CYCLE_MONTHS: Record<BillingCycle, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

export const BILLING_CYCLE_LABELS_AR: Record<BillingCycle, string> = {
  monthly: 'شهري',
  quarterly: 'ربع سنوي',
  semiannual: 'نصف سنوي',
  yearly: 'سنوي',
};

export function isBillingCycle(value: unknown): value is BillingCycle {
  return typeof value === 'string' && (BILLING_CYCLES as readonly string[]).includes(value);
}

export function billingCycleLabelAr(value: unknown): string {
  return isBillingCycle(value) ? BILLING_CYCLE_LABELS_AR[value] : String(value ?? '');
}

export interface CyclePrices {
  priceMonthly: number;
  priceQuarterly: number;
  priceSemiannual?: number;
  priceYearly: number;
}

/** Plan price for a cycle; a missing semi-annual price falls back to 6 × monthly. */
export function priceForCycle(plan: CyclePrices, cycle: BillingCycle): number {
  switch (cycle) {
    case 'yearly':
      return plan.priceYearly;
    case 'semiannual':
      return plan.priceSemiannual && plan.priceSemiannual > 0 ? plan.priceSemiannual : plan.priceMonthly * 6;
    case 'quarterly':
      return plan.priceQuarterly;
    default:
      return plan.priceMonthly;
  }
}

/** Percentage saved versus paying monthly for the same period (0 when there is no saving). */
export function cycleSavingsPercent(plan: CyclePrices, cycle: BillingCycle): number {
  const months = BILLING_CYCLE_MONTHS[cycle];
  const full = plan.priceMonthly * months;
  if (months <= 1 || full <= 0) return 0;
  const saved = (full - priceForCycle(plan, cycle)) / full;
  return saved > 0 ? Math.round(saved * 100) : 0;
}
