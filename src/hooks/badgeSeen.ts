/** Record ids the user has already seen, per sidebar page. */
export type SeenIds = Record<string, string[]>;

type WithId = { id: string };

/** Records on a page the user has not seen. A page with no record yet counts nothing. */
export function countUnseen(seen: SeenIds, tabId: string, list: WithId[]): number {
  const known = seen[tabId];
  if (!known) return 0;
  const set = new Set(known);
  return list.filter((item) => item?.id && !set.has(item.id)).length;
}

/**
 * The open page sees everything on it. With `initialize`, a page with no record yet starts from what
 * is loaded now, so the first sign-in does not show every old record as new; pass it only once the
 * lists have had time to load. Returns `seen` itself when nothing changed.
 */
export function rememberSeen(
  seen: SeenIds,
  lists: Record<string, WithId[]>,
  activeTab: string,
  initialize: boolean
): SeenIds {
  let next = seen;
  for (const [tabId, list] of Object.entries(lists)) {
    const known = seen[tabId];
    const isOpen = tabId === activeTab;
    if (!isOpen && (known || !initialize)) continue;
    const ids = list.map((item) => item?.id).filter((id): id is string => Boolean(id));
    if (known && known.length === ids.length && ids.every((id, i) => id === known[i])) continue;
    if (next === seen) next = { ...seen };
    next[tabId] = ids;
  }
  return next;
}
