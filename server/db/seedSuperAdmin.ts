import bcrypt from 'bcrypt';
import type { PoolClient } from 'pg';
import { loadLocalEnvIfPresent } from './migrate';
import { createPool } from './pool';

export interface SeedSuperAdminOptions {
  username?: string;
  password?: string;
  displayName?: string;
  migrationUrl?: string;
}

export interface SeedSuperAdminResult {
  action: 'created' | 'updated';
  userId: string;
  username: string;
  tenantId: string;
  tenantSlug: string;
}

/**
 * Returns the platform tenant `shams`, creating it on a fresh database. Nothing else creates it there:
 * only the SQLite import does, so a new server could otherwise never get its first super admin.
 */
export async function ensurePlatformTenant(client: Pick<PoolClient, 'query'>): Promise<{ id: string; slug: string }> {
  await client.query(
    `INSERT INTO public.tenants (name, slug, plan, status, max_users)
     VALUES ('إدارة المنصة', 'shams', 'enterprise', 'active', 100)
     ON CONFLICT (slug) DO NOTHING`
  );
  const res = await client.query<{ id: string; slug: string }>(
    "SELECT id, slug FROM public.tenants WHERE slug = 'shams' LIMIT 1"
  );
  const platform = res.rows[0];
  if (!platform) {
    throw new Error("[SeedSuperAdmin] لم يتم العثور على مستأجر المنصة الأساسي ('shams').");
  }
  return platform;
}

/**
 * Safely creates or updates an independent `super_admin` user bound to platform tenant `shams`
 * without touching `admin-root` or `is_owner`, while honoring global CI username uniqueness.
 * Strictly exposed as CLI tooling (no public HTTP route).
 */
export async function seedSuperAdmin(options: SeedSuperAdminOptions = {}): Promise<SeedSuperAdminResult> {
  loadLocalEnvIfPresent(process.cwd());

  const migrationUrl = (
    options.migrationUrl ??
    process.env.MIGRATION_DATABASE_URL ??
    process.env.DATABASE_MIGRATION_URL
  )?.trim();
  if (!migrationUrl) {
    throw new Error('[SeedSuperAdmin] متغير البيئة MIGRATION_DATABASE_URL أو DATABASE_MIGRATION_URL مطلوب للتهيئة.');
  }

  const rawUsername = (options.username ?? process.env.SUPER_ADMIN_USERNAME ?? '').trim();
  const rawPassword = options.password ?? process.env.SUPER_ADMIN_PASSWORD ?? '';
  const displayName = (options.displayName ?? 'مدير المنصة الأعلى').trim();

  if (rawUsername.length < 3) {
    throw new Error('[SeedSuperAdmin] متغير SUPER_ADMIN_USERNAME مطلوب (3 أحرف على الأقل).');
  }
  if (rawPassword.length < 12) {
    throw new Error(
      '[SeedSuperAdmin] كلمة مرور SUPER_ADMIN_PASSWORD يجب أن لا تقل عن 12 حرفاً لحماية الإدارة العليا.'
    );
  }

  const pool = createPool(migrationUrl);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const platform = await ensurePlatformTenant(client);

    const collisionRes = await client.query<{
      uid: string;
      id: string;
      role: string;
      tenant_id: string | null;
      username: string;
    }>(
      'SELECT uid, id, role, tenant_id, username FROM public.users WHERE LOWER(BTRIM(username)) = LOWER($1) LIMIT 1',
      [rawUsername]
    );
    const matchedByUsername = collisionRes.rows[0];
    if (matchedByUsername && matchedByUsername.role !== 'super_admin') {
      throw new Error(
        `[SeedSuperAdmin] اسم المستخدم "${rawUsername}" محجوز بالفعل لحساب آخر (${matchedByUsername.id} / ${matchedByUsername.role}). اختر اسماً مختلفاً.`
      );
    }

    const existingSuperRes = await client.query<{
      uid: string;
      id: string;
      username: string;
    }>(
      `SELECT uid, id, username
       FROM public.users
       WHERE role = 'super_admin' AND (id = 'super-admin-root' OR LOWER(BTRIM(username)) = LOWER($1))
       ORDER BY (id = 'super-admin-root') DESC
       LIMIT 1`,
      [rawUsername]
    );
    const existingSuper = existingSuperRes.rows[0];

    const passwordHash = await bcrypt.hash(rawPassword, 12);

    if (existingSuper) {
      const conflictOtherRes = await client.query(
        'SELECT uid FROM public.users WHERE LOWER(BTRIM(username)) = LOWER($1) AND uid <> $2 LIMIT 1',
        [rawUsername, existingSuper.uid]
      );
      if ((conflictOtherRes.rowCount ?? 0) > 0) {
        throw new Error(
          `[SeedSuperAdmin] تعارض فهرس الأسماء العالمي لاسم المستخدم "${rawUsername}".`
        );
      }

      const safeData = {
        id: existingSuper.id,
        username: rawUsername,
        displayName,
        role: 'super_admin',
        jobTitle: 'مدير المنصة',
        isOwner: false,
        isActive: true,
        permissions: {},
      };

      await client.query(
        `UPDATE public.users
         SET tenant_id = $2,
             username = $3,
             display_name = $4,
             password_hash = $5,
             role = 'super_admin',
             job_title = 'مدير المنصة',
             is_active = TRUE,
             is_owner = FALSE,
             data = $6::jsonb,
             updated_at = NOW()
         WHERE uid = $1`,
        [existingSuper.uid, platform.id, rawUsername, displayName, passwordHash, JSON.stringify(safeData)]
      );

      await client.query('COMMIT');
      return {
        action: 'updated',
        userId: existingSuper.id,
        username: rawUsername,
        tenantId: platform.id,
        tenantSlug: platform.slug,
      };
    }

    const userId = 'super-admin-root';
    const safeData = {
      id: userId,
      username: rawUsername,
      displayName,
      role: 'super_admin',
      jobTitle: 'مدير المنصة',
      isOwner: false,
      isActive: true,
      permissions: {},
    };

    await client.query(
      `INSERT INTO public.users (
         tenant_id, id, username, display_name, password_hash, role,
         job_title, permissions, data, is_active, is_owner
       )
       VALUES ($1, $2, $3, $4, $5, 'super_admin', 'مدير المنصة', '{}'::jsonb, $6::jsonb, TRUE, FALSE)`,
      [platform.id, userId, rawUsername, displayName, passwordHash, JSON.stringify(safeData)]
    );

    await client.query('COMMIT');
    return {
      action: 'created',
      userId,
      username: rawUsername,
      tenantId: platform.id,
      tenantSlug: platform.slug,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function seedSuperAdminCLI(): Promise<void> {
  try {
    const result = await seedSuperAdmin();
    console.log(
      `[SeedSuperAdmin] ${result.action.toUpperCase()}: user="${result.username}" (${result.userId}) bound to tenant="${result.tenantSlug}".`
    );
    process.exit(0);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[SeedSuperAdmin] FAILED: ${msg}`);
    process.exit(1);
  }
}
