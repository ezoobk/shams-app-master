import { getPool } from '../db/pool';

/**
 * Sign-in tokens cut off by the platform owner (a suspended user). Kept in memory for a per-request check,
 * reloaded from `users.sessions_revoked_at` every 30 seconds so every API process sees the same list.
 */
const revokedAt = new Map<string, number>();
let syncTimer: ReturnType<typeof setInterval> | null = null;

const keyOf = (tenantId: string | null | undefined, userId: string) => `${(tenantId ?? '').toLowerCase()}|${userId}`;

/** Marks this user's existing tokens as no longer valid (milliseconds since epoch). */
export function markSessionsRevoked(tenantId: string, userId: string, atMs = Date.now()): void {
  revokedAt.set(keyOf(tenantId, userId), atMs);
}

/** Whether a token was issued before the user's sessions were cut off (`iat` is in whole seconds). */
export function isSessionRevoked(payload: { tenantId?: string | null; id: string; iat?: number }): boolean {
  const at = revokedAt.get(keyOf(payload.tenantId, payload.id));
  if (at === undefined) return false;
  return (payload.iat ?? 0) * 1000 < at;
}

export async function refreshSessionRevocations(): Promise<void> {
  const res = await getPool().query<{ tenant_id: string; user_id: string; revoked_at: Date | string }>(
    'SELECT tenant_id, user_id, revoked_at FROM public.auth_recent_session_revocations()'
  );
  const next = new Map<string, number>();
  for (const r of res.rows) {
    next.set(keyOf(r.tenant_id, r.user_id), new Date(r.revoked_at).getTime());
  }
  // Keep marks made in this process since the query started (the DB row is committed right after).
  for (const [k, v] of revokedAt) if (!next.has(k) && v > Date.now() - 60_000) next.set(k, v);
  revokedAt.clear();
  for (const [k, v] of next) revokedAt.set(k, v);
}

/**
 * Reloads the list once the current request's transaction has committed (the response is sent after
 * COMMIT), so a suspension made in this request takes effect on the very next request.
 */
export function refreshSessionRevocationsAfterResponse(
  res: { once: (event: 'finish', cb: () => void) => unknown; statusCode?: number },
  revoked?: { tenantId: string; userIds: string[] }
): void {
  res.once('finish', () => {
    // Mark the known users at once (the response is sent only after COMMIT), so the very next request
    // is refused even before the reload below returns.
    if (revoked && (res.statusCode ?? 200) < 400) {
      const at = Date.now();
      for (const id of revoked.userIds) markSessionsRevoked(revoked.tenantId, id, at);
    }
    void refreshSessionRevocations().catch(() => undefined);
  });
}

/** Starts the background reload once; called by the API server at start-up (not by in-process checks). */
export function ensureSessionRevocationSync(): void {
  if (syncTimer) return;
  const run = () => void refreshSessionRevocations().catch(() => undefined);
  syncTimer = setInterval(run, 30_000);
  syncTimer.unref?.();
  run();
}

export function stopSessionRevocationSync(): void {
  if (syncTimer) clearInterval(syncTimer);
  syncTimer = null;
}
