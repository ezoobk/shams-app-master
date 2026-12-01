import { describe, expect, it } from 'vitest';
import {
  MOBILE_MAX_WIDTH_PX,
  normalizeViewMode,
  readStoredViewMode,
  resolveIsMobileFromEnv,
  resolveResponsiveStorageKey,
  resolveResponsiveViewModeState,
  writeStoredViewMode,
} from '../src/hooks/useResponsiveViewMode';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    snapshot: () => Object.fromEntries(map.entries()),
  };
}

describe('useResponsiveViewMode dual-key responsive logic', () => {
  it('(أ) defaults to cards on mobile (< 768px) even when desktop key is saved as table', () => {
    const storage = createMemoryStorage({
      wo_viewMode: JSON.stringify('table'),
    });
    const isMobile = resolveIsMobileFromEnv(MOBILE_MAX_WIDTH_PX, {
      matchMedia: (query) => ({ matches: query === '(max-width: 767px)' }),
    });

    expect(isMobile).toBe(true);
    expect(resolveResponsiveViewModeState('wo_viewMode', isMobile, 'table', storage)).toBe('cards');
    expect(storage.getItem('wo_viewMode')).toBe(JSON.stringify('table'));
  });

  it('(ب) defaults to table on desktop (>= 768px) and handles SSR/innerWidth cleanly', () => {
    expect(resolveIsMobileFromEnv(MOBILE_MAX_WIDTH_PX, null)).toBe(false);
    expect(resolveIsMobileFromEnv(MOBILE_MAX_WIDTH_PX, { innerWidth: 1024 })).toBe(false);
    expect(resolveIsMobileFromEnv(MOBILE_MAX_WIDTH_PX, { innerWidth: 390 })).toBe(true);

    const storage = createMemoryStorage();
    expect(resolveResponsiveViewModeState('wo_viewMode', false, 'table', storage)).toBe('table');
  });

  it('(ج) keeps manual mobile and desktop view switches strictly isolated across storage keys', () => {
    const storage = createMemoryStorage();

    const mobileKey = resolveResponsiveStorageKey('shams_dashboard_view_mode', true);
    const desktopKey = resolveResponsiveStorageKey('shams_dashboard_view_mode', false);
    expect(mobileKey).toBe('shams_dashboard_view_mode_mobile');
    expect(desktopKey).toBe('shams_dashboard_view_mode');

    // User on mobile switches manually to table -> only _mobile key is written
    writeStoredViewMode(mobileKey, 'table', storage);
    expect(resolveResponsiveViewModeState('shams_dashboard_view_mode', true, 'table', storage)).toBe('table');
    expect(storage.getItem(desktopKey)).toBeNull();
    expect(resolveResponsiveViewModeState('shams_dashboard_view_mode', false, 'table', storage)).toBe('table');

    // User on desktop switches manually to cards -> mobile preference remains untouched
    writeStoredViewMode(desktopKey, 'cards', storage);
    expect(resolveResponsiveViewModeState('shams_dashboard_view_mode', false, 'table', storage)).toBe('cards');
    expect(resolveResponsiveViewModeState('shams_dashboard_view_mode', true, 'table', storage)).toBe('table');
  });

  it('(د) safely recovers from corrupted or invalid localStorage values and normalizes legacy aliases', () => {
    const storage = createMemoryStorage({
      letters_viewMode_mobile: '{corrupted_json',
      letters_viewMode: JSON.stringify('unexpected_mode'),
      shams_estimates_view_mode: JSON.stringify('card'),
      wo_viewMode: JSON.stringify('grid'),
    });

    expect(resolveResponsiveViewModeState('letters_viewMode', true, 'table', storage)).toBe('cards');
    expect(resolveResponsiveViewModeState('letters_viewMode', false, 'table', storage)).toBe('table');

    // Legacy desktop aliases ('card' / 'grid') migrate cleanly without losing user choice
    expect(normalizeViewMode('card')).toBe('cards');
    expect(normalizeViewMode('grid')).toBe('cards');
    expect(readStoredViewMode('shams_estimates_view_mode', 'table', storage)).toBe('cards');
    expect(readStoredViewMode('wo_viewMode', 'table', storage)).toBe('cards');
  });
});
