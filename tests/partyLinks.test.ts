import { describe, expect, it } from 'vitest';
import { lookalikeParties, lookalikeQuestion, partyLinkNotice, withPartyLink } from '../src/config/partyLinks';
import type { Customer, Invoice } from '../src/types';

const invoice = (over: Partial<Invoice> = {}): Invoice =>
  ({ id: 'F1', type: 'نهائية', date: '2026-12-25', customerName: 'شركة النور', items: [], total: 0, discount: 0, netTotal: 0, ...over }) as Invoice;
const customers: Customer[] = [
  { id: 'CASH-CUSTOMER', name: 'عميل نقدي', isCash: true },
  { id: 'C1', name: 'النور' },
  { id: 'C2', name: 'واحة الندى' },
];
const saved = (link: object) => ({ success: true, data: { partyLinks: [{ documentId: 'F1', ...link }] } });

describe('ربط الفاتورة بعميلها', () => {
  it('يحتفظ برقم العميل الذي أعاده الخادم ويخبر بتسجيل الجديد', () => {
    const res = saved({ partyId: 'C9', partyName: 'شركة النور', created: true });
    expect(withPartyLink('customer', invoice(), res).customerId).toBe('C9');
    expect(partyLinkNotice('customer', invoice(), res)).toContain('سُجّل «شركة النور»');
  });

  it('يخبر حين تُحسب الفاتورة على عميل باسم مطابق، ويسكت حين يكون الاسم نفسه أو العميل مختاراً', () => {
    const res = saved({ partyId: 'C1', partyName: 'النور', created: false });
    expect(partyLinkNotice('customer', invoice(), res)).toContain('«النور»');
    expect(partyLinkNotice('customer', invoice({ customerName: 'النور' }), res)).toBeNull();
    expect(partyLinkNotice('customer', invoice({ customerId: 'C1' }), res)).toBeNull();
    expect(withPartyLink('customer', invoice(), { success: true }).customerId).toBeUndefined();
  });

  it('يسأل فقط عن اسم يشبه عميلاً مسجلاً', () => {
    const names = (typed: string) => lookalikeParties(typed, customers).map((c) => c.name);
    expect(names('واحة الندى الحديثة')).toEqual(['واحة الندى']);
    expect(names('شركة النور')).toEqual([]);
    expect(names('واحة الندى')).toEqual([]);
    expect(names('مؤسسة الأفق')).toEqual([]);
  });

  it('يعامل المورد في فاتورة الشراء كما يعامل العميل', () => {
    const purchase = { id: 'F1', supplierName: 'مخازن الساحل' };
    const res = saved({ partyId: 'S9', partyName: 'مخازن الساحل', created: true });
    expect(withPartyLink('supplier', purchase, res)).toEqual({ ...purchase, supplierId: 'S9' });
    expect(partyLinkNotice('supplier', purchase, res)).toContain('في الموردين');
    expect(lookalikeQuestion('supplier', 'مخازن', [{ name: 'مخازن الساحل' }]).message).toContain('«مخازن الساحل»');
  });
});
