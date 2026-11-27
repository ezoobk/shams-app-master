import { describe, expect, it } from 'vitest';
import {
  executeThermalPrintWithFallback,
  isLoopbackBridgeUrl,
  type LocalPrintBridgeSettings,
} from '../src/api/printBridgeApi';
import {
  buildThermalReceiptData,
  buildThermalReceiptHtml,
  formatThermalLyd,
  type ThermalReceiptPayload,
} from '../src/components/print/thermalPrintUtils';
import type { AppSettings, Invoice } from '../src/types';

const SAMPLE_SETTINGS: AppSettings = {
  companyNameAr: 'شركة شمس للأعمال المعدنية\nالزاوية',
  companyNameEn: 'Shams Co.',
  address: 'الزاوية - الطريق الساحلي',
  cr: '20181',
  phones: '091-1234567',
  email: 'info@shams.ly',
  website: 'shams.ly',
  logoBase64: null,
  outboundLogPath: null,
};

const SAMPLE_INVOICE: Invoice = {
  id: 'INV-2026-0042',
  date: '2026-11-27T14:30:00',
  customerName: 'شركة الوفاق للمقاولات <test>',
  type: 'نهائية',
  items: [
    { id: '1', desc: 'كرفان إداري 6x3م', requestedQty: 2, sellPrice: 12500.5 },
    { id: '2', desc: 'كرفان إداري 6x3م', requestedQty: 1, sellPrice: 12500.5 },
    { id: '3', desc: 'تجهيز كهربائي خاص', qty: 1, unitPrice: 498.5 },
  ],
  total: 38000,
  discount: 500,
  netTotal: 37500,
  notes: 'التسليم خلال أسبوع <script>alert(1)</script>',
};

describe('Thermal 80mm Receipt Utilities & Fallback (T4.3)', () => {
  it('formats Libyan Dinar strictly with 3 decimal digits', () => {
    expect(formatThermalLyd(1250)).toBe('1,250.000');
    expect(formatThermalLyd(15.125)).toBe('15.125');
    expect(formatThermalLyd(0)).toBe('0.000');
  });

  it('builds grouped receipt data with subtotal, discount, net total, and Arabic tafqeet', () => {
    const receipt = buildThermalReceiptData(SAMPLE_INVOICE, SAMPLE_SETTINGS);
    expect(receipt.invoiceId).toBe('INV-2026-0042');
    expect(receipt.companyNameAr).toBe('شركة شمس للأعمال المعدنية');
    expect(receipt.timeStr).toBe('14:30');
    expect(receipt.items).toHaveLength(2);
    expect(receipt.items[0].qty).toBe(3);
    expect(receipt.items[0].total).toBe(37501.5);
    expect(receipt.subtotal).toBe(38000);
    expect(receipt.discount).toBe(500);
    expect(receipt.netTotal).toBe(37500);
    expect(receipt.tafqeet).toContain('دينار ليبي');
    expect(receipt.tafqeet).toContain('سبعة وثلاثون ألف');
  });

  it('generates isolated 80mm thermal HTML with @page size 80mm auto, 72mm safe width, pure B/W contrast, and XSS escaping', () => {
    const receipt = buildThermalReceiptData(SAMPLE_INVOICE, SAMPLE_SETTINGS);
    const html = buildThermalReceiptHtml(receipt);

    expect(html).toContain('@page { size: 80mm auto; margin: 2mm; }');
    expect(html).toContain('width: 72mm');
    expect(html).toContain('color: #000');
    expect(html).toContain('background: #fff');
    expect(html).toContain('tabular-nums');
    expect(html).toContain('37,500.000 د.ل');
    expect(html).toContain('-500.000 د.ل');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('restricts local bridge URLs strictly to loopback hosts', () => {
    expect(isLoopbackBridgeUrl('http://127.0.0.1:19191')).toBe(true);
    expect(isLoopbackBridgeUrl('http://localhost:19191')).toBe(true);
    expect(isLoopbackBridgeUrl('https://192.168.1.50:19191')).toBe(false);
    expect(isLoopbackBridgeUrl('https://evil.example.com')).toBe(false);
  });

  it('falls back cleanly to isolated iframe printing when enabled local bridge is unreachable', async () => {
    const receipt = buildThermalReceiptData(SAMPLE_INVOICE, SAMPLE_SETTINGS);
    const settings: LocalPrintBridgeSettings = {
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:19191',
      token: 'BridgeLocalSecretToken123456',
      printerName: 'XP-80C',
    };

    const iframePrinted: ThermalReceiptPayload[] = [];
    const res = await executeThermalPrintWithFallback(receipt, {
      settings,
      fetchImpl: async () => {
        throw new Error('ECONNREFUSED 127.0.0.1:19191');
      },
      iframePrintFn: async (payload) => {
        iframePrinted.push(payload);
      },
    });

    expect(res.method).toBe('browser_fallback');
    expect(res.notice).toContain('تم التحويل تلقائياً إلى طباعة المتصفح الحرارية');
    expect(iframePrinted).toHaveLength(1);
    expect(iframePrinted[0].invoiceId).toBe('INV-2026-0042');
  });

  it('uses silent local bridge when reachable and omits fallback', async () => {
    const receipt = buildThermalReceiptData(SAMPLE_INVOICE, SAMPLE_SETTINGS);
    const settings: LocalPrintBridgeSettings = {
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:19191',
      token: 'BridgeLocalSecretToken123456',
      printerName: 'XP-80C',
    };

    let iframeCalled = false;
    const res = await executeThermalPrintWithFallback(receipt, {
      settings,
      fetchImpl: async (_url, init) => {
        const hdrs = (init?.headers ?? {}) as Record<string, string>;
        expect(hdrs['X-Shams-Print-Token']).toBe('BridgeLocalSecretToken123456');
        return new Response(JSON.stringify({ success: true, jobId: 'mock-job-1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
      iframePrintFn: async () => {
        iframeCalled = true;
      },
    });

    expect(res.method).toBe('bridge');
    expect(iframeCalled).toBe(false);
  });
});
