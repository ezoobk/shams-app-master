/**
 * A user's own sidebar choices: the menu tabs they hide. Hiding never grants or removes access;
 * permissions and the plan still decide what can be opened. Shared by the API server and the client.
 */

export interface NavPreferences {
  hidden: string[];
  /** Hides the whole «متاح في باقات أخرى» group (company admins only have it). */
  hideLocked: boolean;
}

export const DEFAULT_NAV_PREFERENCES: NavPreferences = { hidden: [], hideLocked: false };

/** Tabs that stay in the menu whatever the user picks, so it is never left empty. */
export const ALWAYS_SHOWN_TABS: readonly string[] = ['dashboard'];

const TAB_ID = /^[A-Za-z][A-Za-z0-9]{0,39}$/;
const MAX_HIDDEN = 50;

/** Cleans stored or submitted preferences: known shape only, valid tab ids, no duplicates. */
export function normalizeNavPreferences(raw: unknown): NavPreferences {
  const obj = raw && typeof raw === 'object' ? (raw as { hidden?: unknown; hideLocked?: unknown }) : {};
  const hideLocked = obj.hideLocked === true;
  const list = Array.isArray(obj.hidden) ? obj.hidden : [];
  const hidden = Array.from(
    new Set(list.filter((id): id is string => typeof id === 'string' && TAB_ID.test(id) && !ALWAYS_SHOWN_TABS.includes(id)))
  ).slice(0, MAX_HIDDEN);
  return { hidden, hideLocked };
}
