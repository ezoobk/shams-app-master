import { describe, expect, it } from 'vitest';
import { customerLinkNotice, lookalikeCustomers, withCustomerLink } from '../src/config/invoiceCustomer';
import type { Customer, Invoice } from '../src/types';

const invoice = (over: Partial<Invoice> = {}): Invoice =>
  ({ id: 'F1', type: 'نهائية', date: '2026-12-25', customerName: 'شركة النور', items: [], total: 0, discount: 0, netTotal: 0, ...over }) as Invoice;
const customers: Customer[] = [
  { id: 'CASH-CUSTOMER', name: 'عميل نقدي', isCash: true },
  { id: 'C1', name: 'النور' },
  { id: 'C2', name: 'واحة الندى' },
];
const saved = (link: object) => ({ success: true, data: { customerLinks: [{ invoiceId: 'F1', ...link }] } });

describe('ربط الفاتورة بعميلها', () => {
  it('يحتفظ برقم العميل الذي أعاده الخادم ويخبر بتسجيل الجديد', () => {
    const res = saved({ customerId: 'C9', customerName: 'شركة النور', created: true });
    expect(withCustomerLink(invoice(), res).customerId).toBe('C9');
    expect(customerLinkNotice(invoice(), res)).toContain('سُجّل «شركة النور»');
  });

  it('يخبر حين تُحسب الفاتورة على عميل باسم مطابق، ويسكت حين يكون الاسم نفسه أو العميل مختاراً', () => {
    const res = saved({ customerId: 'C1', customerName: 'النور', created: false });
    expect(customerLinkNotice(invoice(), res)).toContain('«النور»');
    expect(customerLinkNotice(invoice({ customerName: 'النور' }), res)).toBeNull();
    expect(customerLinkNotice(invoice({ customerId: 'C1' }), res)).toBeNull();
    expect(withCustomerLink(invoice(), { success: true }).customerId).toBeUndefined();
  });

  it('يسأل فقط عن اسم يشبه عميلاً مسجلاً في فاتورة نهائية', () => {
    const names = (over: Partial<Invoice>) => lookalikeCustomers(invoice(over), customers).map((c) => c.name);
    expect(names({ customerName: 'واحة الندى الحديثة' })).toEqual(['واحة الندى']);
    expect(names({ customerName: 'شركة النور' })).toEqual([]);
    expect(names({ customerName: 'واحة الندى' })).toEqual([]);
    expect(names({ customerName: 'واحة الندى الحديثة', type: 'مبدئية' })).toEqual([]);
    expect(names({ customerName: 'مؤسسة الأفق' })).toEqual([]);
  });
});
