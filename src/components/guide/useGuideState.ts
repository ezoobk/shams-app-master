import { useCallback, useEffect, useRef, useState } from 'react';
import { getGuideState, saveGuideState } from '../../api/client';
import { EMPTY_GUIDE_STATE, mergeGuideState, normalizeGuideState, type GuideState } from '../../config/guideState';
import { WELCOME_KEY } from '../../config/pageGuides';

const STORAGE_PREFIX = 'shams_guide:';

function readCached(userKey: string): GuideState {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + userKey);
    return raw ? normalizeGuideState(JSON.parse(raw)) : EMPTY_GUIDE_STATE;
  } catch {
    return EMPTY_GUIDE_STATE;
  }
}

function writeCached(userKey: string, state: GuideState) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + userKey, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the server copy is still saved.
  }
}

/**
 * What the signed-in user has seen of the guide, saved in their account so it does not repeat on another
 * device. `ready` stays false until the server answers: nothing opens by itself on a guess.
 */
export function useGuideState(userKey: string | null) {
  const [loaded, setLoaded] = useState<{ userKey: string; state: GuideState } | null>(null);
  const current = useRef<GuideState>(EMPTY_GUIDE_STATE);

  useEffect(() => {
    if (!userKey) return;
    let cancelled = false;
    current.current = readCached(userKey);
    void getGuideState().then((res) => {
      if (cancelled || !res.success || !res.data) return;
      const server = normalizeGuideState(res.data);
      // Anything seen here while the server was unreachable still counts.
      const state = mergeGuideState(current.current, server);
      current.current = state;
      writeCached(userKey, state);
      setLoaded({ userKey, state });
      if (state.seen.length > server.seen.length) void saveGuideState(state);
    });
    return () => {
      cancelled = true;
    };
  }, [userKey]);

  const update = useCallback(
    (change: Partial<GuideState>) => {
      if (!userKey) return;
      const state = mergeGuideState(current.current, { ...current.current, ...change });
      current.current = state;
      writeCached(userKey, state);
      setLoaded((prev) => (prev?.userKey === userKey ? { userKey, state } : prev));
      void saveGuideState(state);
    },
    [userKey]
  );

  const ready = loaded !== null && loaded.userKey === userKey;
  const state = ready ? loaded.state : EMPTY_GUIDE_STATE;
  const markSeen = useCallback((key: string) => update({ seen: [key] }), [update]);
  const setAutoPages = useCallback((autoPages: boolean) => update({ autoPages }), [update]);
  /** Nothing opens by itself any more, on this device or another. */
  const stopTours = useCallback(() => update({ seen: [WELCOME_KEY], autoPages: false }), [update]);
  return { ready, state, markSeen, setAutoPages, stopTours };
}
