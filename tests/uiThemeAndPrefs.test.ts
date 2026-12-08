import { describe, it, expect } from 'vitest';
import {
  DEFAULT_UI_PREFERENCES,
  getCompanyInitial,
  parseUIPreferences,
  resolveBrandAccent,
} from '../src/hooks/useUIPreferences';
import { buildThermalReceiptData, buildThermalReceiptHtml } from '../src/components/print/thermalPrintUtils';

describe('UI Theme & Preferences (UI-2)', () => {
  it('parseUIPreferences recovers gracefully from corrupted JSON and unknown values', () => {
    expect(parseUIPreferences(null)).toEqual(DEFAULT_UI_PREFERENCES);
    expect(parseUIPreferences('{bad json')).toEqual(DEFAULT_UI_PREFERENCES);
    expect(parseUIPreferences('{"tableDensity":"ultra","fontScale":"huge"}')).toEqual(DEFAULT_UI_PREFERENCES);
    expect(parseUIPreferences('{"tableDensity":"compact","fontScale":"large"}')).toEqual({
      tableDensity: 'compact',
      fontScale: 'large',
    });
  });

  it('getCompanyInitial extracts neutral first character for Arabic, English, and empty names', () => {
    expect(getCompanyInitial('شمس للأعمال المعدنية')).toBe('ش');
    expect(getCompanyInitial('  acme steel')).toBe('A');
    expect(getCompanyInitial('')).toBe('S');
    expect(getCompanyInitial(null)).toBe('S');
  });

  it('resolveBrandAccent validates allowed accents and falls back to the Duha amber', () => {
    expect(resolveBrandAccent('emerald')).toBe('emerald');
    expect(resolveBrandAccent('teal')).toBe('teal');
    expect(resolveBrandAccent('blue')).toBe('blue');
    expect(resolveBrandAccent('purple')).toBe('duha');
    expect(resolveBrandAccent(undefined)).toBe('duha');
  });

  it('80mm thermal receipt HTML is isolated from screen theme attributes', () => {
    const payload = buildThermalReceiptData(
      {
        id: 'INV-001',
        date: '2026-11-27',
        customerName: 'عميل تجريبي',
        type: 'نهائية',
        items: [{ id: '1', desc: 'Item 1', qty: 1, price: 100, total: 100 }],
        total: 100,
        discount: 0,
        netTotal: 100,
      },
      {
        companyNameAr: 'Test Co',
        companyNameEn: 'Test Co',
        address: '',
        cr: '',
        phones: '',
        email: '',
        website: '',
        logoBase64: null,
        outboundLogPath: null,
      }
    );
    const html = buildThermalReceiptHtml(payload);
    expect(html).not.toContain('data-font-scale');
    expect(html).not.toContain('data-density');
    expect(html).not.toContain('data-accent');
  });
});
