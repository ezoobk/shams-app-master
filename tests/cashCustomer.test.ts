import { describe, expect, it } from 'vitest';
import type { PartyStatement, StatementLine } from '../src/api/paymentsApi';
import { salesCountLabel, toDailyCashStatement } from '../src/config/cashCustomer';

const statement = (movements: Array<[date: string, kind: StatementLine['kind'], amount: number]>): PartyStatement => {
  let balance = 0;
  const lines = movements.map(([date, kind, amount], i): StatementLine => {
    balance += amount;
    return {
      date,
      kind,
      ref: `R${i}`,
      description: 'بند',
      debit: Math.max(amount, 0),
      credit: Math.max(-amount, 0),
      balance,
    };
  });
  return {
    partyType: 'customer',
    partyId: 'CASH-CUSTOMER',
    partyName: 'عميل نقدي',
    from: null,
    to: null,
    openingBalance: 0,
    broughtForward: 0,
    lines,
    totalDebit: 0,
    totalCredit: 0,
    closingBalance: balance,
    isCash: true,
  };
};

describe('كشف العميل النقدي المجمّع باليوم', () => {
  it('يجمع مبيعات اليوم ومقبوضه في سطر واحد ويحتفظ بتفاصيله', () => {
    const daily = toDailyCashStatement(
      statement([
        ['2026-12-01', 'invoice', 100],
        ['2026-12-01', 'payment', -100],
        ['2026-12-01', 'invoice', 50.5],
        ['2026-12-01', 'payment', -50.5],
        ['2026-12-02', 'invoice', 20],
        ['2026-12-02', 'payment', -20],
      ]),
    );
    expect(daily.lines.map((l) => [l.date, l.description, l.debit, l.credit, l.balance, l.items.length])).toEqual([
      ['2026-12-01', 'عمليتا بيع', 150.5, 150.5, 0, 4],
      ['2026-12-02', 'عملية بيع واحدة', 20, 20, 0, 2],
    ]);
    expect([daily.totalDebit, daily.totalCredit]).toEqual([170.5, 170.5]);
  });

  it('المردود للزبون يُطرح من المقبوض ولا يُحسب بيعاً', () => {
    // The returned invoice left the register; its receipt and refund remain.
    const daily = toDailyCashStatement(
      statement([
        ['2026-12-01', 'payment', -80],
        ['2026-12-01', 'payment', 80],
        ['2026-12-01', 'invoice', 30],
        ['2026-12-01', 'payment', -30],
      ]),
    );
    expect(daily.lines).toHaveLength(1);
    expect([daily.lines[0].debit, daily.lines[0].credit, daily.lines[0].balance]).toEqual([30, 30, 0]);
    expect(daily.lines[0].description).toContain('رُدّ للزبائن 80.00');
  });

  it('فاتورة لم تُقبض تُبقي الرصيد ظاهراً', () => {
    const daily = toDailyCashStatement(statement([['2026-12-01', 'invoice', 40]]));
    expect([daily.lines[0].debit, daily.lines[0].credit, daily.closingBalance]).toEqual([40, 0, 40]);
  });

  it('صياغة العدد', () => {
    expect([0, 1, 2, 5, 11, 103].map(salesCountLabel)).toEqual([
      'بلا مبيعات',
      'عملية بيع واحدة',
      'عمليتا بيع',
      '5 عمليات بيع',
      '11 عملية بيع',
      '103 عمليات بيع',
    ]);
  });
});
