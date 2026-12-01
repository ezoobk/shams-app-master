import { useCallback, useEffect, useRef, useState } from 'react';

export type ResponsiveViewMode = 'table' | 'cards';

export const MOBILE_MAX_WIDTH_PX = 767;
const MOBILE_MEDIA_QUERY = `(max-width: ${MOBILE_MAX_WIDTH_PX}px)`;

export interface ViewportEnvLike {
  matchMedia?: (query: string) => { matches: boolean };
  innerWidth?: number;
}

export function resolveIsMobileFromEnv(
  breakpointPx: number = MOBILE_MAX_WIDTH_PX,
  env?: ViewportEnvLike | null,
): boolean {
  const target = env === undefined ? (typeof window !== 'undefined' ? window : null) : env;
  if (!target) return false;
  if (typeof target.matchMedia === 'function') {
    return target.matchMedia(`(max-width: ${breakpointPx}px)`).matches;
  }
  return typeof target.innerWidth === 'number' ? target.innerWidth <= breakpointPx : false;
}

/** Tracks mobile viewport (`max-width: 767px`) safely across SSR, tests, and `matchMedia` updates. */
export function useIsMobile(breakpointPx: number = MOBILE_MAX_WIDTH_PX): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => resolveIsMobileFromEnv(breakpointPx));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const query = breakpointPx === MOBILE_MAX_WIDTH_PX ? MOBILE_MEDIA_QUERY : `(max-width: ${breakpointPx}px)`;
    const mql = window.matchMedia(query);
    setIsMobile(mql.matches);

    const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    const legacyMql = mql as MediaQueryList & {
      addListener?: (cb: (e: MediaQueryListEvent) => void) => void;
      removeListener?: (cb: (e: MediaQueryListEvent) => void) => void;
    };
    if (typeof legacyMql.addListener === 'function') {
      legacyMql.addListener(onChange);
      return () => legacyMql.removeListener?.(onChange);
    }
  }, [breakpointPx]);

  return isMobile;
}

export function normalizeViewMode(value: unknown): ResponsiveViewMode | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === 'table') return 'table';
  if (trimmed === 'cards' || trimmed === 'card' || trimmed === 'grid') return 'cards';
  return null;
}

export function resolveResponsiveStorageKey(storageKey: string, isMobile: boolean): string {
  return isMobile ? `${storageKey}_mobile` : storageKey;
}

export function readStoredViewMode(
  key: string,
  fallback: ResponsiveViewMode,
  storage?: Pick<Storage, 'getItem'> | null,
): ResponsiveViewMode {
  const store = storage === undefined ? (typeof window !== 'undefined' ? window.localStorage : null) : storage;
  if (!store) return fallback;
  try {
    const raw = store.getItem(key);
    if (raw === null || raw === '') return fallback;
    const parsed: unknown =
      raw.startsWith('"') || raw.startsWith('{') || raw.startsWith('[') ? JSON.parse(raw) : raw;
    return normalizeViewMode(parsed) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStoredViewMode(
  key: string,
  mode: ResponsiveViewMode,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const store = storage === undefined ? (typeof window !== 'undefined' ? window.localStorage : null) : storage;
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(mode));
  } catch {
    // Ignore storage quota or restricted context errors
  }
}

export function resolveResponsiveViewModeState(
  storageKey: string,
  isMobile: boolean,
  desktopDefault: ResponsiveViewMode = 'table',
  storage?: Pick<Storage, 'getItem'> | null,
): ResponsiveViewMode {
  const key = resolveResponsiveStorageKey(storageKey, isMobile);
  const fallback: ResponsiveViewMode = isMobile ? 'cards' : desktopDefault;
  return readStoredViewMode(key, fallback, storage);
}

/**
 * Dual-key responsive view mode hook:
 * - On mobile (`< 768px`), reads/writes `${storageKey}_mobile` defaulting to `'cards'`.
 * - On desktop (`>= 768px`), reads/writes `storageKey` defaulting to `desktopDefault` (`'table'`).
 */
export function useResponsiveViewMode(
  storageKey: string,
  desktopDefault: ResponsiveViewMode = 'table',
): [ResponsiveViewMode, (val: ResponsiveViewMode | ((prev: ResponsiveViewMode) => ResponsiveViewMode)) => void] {
  const isMobile = useIsMobile();
  const activeKey = resolveResponsiveStorageKey(storageKey, isMobile);
  const activeFallback: ResponsiveViewMode = isMobile ? 'cards' : desktopDefault;

  const [viewMode, setViewModeState] = useState<ResponsiveViewMode>(() =>
    readStoredViewMode(activeKey, activeFallback),
  );

  const activeKeyRef = useRef(activeKey);
  const currentModeRef = useRef(viewMode);
  activeKeyRef.current = activeKey;
  currentModeRef.current = viewMode;

  useEffect(() => {
    const nextMode = readStoredViewMode(activeKey, activeFallback);
    currentModeRef.current = nextMode;
    setViewModeState(nextMode);
  }, [activeKey, activeFallback]);

  const setViewMode = useCallback(
    (value: ResponsiveViewMode | ((prev: ResponsiveViewMode) => ResponsiveViewMode)) => {
      const candidate = typeof value === 'function' ? value(currentModeRef.current) : value;
      const resolved = normalizeViewMode(candidate) ?? activeFallback;
      currentModeRef.current = resolved;
      setViewModeState(resolved);
      writeStoredViewMode(activeKeyRef.current, resolved);
    },
    [activeFallback],
  );

  return [viewMode, setViewMode];
}
