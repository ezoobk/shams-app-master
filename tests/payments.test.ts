import { describe, it, expect } from 'vitest';
import {
  computeAging,
  paymentStatusOf,
  remainingAmount,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS_AR,
} from '../src/config/payments';

describe('payment status helpers', () => {
  it('derives unpaid / partial / paid from net total and paid amount', () => {
    expect(paymentStatusOf(100, 0)).toBe('unpaid');
    expect(paymentStatusOf(100, undefined)).toBe('unpaid');
    expect(paymentStatusOf(100, 40)).toBe('partial');
    expect(paymentStatusOf(100, 100)).toBe('paid');
    expect(paymentStatusOf(100.123, 100.1234)).toBe('paid');
  });

  it('computes a non-negative remaining balance rounded to 3 decimals', () => {
    expect(remainingAmount(100, 40)).toBe(60);
    expect(remainingAmount(10.1, 0.0004)).toBe(10.1);
    expect(remainingAmount(50, 80)).toBe(0);
    expect(remainingAmount(undefined, undefined)).toBe(0);
  });

  it('labels every payment method', () => {
    for (const m of PAYMENT_METHODS) expect(PAYMENT_METHOD_LABELS_AR[m]).toBeTruthy();
  });
});

describe('computeAging', () => {
  const asOf = '2026-06-30';

  it('buckets open documents by age', () => {
    const aging = computeAging(
      0,
      [
        { date: '2026-06-20', amount: 100 }, // 10 days
        { date: '2026-05-15', amount: 200 }, // 46 days
        { date: '2026-04-15', amount: 300 }, // 76 days
        { date: '2026-01-01', amount: 400 }, // > 90 days
      ],
      0,
      asOf
    );
    expect(aging).toEqual({ current: 100, days31to60: 200, days61to90: 300, over90: 400 });
  });

  it('applies payments to the opening balance first, then the oldest documents', () => {
    const aging = computeAging(
      150,
      [
        { date: '2026-04-15', amount: 300 },
        { date: '2026-06-20', amount: 100 },
      ],
      250,
      asOf
    );
    // 150 opening cleared, 100 of the April invoice paid → 200 left at 76 days, June untouched.
    expect(aging).toEqual({ current: 100, days31to60: 0, days61to90: 200, over90: 0 });
  });

  it('treats an unpaid opening balance as over 90 days and a negative one as a credit', () => {
    expect(computeAging(500, [], 0, asOf).over90).toBe(500);
    expect(computeAging(-50, [{ date: '2026-06-25', amount: 80 }], 0, asOf)).toEqual({
      current: 30,
      days31to60: 0,
      days61to90: 0,
      over90: 0,
    });
  });

  it('returns empty buckets when fully paid or overpaid', () => {
    expect(computeAging(0, [{ date: '2026-06-01', amount: 100 }], 120, asOf)).toEqual({
      current: 0,
      days31to60: 0,
      days61to90: 0,
      over90: 0,
    });
  });
});
