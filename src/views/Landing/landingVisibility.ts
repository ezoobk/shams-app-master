/**
 * Decides what a signed-out visitor sees first: the public landing page (first visit to the site root) or
 * the login screen (returning users, tenant links, `?mode=` links and the desktop app).
 */
export const RETURNING_USER_STORAGE_KEY = 'shams_returning_user';

export type PublicEntryScreen = 'landing' | 'login' | 'register';

export interface PublicEntryContext {
  search: string;
  protocol: string;
  userAgent: string;
  /** Someone already signed in from this browser. */
  isReturningUser: boolean;
}

export function resolvePublicEntryScreen(ctx: PublicEntryContext): PublicEntryScreen {
  const params = new URLSearchParams(ctx.search);
  const mode = params.get('mode');
  if (mode === 'register') return 'register';
  if (mode === 'login') return 'login';
  if (mode === 'landing') return 'landing';
  // Company login links and the packaged desktop app go straight to the login form.
  if (params.get('tenant') || params.get('tenantSlug')) return 'login';
  if (ctx.protocol === 'file:' || /electron/i.test(ctx.userAgent)) return 'login';
  return ctx.isReturningUser ? 'login' : 'landing';
}

export function readPublicEntryScreen(): PublicEntryScreen {
  if (typeof window === 'undefined') return 'login';
  let isReturningUser = false;
  try {
    isReturningUser = window.localStorage?.getItem(RETURNING_USER_STORAGE_KEY) === '1';
  } catch {
    // Storage may be blocked; treat as a first visit.
  }
  return resolvePublicEntryScreen({
    search: window.location.search,
    protocol: window.location.protocol,
    userAgent: window.navigator?.userAgent ?? '',
    isReturningUser,
  });
}

export function markReturningUser(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(RETURNING_USER_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}
