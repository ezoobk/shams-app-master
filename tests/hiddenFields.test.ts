import { describe, expect, it } from 'vitest';
import { hideCosts, hideSalaries, visibleRow, withCostsOf } from '../server/services/hiddenFields';

const line = { id: 'E1', desc: 'كرفان', sellPrice: 900, totalCost: 700, profit: 200, profitPercentage: 28, materials: [{ id: 1, name: 'صاج', qty: 2, price: 50, isVisible: true }] };

describe('costs and salaries kept from who may not see them', () => {
  it('drops costs at any depth and keeps what an invoice prints', () => {
    const out = hideCosts({ id: 'WO1', items: [{ ...line, _wo: { items: [line] } }] });
    expect(JSON.stringify(out)).not.toMatch(/totalCost|profit|"price"/);
    expect(out.items[0]).toMatchObject({ sellPrice: 900, materials: [{ id: 1, name: 'صاج', qty: 2, isVisible: true }] });
    expect(line.totalCost).toBe(700);
  });

  it('drops pay and keeps the employee', () => {
    expect(hideSalaries({ employee: { id: 'E', name: 'موظف', basicSalary: 5, dailyRate: 1, overtimeFixedAmount: 2 }, workedHours: 8 })).toEqual({
      employee: { id: 'E', name: 'موظف' },
      workedHours: 8,
    });
  });

  it('touches only the tables that carry them', () => {
    const none = { costs: false, salaries: false };
    const purchase = { id: 'P', amount: 5, items: [{ price: 3, cost: 1 }] };
    expect(visibleRow('purchase_invoices', purchase, none)).toEqual(purchase);
    expect(visibleRow('hr_transactions', { id: 'T', amount: 5 }, none)).toEqual({ id: 'T' });
    expect(visibleRow('hr_transactions', { id: 'T', amount: 5 }, { costs: false, salaries: true })).toEqual({ id: 'T', amount: 5 });
  });

  it('puts costs back on a saved product', () => {
    const [sent] = [hideCosts(line)].map((l) => ({ ...l, sellPrice: 950 }));
    expect(withCostsOf(sent, line, true)).toEqual({ ...line, sellPrice: 950 });
    // Without `replace`, a cost someone who sees it has changed is kept.
    expect(withCostsOf({ ...line, totalCost: 800 }, line, false).totalCost).toBe(800);
  });
});
