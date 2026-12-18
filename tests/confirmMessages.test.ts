import { describe, expect, it } from 'vitest';
import type { EstimateCartItem, WorkOrder } from '../src/types';
import {
  findInProduction,
  inProductionMessage,
  manufacturingStatus,
} from '../src/views/Invoices/InvoiceEditor/utils/inProductionCheck';
import { workOrdersFromCartMessage } from '../src/views/Estimates/utils/estimatesViewHelpers';

const wo = (id: string, items: Array<Record<string, unknown>>) => ({ id, date: '2026-12-18', items }) as unknown as WorkOrder;

describe('products still in production', () => {
  const orders = [
    wo('WO-1', [{ serialNumber: 'SN-1', desc: 'باب', status: 'قيد التصنيع' }]),
    wo('WO-2', [{ serialNumber: 'SN-2', desc: 'نافذة', status: 'جاهز' }]),
    wo('WO-3', [{ serialNumber: 'SN-3', desc: 'خزانة', status: 'مباع', mfgStatus: 'جاهز' }]),
    wo('WO-4', [{ serialNumber: 'SN-4', desc: 'طاولة', status: 'مباع' }]),
  ];

  it('reads the manufacturing state like the save code', () => {
    expect(manufacturingStatus({ status: 'جاهز' })).toBe('جاهز');
    expect(manufacturingStatus({ status: 'مباع', mfgStatus: 'جاهز' })).toBe('جاهز');
    expect(manufacturingStatus({ status: 'مباع' })).toBe('قيد التصنيع');
  });

  it('lists only the serials being sold that are not ready', () => {
    expect(findInProduction(['SN-1', 'SN-2', 'SN-3'], orders).map((p) => p.serialNumber)).toEqual(['SN-1']);
    expect(findInProduction(['SN-2'], orders)).toEqual([]);
    expect(findInProduction([], orders)).toEqual([]);
  });

  it('names each product and its serial number', () => {
    const msg = inProductionMessage(findInProduction(['SN-1', 'SN-4'], orders));
    expect(msg).toContain('2 منتجات');
    expect(msg).toContain('• باب — SN-1');
    expect(msg).toContain('• طاولة — SN-4');
  });
});

describe('work orders from the estimates cart', () => {
  it('counts one order per unit and says no customer is needed', () => {
    const cart = [
      { id: 'e1', desc: 'باب', requestedQty: 2 },
      { id: 'e2', desc: 'نافذة', requestedQty: 1 },
    ] as unknown as EstimateCartItem[];
    const msg = workOrdersFromCartMessage(cart);
    expect(msg).toContain('سيُنشأ 3 أوامر تصنيع');
    expect(msg).toContain('• باب × 2');
    expect(msg).toContain('لا تحتاج أوامر التصنيع إلى عميل');
  });
});
