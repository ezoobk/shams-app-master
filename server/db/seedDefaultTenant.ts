import type { PoolClient } from 'pg';

export interface SeedTenantOptions {
  slug?: string;
  name?: string;
  plan?: 'starter' | 'pro' | 'enterprise';
  status?: 'trial' | 'active';
  maxUsers?: number;
  settings?: Record<string, unknown>;
  onboardingCompleted?: boolean;
}

export interface SeedTenantResult {
  tenantId: string;
  slug: string;
  countersSeeded: Record<string, number>;
}

const DEFAULT_TENANT_SLUG = 'shams';
const DEFAULT_TENANT_NAME = 'شركة شمس للأعمال المعدنية';
const COUNTER_KEYS = ['ref', 'pinv', 'wo', 'sn', 'inv'] as const;

/**
 * Ensures the target tenant exists idempotently, keeps its subscription aligned, and updates
 * `tenant_counters` monotonically using GREATEST(current_value, EXCLUDED.current_value).
 */
export async function ensureDefaultTenantAndSeedCounters(
  client: PoolClient,
  storeCountersRaw?: unknown,
  options?: SeedTenantOptions
): Promise<SeedTenantResult> {
  const tenantSlug = options?.slug?.trim().toLowerCase() || DEFAULT_TENANT_SLUG;
  const tenantName = options?.name?.trim() || DEFAULT_TENANT_NAME;
  const plan = options?.plan ?? 'enterprise';
  const status = options?.status ?? 'active';
  const maxUsers = options?.maxUsers ?? (plan === 'starter' ? 3 : plan === 'pro' ? 10 : 100);
  const settingsJson = JSON.stringify(options?.settings ?? {});
  const onboardingCompleted = options?.onboardingCompleted ?? true;

  const tenantRes = await client.query<{ id: string }>(
    `INSERT INTO public.tenants (
       name, slug, plan, status, max_users, settings, onboarding_completed, onboarding_completed_at
     )
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, CASE WHEN $7 THEN NOW() ELSE NULL END)
     ON CONFLICT (slug)
     DO UPDATE SET
       name = EXCLUDED.name,
       plan = EXCLUDED.plan,
       status = EXCLUDED.status,
       max_users = EXCLUDED.max_users,
       settings = CASE
         WHEN EXCLUDED.settings <> '{}'::jsonb THEN EXCLUDED.settings
         ELSE public.tenants.settings
       END,
       onboarding_completed = public.tenants.onboarding_completed OR EXCLUDED.onboarding_completed,
       onboarding_completed_at = COALESCE(public.tenants.onboarding_completed_at, EXCLUDED.onboarding_completed_at),
       updated_at = NOW()
     RETURNING id`,
    [tenantName, tenantSlug, plan, status, maxUsers, settingsJson, onboardingCompleted]
  );

  const tenantId = tenantRes.rows[0]?.id;
  if (!tenantId) {
    throw new Error('[SeedTenant] تعذر إنشاء أو استرجاع المستأجر الافتراضي.');
  }

  // Ensure session GUCs point to the target tenant before querying tenant_counters & scanning max
  await client.query("SELECT set_config('app.current_tenant', $1, true)", [tenantId]);
  await client.query("SELECT set_config('app.is_super_admin', 'true', true)");

  await client.query(
    `INSERT INTO public.subscriptions (
       tenant_id, plan_code, status, billing_cycle, current_period_start, current_period_end
     )
     VALUES ($1, $2, $3, 'monthly', NOW(), NOW() + INTERVAL '365 days')
     ON CONFLICT (tenant_id)
     DO UPDATE SET
       plan_code = EXCLUDED.plan_code,
       status = EXCLUDED.status,
       updated_at = NOW()`,
    [tenantId, plan, status]
  );

  const parsedStore =
    typeof storeCountersRaw === 'object' && storeCountersRaw !== null
      ? (storeCountersRaw as Record<string, unknown>)
      : {};

  // SQLite shams_idCounters holds the NEXT seq to issue (e.g. 1 => 0 issued so far).
  const initialLastIssued: Record<string, number> = {
    ref: 0,
    pinv: 0,
    wo: 0,
    sn: 0,
    inv: 0,
  };

  for (const key of COUNTER_KEYS) {
    const rawVal = parsedStore[key];
    if (rawVal !== undefined && rawVal !== null) {
      const parsed = Number.parseInt(String(rawVal), 10);
      if (Number.isFinite(parsed) && parsed >= 1) {
        initialLastIssued[key] = Math.max(initialLastIssued[key], parsed - 1);
      }
    }
  }

  // Also scan existing migrated PG rows (including deleted_invoices) so counters never collide with real document IDs
  const refRows = await client.query<{ id: string }>(
    `SELECT id FROM public.invoices WHERE tenant_id = $1
     UNION ALL SELECT id FROM public.deleted_invoices WHERE tenant_id = $1
     UNION ALL SELECT id FROM public.letters WHERE tenant_id = $1
     UNION ALL SELECT id FROM public.shipping_orders WHERE tenant_id = $1`,
    [tenantId]
  );
  for (const r of refRows.rows) {
    if (!r.id || r.id.includes('PINV')) continue;
    const m = r.id.match(/^Ref-(\d+)/i);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (n > initialLastIssued.ref) initialLastIssued.ref = n;
    }
  }

  const pinvRows = await client.query<{ id: string }>(
    'SELECT id FROM public.purchase_invoices WHERE tenant_id = $1',
    [tenantId]
  );
  for (const r of pinvRows.rows) {
    const m = r.id?.match(/^Ref-(\d+)-PINV/i);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (n > initialLastIssued.pinv) initialLastIssued.pinv = n;
    }
  }

  const woRows = await client.query<{ id: string; items: unknown }>(
    'SELECT id, items FROM public.work_orders WHERE tenant_id = $1',
    [tenantId]
  );
  for (const r of woRows.rows) {
    const mWo = r.id?.match(/^WO-(?:\d+-)?(\d+)/i);
    if (mWo) {
      const n = Number.parseInt(mWo[1], 10);
      if (n > initialLastIssued.wo) initialLastIssued.wo = n;
    }
    if (Array.isArray(r.items)) {
      for (const it of r.items) {
        if (typeof it === 'object' && it !== null && 'serialNumber' in it) {
          const snStr = String((it as { serialNumber: unknown }).serialNumber ?? '').trim();
          const mSn = snStr.match(/^SN-(?:\d+-)?(\d+)/i) || snStr.match(/^(?:SN-)?(\d+)$/i);
          if (mSn) {
            const n = Number.parseInt(mSn[1], 10);
            if (Number.isFinite(n) && n > initialLastIssued.sn) initialLastIssued.sn = n;
          }
        }
      }
    }
  }

  const countersSeeded: Record<string, number> = {};
  for (const key of COUNTER_KEYS) {
    const res = await client.query<{ current_value: string | number }>(
      `INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (tenant_id, counter_key)
       DO UPDATE SET
         current_value = GREATEST(public.tenant_counters.current_value, EXCLUDED.current_value),
         updated_at = NOW()
       RETURNING current_value`,
      [tenantId, key, initialLastIssued[key]]
    );
    countersSeeded[key] = Number(res.rows[0]?.current_value ?? initialLastIssued[key]);
  }

  return { tenantId, slug: tenantSlug, countersSeeded };
}
