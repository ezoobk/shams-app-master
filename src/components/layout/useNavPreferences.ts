import { useCallback, useEffect, useState } from 'react';
import { getNavPreferences, saveNavPreferences } from '../../api/client';
import { DEFAULT_NAV_PREFERENCES, normalizeNavPreferences, type NavPreferences } from '../../config/navPreferences';

const STORAGE_PREFIX = 'shams_nav_prefs:';

function readCached(userKey: string | null): NavPreferences {
  if (!userKey || typeof window === 'undefined') return DEFAULT_NAV_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + userKey);
    return raw ? normalizeNavPreferences(JSON.parse(raw)) : DEFAULT_NAV_PREFERENCES;
  } catch {
    return DEFAULT_NAV_PREFERENCES;
  }
}

function writeCached(userKey: string | null, prefs: NavPreferences) {
  if (!userKey) return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + userKey, JSON.stringify(prefs));
  } catch {
    // Storage full or blocked: the server copy is still saved.
  }
}

/**
 * The signed-in user's hidden menu tabs. Saved on the server so they follow the user to any device;
 * a local copy per user shows the menu right away while the server answers.
 */
export function useNavPreferences(userKey: string | null) {
  const [prefs, setPrefs] = useState<NavPreferences>(() => readCached(userKey));

  useEffect(() => {
    setPrefs(readCached(userKey));
    if (!userKey) return;
    let cancelled = false;
    void getNavPreferences().then((res) => {
      if (cancelled || !res.success || !res.data) return;
      const fromServer = normalizeNavPreferences(res.data);
      setPrefs(fromServer);
      writeCached(userKey, fromServer);
    });
    return () => {
      cancelled = true;
    };
  }, [userKey]);

  /** Applies the change at once; resolves false when the server did not save it. */
  const save = useCallback(
    async (next: NavPreferences): Promise<boolean> => {
      const clean = normalizeNavPreferences(next);
      setPrefs(clean);
      writeCached(userKey, clean);
      const res = await saveNavPreferences(clean);
      return res.success;
    },
    [userKey]
  );

  return { hidden: prefs.hidden, hideLocked: prefs.hideLocked, save };
}
