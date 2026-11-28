import { describe, it, expect } from 'vitest';
import {
  formatInvoiceCustomerSalutation,
  resolvePrintHeaderConfig,
  sanitizePrintHeaderConfig,
} from '../src/components/print/printHeader';
import { AR_TRANSLATIONS } from '../src/i18n/ar';
import { EN_TRANSLATIONS } from '../src/i18n/en';

describe('UI-5C: Print Header Config, Neutral Defaults & Invoice Salutation', () => {
  it('builds strictly neutral SaaS defaults for non-Shams tenants with zero Shams strings or logo', () => {
    const config = resolvePrintHeaderConfig(
      {},
      { id: 'tenant-2', name: 'شركة النخبة للصناعات الهندسية', slug: 'elite-eng' }
    );

    const serialized = JSON.stringify(config);
    expect(serialized).not.toContain('شمس');
    expect(serialized.toLowerCase()).not.toContain('shams');
    expect(serialized).not.toContain('shamsLogo');

    const companyArItem = config.items.find((i) => i.id === 'company-ar');
    expect(companyArItem?.value).toBe('شركة النخبة للصناعات الهندسية');
    expect(companyArItem?.visible).toBe(true);
    expect(config.hideHeaderForPreprinted).toBe(false);
    expect(config.customerSalutationStyle).toBe('formal_sada');
  });

  it('clamps preprintedTopMarginMm (0-90), fontSizePx (8-36), sorts by order, and strips data:image Base64', () => {
    const lowClamped = sanitizePrintHeaderConfig({
      preprintedTopMarginMm: -25,
      items: [
        {
          id: 'b',
          type: 'text',
          value: 'ثانياً',
          align: 'start',
          color: '#000000',
          fontSizePx: 4,
          bold: false,
          dir: 'rtl',
          visible: true,
          order: 5,
        },
        {
          id: 'a',
          type: 'image',
          value: 'data:image/png;base64,iVBORw0KGgo=',
          url: 'data:image/jpeg;base64,/9j/4AAQ',
          storageKey: 'data:image/webp;base64,UklGRg==',
          align: 'center',
          color: '#000000',
          fontSizePx: 99,
          bold: false,
          dir: 'rtl',
          visible: true,
          order: 1,
        },
      ],
    });

    expect(lowClamped.preprintedTopMarginMm).toBe(0);
    expect(lowClamped.items.map((i) => i.id)).toEqual(['a', 'b']);
    expect(lowClamped.items[0].order).toBe(0);
    expect(lowClamped.items[1].order).toBe(1);
    expect(lowClamped.items[0].fontSizePx).toBe(36);
    expect(lowClamped.items[1].fontSizePx).toBe(8);
    expect(lowClamped.items[0].value).toBe('');
    expect(lowClamped.items[0].url).toBe('');
    expect(lowClamped.items[0].storageKey).toBe('');

    const highClamped = sanitizePrintHeaderConfig({ preprintedTopMarginMm: 140, items: [] });
    expect(highClamped.preprintedTopMarginMm).toBe(90);
  });

  it('formats customer salutation for formal_sada and direct_label while preserving technician wording', () => {
    expect(formatInvoiceCustomerSalutation('شركة الأفق', 'formal_sada', false)).toBe(
      'السادة / شركة الأفق المحترمين'
    );
    expect(formatInvoiceCustomerSalutation('شركة الأفق', 'direct_label', false)).toBe(
      'اسم العميل / شركة الأفق'
    );
    expect(formatInvoiceCustomerSalutation('أحمد علي', 'formal_sada', true)).toBe(
      'السيد الفني / أحمد علي المحترم'
    );
    expect(formatInvoiceCustomerSalutation('أحمد علي', 'direct_label', true)).toBe(
      'السيد الفني / أحمد علي المحترم'
    );
  });

  it('keeps AR and EN printLayout translation keys 100% synchronized', () => {
    const arKeys = Object.keys(AR_TRANSLATIONS).sort();
    const enKeys = Object.keys(EN_TRANSLATIONS).sort();
    expect(arKeys).toEqual(enKeys);

    const requiredKeys = [
      'settings.tabPrintLayout',
      'printLayout.title',
      'printLayout.preprintedLabel',
      'printLayout.topMarginMm',
      'printLayout.salutationLabel',
      'printLayout.salutationFormal',
      'printLayout.salutationDirect',
      'printLayout.resetDefaults',
      'printLayout.livePreviewTitle',
    ] as const;

    for (const k of requiredKeys) {
      expect(AR_TRANSLATIONS[k]).toBeTruthy();
      expect(EN_TRANSLATIONS[k]).toBeTruthy();
    }
  });
});
