/**
 * What a company pays for one billing cycle: the plan price (or the company's own price), the plan's
 * one-time setup fee when it is still owed, and a discount code. Shared by the API server, which
 * records the breakdown on the receipt, and the subscription page, which shows it before paying.
 */
import { BILLING_CYCLES, isBillingCycle, priceForCycle, type BillingCycle, type CyclePrices } from './billingCycles';

export interface PlanOffer extends CyclePrices {
  /** Cycles that can be bought; empty or missing means all of them. */
  billingCycles?: readonly string[];
  setupFee?: number;
  /** Cycles on which the setup fee is not charged (e.g. yearly). */
  setupFeeWaivedCycles?: readonly string[];
}

export type CustomPrices = Partial<Record<BillingCycle, number>>;

export interface DiscountRule {
  kind: 'percent' | 'fixed';
  value: number;
}

export interface CheckoutBreakdown {
  /** Price of the cycle for this company (its own price when one is set). */
  listAmount: number;
  /** Plan price of the cycle, for showing what the company price replaces. */
  planAmount: number;
  hasCustomPrice: boolean;
  setupFeeAmount: number;
  discountAmount: number;
  total: number;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Cycles a plan sells, in display order. */
export function planBillingCycles(plan: Pick<PlanOffer, 'billingCycles'>): BillingCycle[] {
  const listed = (plan.billingCycles ?? []).filter(isBillingCycle);
  return listed.length === 0 ? [...BILLING_CYCLES] : BILLING_CYCLES.filter((c) => listed.includes(c));
}

/** Keeps only valid, non-negative prices for known cycles. */
export function normalizeCustomPrices(raw: unknown): CustomPrices {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: CustomPrices = {};
  for (const cycle of BILLING_CYCLES) {
    const stored = (raw as Record<string, unknown>)[cycle];
    if (stored === undefined || stored === null || stored === '') continue;
    const value = Number(stored);
    if (Number.isFinite(value) && value >= 0) out[cycle] = round3(value);
  }
  return out;
}

export function setupFeeApplies(plan: PlanOffer, cycle: BillingCycle, setupFeePaid: boolean): boolean {
  const fee = Number(plan.setupFee) || 0;
  return !setupFeePaid && fee > 0 && !(plan.setupFeeWaivedCycles ?? []).includes(cycle);
}

/** The discount never takes the cycle price below zero and never touches the setup fee. */
export function discountFor(listAmount: number, rule: DiscountRule | null | undefined): number {
  if (!rule || !(rule.value > 0)) return 0;
  const raw = rule.kind === 'percent' ? (listAmount * Math.min(rule.value, 100)) / 100 : rule.value;
  return round3(Math.min(listAmount, Math.max(0, raw)));
}

export function computeCheckout(opts: {
  plan: PlanOffer;
  cycle: BillingCycle;
  customPrices?: CustomPrices | null;
  setupFeePaid: boolean;
  discount?: DiscountRule | null;
}): CheckoutBreakdown {
  const planAmount = round3(priceForCycle(opts.plan, opts.cycle));
  const custom = opts.customPrices?.[opts.cycle];
  const hasCustomPrice = typeof custom === 'number';
  const listAmount = hasCustomPrice ? round3(custom) : planAmount;
  const setupFeeAmount = setupFeeApplies(opts.plan, opts.cycle, opts.setupFeePaid) ? round3(Number(opts.plan.setupFee)) : 0;
  const discountAmount = discountFor(listAmount, opts.discount);
  return {
    listAmount,
    planAmount,
    hasCustomPrice,
    setupFeeAmount,
    discountAmount,
    total: round3(listAmount - discountAmount + setupFeeAmount),
  };
}
