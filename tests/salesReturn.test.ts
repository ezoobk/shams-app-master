import { describe, expect, it } from 'vitest';
import { returnModesFor, returnedProducts, returnSummary, type ReturnResult } from '../src/config/salesReturn';
import { allowedReturnModes, restoredStatus } from '../server/services/salesReturnService';

const fmt = (n: number) => `${n} د.ل`;

describe('sales return choices', () => {
  it('offers nothing for an unpaid invoice', () => {
    expect(returnModesFor({ id: 'R1', customerName: 'أحمد', customerId: 'C1', netTotal: 100, paidAmount: 0 })).toEqual([]);
    expect(allowedReturnModes(0, false)).toEqual([]);
  });

  it('lets a registered customer keep credit or be paid back', () => {
    expect(returnModesFor({ id: 'R1', customerName: 'أحمد', customerId: 'C1', netTotal: 100, paidAmount: 40 })).toEqual([
      'credit',
      'refund',
    ]);
    expect(allowedReturnModes(40, false)).toEqual(['credit', 'refund']);
  });

  it('only pays a walk-in cash customer back', () => {
    expect(returnModesFor({ id: 'R1', customerName: 'عميل نقدي', customerId: null, netTotal: 100, paidAmount: 100 })).toEqual([
      'refund',
    ]);
    expect(allowedReturnModes(100, true)).toEqual(['refund']);
  });
});

describe('what a return undoes', () => {
  it('lists the serial-numbered products only', () => {
    expect(
      returnedProducts({
        id: 'R1',
        customerName: 'أحمد',
        netTotal: 100,
        items: [{ desc: 'باب', serialNumber: 'SN-1' }, { desc: 'برغي' }, { desc: 'نافذة', serialNumber: ' ' }],
      }),
    ).toEqual([{ desc: 'باب', serialNumber: 'SN-1' }]);
  });

  it('puts a sold product back to the state it was made to', () => {
    expect(restoredStatus({ mfgStatus: 'قيد التصنيع' })).toBe('قيد التصنيع');
    expect(restoredStatus({ mfgStatus: 'جاهز' })).toBe('جاهز');
    expect(restoredStatus({})).toBe('جاهز');
  });

  it('sums up a refund and kept credit', () => {
    const base: ReturnResult = {
      invoiceId: 'R1',
      customerName: 'أحمد',
      netTotal: 320,
      paid: 320,
      mode: 'refund',
      refunds: [
        { id: 'PAY-1', amount: 200, method: 'card' },
        { id: 'PAY-2', amount: 120, method: 'cash' },
      ],
      creditApplied: 0,
      restoredSerials: ['SN-1'],
      returnedOn: '2026-12-18',
    };
    expect(returnSummary(base, fmt)).toBe(
      'استُرجعت الفاتورة R1، وعاد 1 منتج إلى أوامر التصنيع، ورُدّ 320 د.ل بسندات الصرف PAY-1، PAY-2.',
    );
    expect(returnSummary({ ...base, mode: 'credit', refunds: [], creditApplied: 50, restoredSerials: [] }, fmt)).toBe(
      'استُرجعت الفاتورة R1، وبقي 320 د.ل رصيداً للعميل سُدّد منه 50 د.ل من فواتيره المفتوحة.',
    );
  });
});
