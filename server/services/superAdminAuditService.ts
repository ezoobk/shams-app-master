import { isValidUuid, txQuery } from '../db/tenantContext';

export interface SuperAdminAuditEntryInput {
  actorUserId: string;
  actorUsername: string;
  actionType:
    | 'RECEIPT_APPROVED'
    | 'RECEIPT_REJECTED'
    | 'VOUCHERS_GENERATED'
    | 'TENANT_STATUS_CHANGED'
    | 'TENANT_PLAN_CHANGED'
    | 'TENANT_FEATURES_CHANGED'
    | 'PLAN_UPDATED'
    | 'PLAN_CREATED'
    | 'PLAN_ARCHIVED'
    | 'PLAN_RESTORED'
    | 'TENANT_PRICE_CHANGED'
    | 'DISCOUNT_CODE_SAVED'
    | 'BILLING_SETTINGS_SAVED'
    | 'ACCOUNT_RECOVERY_ISSUED'
    | 'ACCOUNT_RECOVERY_DISMISSED'
    | 'USER_SUSPENDED'
    | 'USER_ACTIVATED'
    | 'PURCHASE_REQUEST_FROZEN'
    | 'PURCHASE_REQUEST_UNFROZEN'
    | 'PURCHASE_REQUEST_DELETED';
  targetTenantId?: string | null;
  targetEntityId?: string | null;
  reason?: string | null;
  details?: Record<string, unknown>;
}

export interface SuperAdminAuditLogView {
  id: string;
  actorUserId: string;
  actorUsername: string;
  actionType: string;
  targetTenantId: string | null;
  targetTenantSlug: string | null;
  targetTenantName: string | null;
  targetEntityId: string | null;
  reason: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

const SENSITIVE_KEY_PATTERN = /(raw.?code|voucher.?code|api.?key|secret|password|token)/i;

function sanitizeDetailsValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return null;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDetailsValue(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeDetailsValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

/**
 * Inserts an append-only audit entry into `public.super_admin_audit_logs` within the active super-admin RLS transaction.
 */
export async function recordSuperAdminAuditInTx(input: SuperAdminAuditEntryInput): Promise<void> {
  const safeTenantId = isValidUuid(input.targetTenantId) ? input.targetTenantId.trim().toLowerCase() : null;
  const safeDetails = sanitizeDetailsValue(input.details ?? {}) as Record<string, unknown>;

  await txQuery(
    `INSERT INTO public.super_admin_audit_logs (
       actor_user_id, actor_username, action_type,
       target_tenant_id, target_entity_id, reason, details
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [
      input.actorUserId || 'super_admin',
      input.actorUsername || 'super_admin',
      input.actionType,
      safeTenantId,
      input.targetEntityId ?? null,
      input.reason ? input.reason.trim() : null,
      JSON.stringify(safeDetails),
    ]
  );
}

interface AuditDbRow {
  id: string;
  actor_user_id: string;
  actor_username: string;
  action_type: string;
  target_tenant_id: string | null;
  target_tenant_slug: string | null;
  target_tenant_name: string | null;
  target_entity_id: string | null;
  reason: string | null;
  details: Record<string, unknown> | null;
  created_at: string | Date;
}

/**
 * Lists recent append-only platform super-admin audit events cleanly ordered newest first.
 */
export async function listSuperAdminAuditLogsInTx(opts: {
  actionType?: string;
  limit?: number;
} = {}): Promise<SuperAdminAuditLogView[]> {
  const limit = Math.max(1, Math.min(opts.limit ?? 100, 200));
  const cleanAction = opts.actionType && opts.actionType !== 'all' ? opts.actionType.trim() : '';

  const whereSql = cleanAction ? 'WHERE l.action_type = $1' : '';
  const params = cleanAction ? [cleanAction, limit] : [limit];
  const limitParam = cleanAction ? '$2' : '$1';

  const res = await txQuery<AuditDbRow>(
    `SELECT l.id, l.actor_user_id, l.actor_username, l.action_type,
            l.target_tenant_id,
            COALESCE(t.slug, l.details->>'tenantSlug') AS target_tenant_slug,
            t.name AS target_tenant_name,
            l.target_entity_id, l.reason, l.details, l.created_at
     FROM public.super_admin_audit_logs l
     LEFT JOIN public.tenants t ON t.id = l.target_tenant_id
     ${whereSql}
     ORDER BY l.created_at DESC
     LIMIT ${limitParam}`,
    params
  );

  return res.rows.map((r) => ({
    id: r.id,
    actorUserId: r.actor_user_id,
    actorUsername: r.actor_username,
    actionType: r.action_type,
    targetTenantId: r.target_tenant_id,
    targetTenantSlug: r.target_tenant_slug,
    targetTenantName: r.target_tenant_name,
    targetEntityId: r.target_entity_id,
    reason: r.reason,
    details: r.details ?? {},
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
  }));
}
