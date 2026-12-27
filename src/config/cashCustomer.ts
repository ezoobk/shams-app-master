import type { PartyStatement, StatementLine } from '../api/paymentsApi';
import { formatCurrency } from '../utils/formatters';
import { roundMoney } from './payments';

/** One day of the cash customer's statement; `items` are the invoices and vouchers behind it. */
export interface CashDayLine extends StatementLine {
  items: StatementLine[];
}

export type CashStatement = Omit<PartyStatement, 'lines'> & { lines: CashDayLine[] };

/** "3 مبيعات" with Arabic number agreement. */
export function salesCountLabel(n: number): string {
  if (n === 0) return 'بلا مبيعات';
  if (n === 1) return 'عملية بيع واحدة';
  if (n === 2) return 'عمليتا بيع';
  const r = n % 100;
  return r >= 3 && r <= 10 ? `${n} عمليات بيع` : `${n} عملية بيع`;
}

/**
 * The cash customer has hundreds of small sales, so the statement shows one line per day: what was sold
 * and what stayed in the till (receipts less money given back). Balances are unchanged.
 */
export function toDailyCashStatement(statement: PartyStatement): CashStatement {
  const days = new Map<string, StatementLine[]>();
  for (const line of statement.lines) {
    const list = days.get(line.date);
    if (list) list.push(line);
    else days.set(line.date, [line]);
  }
  let totalDebit = 0;
  let totalCredit = 0;
  const lines = Array.from(days, ([date, items]): CashDayLine => {
    const sales = items.filter((i) => i.kind === 'invoice');
    const sold = roundMoney(sales.reduce((s, i) => s + i.debit, 0));
    const refunded = roundMoney(items.reduce((s, i) => s + (i.kind === 'payment' ? i.debit : 0), 0));
    const received = roundMoney(items.reduce((s, i) => s + i.credit, 0) - refunded);
    totalDebit = roundMoney(totalDebit + sold);
    totalCredit = roundMoney(totalCredit + received);
    return {
      date,
      kind: 'invoice',
      ref: '',
      description: `${salesCountLabel(sales.length)}${refunded > 0 ? ` · رُدّ للزبائن ${formatCurrency(refunded)}` : ''}`,
      debit: sold,
      credit: received,
      balance: items[items.length - 1].balance,
      items,
    };
  });
  return { ...statement, lines, totalDebit, totalCredit };
}
