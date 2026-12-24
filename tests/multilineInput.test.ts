import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MultilineInput } from '../src/components/ui/Field';
import { buildThermalReceiptHtml, type ThermalReceiptPayload } from '../src/components/print/thermalPrintUtils';

describe('multi-line text entry', () => {
  it('is a one-line textarea that keeps every line of its value', () => {
    const html = renderToStaticMarkup(createElement(MultilineInput, { value: 'باب ألمنيوم\nلون رمادي', readOnly: true }));
    expect(html).toMatch(/^<textarea/);
    expect(html).toContain('rows="1"');
    expect(html).toContain('باب ألمنيوم\nلون رمادي');
  });

  it('keeps the lines of descriptions and notes on the thermal receipt', () => {
    const receipt = {
      invoiceId: 'INV-1', companyNameAr: 'شركة', companySubtitle: '', companyPhones: '', customerName: 'عميل',
      invoiceTypeLabel: 'فاتورة', dateStr: '', timeStr: '', tafqeet: '',
      items: [{ desc: 'سطر أول\nسطر ثان', qty: 1, unitPrice: 5, total: 5 }],
      notes: 'ملاحظة أولى\nملاحظة ثانية',
      discount: 0, subtotal: 5, netTotal: 5,
    } as unknown as ThermalReceiptPayload;
    const html = buildThermalReceiptHtml(receipt);
    expect(html).toContain('سطر أول\nسطر ثان');
    expect(html).toMatch(/\.item-title, \.notes, \.sub \{ white-space: pre-line; \}/);
  });
});
