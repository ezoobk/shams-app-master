import { useCallback, useEffect, useState } from 'react';
import type { BrandAccent } from '../types';

export type TableDensity = 'comfortable' | 'compact';
export type FontScale = 'normal' | 'large';

export interface UIPreferences {
  tableDensity: TableDensity;
  fontScale: FontScale;
}

export const UI_PREFS_STORAGE_KEY = 'shams_ui_preferences';

export const DEFAULT_UI_PREFERENCES: UIPreferences = {
  tableDensity: 'comfortable',
  fontScale: 'normal',
};

export const BRAND_ACCENTS: readonly BrandAccent[] = ['duha', 'blue', 'indigo', 'emerald', 'slate', 'teal'] as const;

/** Accent used when a company has not picked one: the ضُحى amber. */
export const DEFAULT_BRAND_ACCENT: BrandAccent = 'duha';

export function resolveBrandAccent(value: unknown): BrandAccent {
  if (typeof value === 'string' && (BRAND_ACCENTS as readonly string[]).includes(value)) {
    return value as BrandAccent;
  }
  return DEFAULT_BRAND_ACCENT;
}

export function getCompanyInitial(companyName: string | null | undefined): string {
  const cleaned = (companyName || '').trim();
  if (!cleaned) return 'S';
  const firstChar = Array.from(cleaned)[0];
  return firstChar ? firstChar.toUpperCase() : 'S';
}

export function parseUIPreferences(raw: string | null): UIPreferences {
  if (!raw) return DEFAULT_UI_PREFERENCES;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_UI_PREFERENCES;
    const obj = parsed as Record<string, unknown>;
    const tableDensity: TableDensity = obj.tableDensity === 'compact' ? 'compact' : 'comfortable';
    const fontScale: FontScale = obj.fontScale === 'large' ? 'large' : 'normal';
    return { tableDensity, fontScale };
  } catch {
    return DEFAULT_UI_PREFERENCES;
  }
}

export function useUIPreferences(brandAccent?: unknown) {
  const [preferences, setPreferences] = useState<UIPreferences>(() => {
    if (typeof window === 'undefined') return DEFAULT_UI_PREFERENCES;
    try {
      return parseUIPreferences(window.localStorage.getItem(UI_PREFS_STORAGE_KEY));
    } catch {
      return DEFAULT_UI_PREFERENCES;
    }
  });

  const resolvedAccent = resolveBrandAccent(brandAccent);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-density', preferences.tableDensity);
    root.setAttribute('data-font-scale', preferences.fontScale);
    root.setAttribute('data-accent', resolvedAccent);
  }, [preferences.tableDensity, preferences.fontScale, resolvedAccent]);

  const updatePreferences = useCallback((patch: Partial<UIPreferences>) => {
    setPreferences((prev) => {
      const next: UIPreferences = {
        tableDensity: patch.tableDensity ?? prev.tableDensity,
        fontScale: patch.fontScale ?? prev.fontScale,
      };
      try {
        window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota / privacy mode errors
      }
      return next;
    });
  }, []);

  return {
    preferences,
    updatePreferences,
    resolvedAccent,
  };
}
