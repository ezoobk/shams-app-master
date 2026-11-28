import { describe, it, expect } from 'vitest';
import { computeIsCompactViewport, COMPACT_VIEWPORT_BREAKPOINT } from '../src/hooks/useCompactViewport';
import {
  computeNextPrintSessionState,
  supportsStampAndSignature,
  type PrintSessionState,
} from '../src/components/print/printControlsHelpers';
import { AR_TRANSLATIONS } from '../src/i18n/ar';
import { EN_TRANSLATIONS } from '../src/i18n/en';

describe('UI-5B: Print Controls, Compact Viewport & Stamp/Signature Isolation', () => {
  it('detects compact viewport below 860px and always returns true on mobile devices', () => {
    expect(COMPACT_VIEWPORT_BREAKPOINT).toBe(860);
    expect(computeIsCompactViewport(859, false)).toBe(true);
    expect(computeIsCompactViewport(860, false)).toBe(false);
    expect(computeIsCompactViewport(1440, false)).toBe(false);
    expect(computeIsCompactViewport(1280, true)).toBe(true);
    expect(computeIsCompactViewport(400, true)).toBe(true);
  });

  it('supports stamp and signature for the 4 document categories and excludes thermal_80mm', () => {
    expect(supportsStampAndSignature({ type: 'INVOICE', printMode: 'a4' })).toBe(true);
    expect(supportsStampAndSignature({ type: 'INVOICE' })).toBe(true);
    expect(supportsStampAndSignature({ type: 'SHIPPING_ORDER' })).toBe(true);
    expect(supportsStampAndSignature({ type: 'LETTER' })).toBe(true);
    expect(supportsStampAndSignature({ type: 'HR_PAYROLL' })).toBe(true);
    expect(supportsStampAndSignature({ type: 'HR_SETTLEMENT' })).toBe(true);
    expect(supportsStampAndSignature({ type: 'HR_OVERTIME_DAILY' })).toBe(true);

    // Thermal 80mm receipt must remain 100% isolated
    expect(supportsStampAndSignature({ type: 'INVOICE', printMode: 'thermal_80mm' })).toBe(false);
    expect(supportsStampAndSignature({ type: 'INVOICE', printMode: 'a4' }, 'thermal_80mm')).toBe(false);

    // Documents without electronic stamp/signature
    expect(supportsStampAndSignature({ type: 'PURCHASE_INVOICE' })).toBe(false);
    expect(supportsStampAndSignature({ type: 'WORK_ORDER' })).toBe(false);
    expect(supportsStampAndSignature({ type: 'ESTIMATE' })).toBe(false);
    expect(supportsStampAndSignature(null)).toBe(false);
  });

  it('automatically resets includeStampAndSignature to true whenever a new document opens', () => {
    const initialWithStampDisabled: PrintSessionState = {
      printData: { type: 'INVOICE', data: { id: 'INV-1' }, printMode: 'a4' },
      printMode: 'a4',
      thermalNotice: null,
      includeStampAndSignature: false,
    };

    const nextLetter = computeNextPrintSessionState(initialWithStampDisabled, {
      type: 'LETTER',
      data: { id: 'LTR-2' },
    });
    expect(nextLetter.includeStampAndSignature).toBe(true);
    expect(nextLetter.printMode).toBe('a4');
    expect(nextLetter.printData?.type).toBe('LETTER');

    const closedState = computeNextPrintSessionState(
      { ...nextLetter, includeStampAndSignature: false },
      null
    );
    expect(closedState.printData).toBeNull();
    expect(closedState.includeStampAndSignature).toBe(true);

    const thermalJob = computeNextPrintSessionState(initialWithStampDisabled, {
      type: 'INVOICE',
      data: { id: 'INV-3' },
      printMode: 'thermal_80mm',
    });
    expect(thermalJob.printMode).toBe('thermal_80mm');
    expect(thermalJob.includeStampAndSignature).toBe(true);
    expect(supportsStampAndSignature(thermalJob.printData, thermalJob.printMode)).toBe(false);
  });

  it('keeps AR and EN print translation keys 100% synchronized', () => {
    const arKeys = Object.keys(AR_TRANSLATIONS).sort();
    const enKeys = Object.keys(EN_TRANSLATIONS).sort();
    expect(arKeys).toEqual(enKeys);

    const printKeys = [
      'print.stampAndSignature',
      'print.includeStampAndSignature',
      'print.withoutStampAndSignature',
      'print.fitScreen',
      'print.zoomFull',
      'print.printBtn',
      'print.stampPlaceholder',
    ] as const;

    for (const k of printKeys) {
      expect(AR_TRANSLATIONS[k]).toBeTruthy();
      expect(EN_TRANSLATIONS[k]).toBeTruthy();
    }
  });
});
