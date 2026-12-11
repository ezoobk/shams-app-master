import crypto from 'node:crypto';
import { isValidUuid, txQuery } from '../db/tenantContext';
import { recordSuperAdminAuditInTx } from './superAdminAuditService';

/** How long an issued link stays usable. */
export const PASSWORD_RESET_LINK_TTL_MINUTES = 120;

export class PasswordResetError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
    this.name = 'PasswordResetError';
  }
}

export interface PasswordResetRequestView {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  username: string;
  displayName: string;
  isOwner: boolean;
  /** Phone or other contact typed by whoever filed the request (unverified). */
  contact: string;
  /** Contact details saved in the company settings, to check the requester against. */
  registeredPhones: string;
  registeredEmail: string;
  status: 'pending' | 'issued' | 'completed' | 'dismissed';
  linkExpiresAt: string | null;
  handledBy: string | null;
  createdAt: string;
}

export function hashPasswordResetToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

const toIso = (v: string | Date | null): string | null =>
  v === null ? null : v instanceof Date ? v.toISOString() : String(v);

/** Latest recovery requests across all companies (open ones first). Token hashes are never returned. */
export async function listPasswordResetRequestsInTx(limit = 100): Promise<PasswordResetRequestView[]> {
  const res = await txQuery<{
    id: string;
    tenant_id: string;
    tenant_name: string;
    tenant_slug: string;
    username: string;
    display_name: string;
    is_owner: boolean;
    contact: string;
    phones: string | null;
    email: string | null;
    status: PasswordResetRequestView['status'];
    token_expires_at: string | Date | null;
    handled_by: string | null;
    created_at: string | Date;
  }>(
    `SELECT r.id, r.tenant_id, t.name AS tenant_name, t.slug AS tenant_slug,
            u.username, u.display_name, u.is_owner, r.contact,
            s.value->>'phones' AS phones, s.value->>'email' AS email,
            r.status, r.token_expires_at, r.handled_by, r.created_at
     FROM public.password_reset_requests r
     JOIN public.tenants t ON t.id = r.tenant_id
     JOIN public.users u ON u.uid = r.user_uid
     LEFT JOIN public.store s ON s.tenant_id = r.tenant_id AND s.key = 'shams_appSettings'
     ORDER BY (r.status = 'pending') DESC, r.created_at DESC
     LIMIT $1`,
    [Math.max(1, Math.min(limit, 200))]
  );
  return res.rows.map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    tenantName: r.tenant_name,
    tenantSlug: r.tenant_slug,
    username: r.username,
    displayName: r.display_name,
    isOwner: r.is_owner,
    contact: r.contact,
    registeredPhones: r.phones ?? '',
    registeredEmail: r.email ?? '',
    status: r.status,
    linkExpiresAt: toIso(r.token_expires_at),
    handledBy: r.handled_by,
    createdAt: toIso(r.created_at) as string,
  }));
}

interface Actor {
  requestId: string;
  actorUserId: string;
  actorUsername: string;
}

/**
 * Issues a single-use link token for an open request (re-issuing replaces the previous token).
 * The raw token is returned once and never stored or logged.
 */
export async function issuePasswordResetLinkInTx(input: Actor): Promise<{ token: string; expiresAt: string }> {
  if (!isValidUuid(input.requestId)) {
    throw new PasswordResetError('طلب الاستعادة غير موجود.', 404, 'RESET_REQUEST_NOT_FOUND');
  }
  const token = crypto.randomBytes(32).toString('base64url');
  const res = await txQuery<{ tenant_id: string; username: string; token_expires_at: string | Date }>(
    `UPDATE public.password_reset_requests r
     SET status = 'issued', token_hash = $2, handled_by = $3, updated_at = NOW(),
         token_expires_at = NOW() + make_interval(mins => $4)
     FROM public.users u
     WHERE r.id = $1 AND r.status IN ('pending', 'issued') AND u.uid = r.user_uid AND u.is_active = TRUE
     RETURNING r.tenant_id, u.username, r.token_expires_at`,
    [input.requestId, hashPasswordResetToken(token), input.actorUsername, PASSWORD_RESET_LINK_TTL_MINUTES]
  );
  const row = res.rows[0];
  if (!row) {
    throw new PasswordResetError('طلب الاستعادة مغلق أو غير موجود.', 409, 'RESET_REQUEST_CLOSED');
  }
  await recordSuperAdminAuditInTx({
    actorUserId: input.actorUserId,
    actorUsername: input.actorUsername,
    actionType: 'ACCOUNT_RECOVERY_ISSUED',
    targetTenantId: row.tenant_id,
    targetEntityId: input.requestId,
    details: { username: row.username },
  });
  return { token, expiresAt: toIso(row.token_expires_at) as string };
}

/** Closes a request without a password change; an already issued link stops working. */
export async function dismissPasswordResetInTx(input: Actor): Promise<void> {
  const res = isValidUuid(input.requestId)
    ? await txQuery<{ tenant_id: string }>(
        `UPDATE public.password_reset_requests
         SET status = 'dismissed', token_hash = NULL, token_expires_at = NULL, handled_by = $2, updated_at = NOW()
         WHERE id = $1 AND status IN ('pending', 'issued')
         RETURNING tenant_id`,
        [input.requestId, input.actorUsername]
      )
    : null;
  const row = res?.rows[0];
  if (!row) {
    throw new PasswordResetError('طلب الاستعادة مغلق أو غير موجود.', 409, 'RESET_REQUEST_CLOSED');
  }
  await recordSuperAdminAuditInTx({
    actorUserId: input.actorUserId,
    actorUsername: input.actorUsername,
    actionType: 'ACCOUNT_RECOVERY_DISMISSED',
    targetTenantId: row.tenant_id,
    targetEntityId: input.requestId,
  });
}
