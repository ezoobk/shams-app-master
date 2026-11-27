import { describe, it, expect } from 'vitest';
import { enqueueToast, type ToastItem } from '../src/context/ToastContext';
import { AR_TRANSLATIONS } from '../src/i18n/ar';
import { EN_TRANSLATIONS } from '../src/i18n/en';

describe('UI Foundation (UI-1)', () => {
  it('enqueueToast caps visible queue at maxItems (default 5)', () => {
    let queue: ToastItem[] = [];
    for (let i = 1; i <= 7; i++) {
      queue = enqueueToast(queue, { id: `t${i}`, message: `Msg ${i}`, type: 'info' });
    }
    expect(queue).toHaveLength(5);
    expect(queue.map((t) => t.id)).toEqual(['t3', 't4', 't5', 't6', 't7']);
  });

  it('AR_TRANSLATIONS and EN_TRANSLATIONS have 100% matching keys including UI-1 keys', () => {
    const arKeys = Object.keys(AR_TRANSLATIONS).sort();
    const enKeys = Object.keys(EN_TRANSLATIONS).sort();
    expect(arKeys).toEqual(enKeys);

    const requiredUiKeys = [
      'ui.confirmTitle',
      'ui.confirmBtn',
      'ui.cancelBtn',
      'ui.closeBtn',
      'ui.emptyTitle',
      'ui.loadingText',
    ];
    for (const key of requiredUiKeys) {
      expect(AR_TRANSLATIONS[key as keyof typeof AR_TRANSLATIONS]).toBeTruthy();
      expect(EN_TRANSLATIONS[key as keyof typeof EN_TRANSLATIONS]).toBeTruthy();
    }
  });
});
