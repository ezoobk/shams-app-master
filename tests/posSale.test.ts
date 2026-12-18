import { describe, expect, it } from 'vitest';
import {
  checkPosSaleRules,
  computePosTotals,
  DEFAULT_POS_SETTINGS,
  normalizePosSettings,
  resolvePosLayoutForUser,
  settlePosPayment,
  type PosSaleInput,
  type PosSalePermissions,
} from '../src/config/posSale';

const none: PosSalePermissions = { editPrice: false, discount: false, credit: false };
const all: PosSalePermissions = { editPrice: true, discount: true, credit: true };

const sale = (over: Partial<PosSaleInput> = {}): PosSaleInput => ({
  clientSaleId: 'sale-0001',
  customer: {},
  lines: [
    { kind: 'material', materialId: 'M1', desc: 'ستيكر', qty: 2, unitPrice: 45 },
    { kind: 'custom', desc: 'تركيب', qty: 1, unitPrice: 30 },
  ],
  discountType: 'fixed',
  discountValue: 0,
  payments: [{ method: 'cash', amount: 120 }],
  ...over,
});

const check = (input: PosSaleInput, can = none, settings = normalizePosSettings({}), catalog = [45, null]) =>
  checkPosSaleRules({
    input,
    totals: computePosTotals(input.lines, input.discountType, input.discountValue),
    settings,
    can,
    catalogPrices: catalog,
  });

describe('quick sale settings and layouts', () => {
  it('fills unknown or missing settings with the defaults', () => {
    expect(normalizePosSettings(undefined)).toEqual(DEFAULT_POS_SETTINGS);
    const s = normalizePosSettings({
      cartSide: 'start',
      columns: 40,
      paymentMethods: ['card', 'bogus'],
      defaultPaymentMethod: 'cash',
      maxDiscountPercent: -5,
      requireCustomerAbove: '500',
    });
    expect(s).toMatchObject({
      cartSide: 'start',
      columns: 8,
      paymentMethods: ['card'],
      defaultPaymentMethod: 'card',
      maxDiscountPercent: 0,
      requireCustomerAbove: 500,
    });
  });

  it('gives a cashier their assigned layout, else the default, else the first', () => {
    const layouts = [
      { id: 'A', orderIndex: 1 },
      { id: 'B', orderIndex: 2, isDefault: true },
      { id: 'C', orderIndex: 3, assignedUserIds: ['u7'] },
    ];
    expect(resolvePosLayoutForUser(layouts, 'u7')?.id).toBe('C');
    expect(resolvePosLayoutForUser(layouts, 'u1')?.id).toBe('B');
    expect(resolvePosLayoutForUser([{ id: 'A', orderIndex: 2 }, { id: 'Z', orderIndex: 1 }], null)?.id).toBe('Z');
    expect(resolvePosLayoutForUser([], 'u1')).toBeNull();
  });
});

describe('quick sale rules', () => {
  it('totals like the invoice editor', () => {
    expect(computePosTotals(sale().lines, 'percent', 10)).toEqual({
      subtotal: 120,
      discount: 12,
      netTotal: 108,
      discountPercent: 10,
    });
    expect(computePosTotals(sale().lines, 'fixed', 500).netTotal).toBe(0);
  });

  it('accepts a fully paid cash sale, also split over methods', () => {
    expect(check(sale())).toBeNull();
    expect(
      check(sale({ payments: [{ method: 'cash', amount: 70 }, { method: 'card', amount: 50 }] }))
    ).toBeNull();
  });

  it('needs a permission to change a catalog price, not a blank line price', () => {
    const edited = sale({ lines: [{ kind: 'material', materialId: 'M1', desc: 'ستيكر', qty: 2, unitPrice: 40 }], payments: [{ method: 'cash', amount: 80 }] });
    expect(check(edited, none, undefined, [45])?.code).toBe('PRICE_EDIT_DENIED');
    expect(check(edited, all, undefined, [45])).toBeNull();
  });

  it('allows a discount up to the layout limit without the discount permission', () => {
    const tenPercent = sale({ discountType: 'percent', discountValue: 10, payments: [{ method: 'cash', amount: 108 }] });
    expect(check(tenPercent)?.code).toBe('DISCOUNT_DENIED');
    expect(check(tenPercent, none, normalizePosSettings({ maxDiscountPercent: 10 }))).toBeNull();
    expect(check(tenPercent, { ...none, discount: true })).toBeNull();
  });

  it('makes a cash customer pay in full and lets a registered one buy on account with permission', () => {
    const half = { payments: [{ method: 'cash' as const, amount: 60 }] };
    expect(check(sale(half))?.code).toBe('CASH_MUST_PAY_IN_FULL');
    expect(check(sale({ ...half, customer: { id: 'C1' } }))?.code).toBe('CREDIT_DENIED');
    expect(check(sale({ ...half, customer: { id: 'C1' } }), { ...none, credit: true })).toBeNull();
    expect(check(sale({ payments: [], customer: { id: 'C1' } }), all)).toBeNull();
    expect(
      check(sale({ ...half, customer: { id: 'C1' } }), all, normalizePosSettings({ allowCredit: false }))?.code
    ).toBe('CREDIT_DENIED');
  });

  it('rejects overpaying, disabled methods, products with a quantity and big anonymous sales', () => {
    expect(check(sale({ payments: [{ method: 'cash', amount: 150 }] }))?.code).toBe('OVERPAID');
    // A registered customer's excess is kept on their account
    expect(check(sale({ payments: [{ method: 'cash', amount: 150 }], customer: { id: 'C1' } }))).toBeNull();
    expect(check(sale({ payments: [{ method: 'cheque', amount: 120 }] }))?.code).toBe('METHOD_NOT_ALLOWED');
    expect(
      check(sale({ lines: [{ kind: 'product', serialNumber: 'SN1', desc: 'باب', qty: 2, unitPrice: 60 }] }), all, undefined, [60])?.code
    ).toBe('INVALID_QTY');
    expect(check(sale(), none, normalizePosSettings({ requireCustomerAbove: 100 }))?.code).toBe('CUSTOMER_REQUIRED');
    expect(check(sale({ lines: [] }))?.code).toBe('EMPTY_SALE');
  });
});

describe('settlePosPayment', () => {
  const cash = (amount: number) => ({ method: 'cash' as const, amount });
  const card = (amount: number) => ({ method: 'card' as const, amount });

  it('uses the payment rows when nothing is typed as received', () => {
    expect(settlePosPayment([cash(120)], 120, null)).toEqual({ payments: [cash(120)], handed: 120, diff: 0, changeBack: 0 });
  });

  it('takes the cash received as what was handed', () => {
    const over = settlePosPayment([cash(120)], 120, 3000);
    expect(over).toEqual({ payments: [cash(3000)], handed: 3000, diff: 2880, changeBack: 2880 });
    expect(settlePosPayment([card(20), cash(100)], 120, 80)).toMatchObject({ handed: 100, diff: -20, changeBack: 0 });
  });

  it('cannot give back as change what came from a card', () => {
    expect(settlePosPayment([card(150)], 120, null)).toMatchObject({ diff: 30, changeBack: 0 });
  });

  it('drops a cash row received as zero', () => {
    expect(settlePosPayment([card(20), cash(100)], 120, 0).payments).toEqual([card(20)]);
  });
});
