/** Pages that open from a link whether or not someone is signed in. */
export type LegalPageId = 'terms' | 'privacy';
export type StandalonePage =
  | { kind: 'reset'; token: string }
  | { kind: 'legal'; page: LegalPageId }
  | { kind: 'customers' }
  | { kind: 'requests' };

export function resolveStandalonePage(location: { search: string; hash: string }): StandalonePage | null {
  const token = new URLSearchParams(location.hash.replace(/^#/, '')).get('reset')?.trim();
  if (token) return { kind: 'reset', token };
  const page = new URLSearchParams(location.search).get('page');
  if (page === 'customers') return { kind: 'customers' };
  if (page === 'requests') return { kind: 'requests' };
  return page === 'terms' || page === 'privacy' ? { kind: 'legal', page } : null;
}
