/**
 * What a user has seen of the first-use guide (`users.guide_state`). Shared by the API server and the client.
 */
export interface GuideState {
  /** Finished or skipped guides: `welcome`, then page keys. */
  seen: string[];
  /**
   * Whether a page explains itself the first time it opens. Off unless the user turns it on: only the general
   * tour opens by itself. (The older `auto`, on for everyone, is ignored.)
   */
  autoPages: boolean;
}

export const EMPTY_GUIDE_STATE: GuideState = { seen: [], autoPages: false };

const GUIDE_KEY = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
const MAX_SEEN = 100;

/** Cleans stored or submitted state: known shape only, valid keys, no duplicates. */
export function normalizeGuideState(raw: unknown): GuideState {
  const obj = raw && typeof raw === 'object' ? (raw as { seen?: unknown; autoPages?: unknown }) : {};
  const list = Array.isArray(obj.seen) ? obj.seen : [];
  const seen = Array.from(new Set(list.filter((k): k is string => typeof k === 'string' && GUIDE_KEY.test(k)))).slice(0, MAX_SEEN);
  return { seen, autoPages: obj.autoPages === true };
}

/** What was seen on either side stays seen, so two open devices never undo each other; `autoPages` is the newer choice. */
export function mergeGuideState(saved: GuideState, next: GuideState): GuideState {
  return normalizeGuideState({ seen: [...saved.seen, ...next.seen], autoPages: next.autoPages });
}
