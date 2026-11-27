import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createPool } from './pool';
import { loadLocalEnvIfPresent } from './migrate';

const EXPECTED_RLS_TABLES = [
  'tenants',
  'tenant_counters',
  'customers',
  'drivers',
  'master_materials',
  'works_of',
  'master_items',
  'estimate_categories',
  'estimates',
  'work_orders',
  'invoices',
  'deleted_invoices',
  'letters',
  'shipping_orders',
  'store',
  'suppliers',
  'purchase_invoices',
  'users',
  'audit_logs',
  'hr_shifts',
  'hr_employees',
  'hr_attendance_logs',
  'hr_transactions',
  'hr_leaves',
  'hr_payroll_records',
  'hr_settlements',
  'hr_overtime_records',
  'agent_devices',
  'super_admin_audit_logs',
  'background_jobs',
  'notification_settings',
  'notification_templates',
  'notification_logs',
];

async function expectPgErrorCode(fn: () => Promise<unknown>, expectedCode: string, label: string): Promise<void> {
  let caughtCode: string | undefined;
  try {
    await fn();
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err) {
      caughtCode = String((err as { code: unknown }).code);
    }
  }
  assert.equal(
    caughtCode,
    expectedCode,
    `Expected PostgreSQL error ${expectedCode} for "${label}", got ${caughtCode ?? 'NO ERROR'}`
  );
}

/**
 * Verifies live Row Level Security isolation using the restricted `shams_app` role.
 */
export async function verifyRlsIsolation(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());

  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured in .env');
  assert.ok(appUrl, 'DATABASE_URL (shams_app connection) must be configured in .env');

  const ownerPool = createPool(migrationUrl);
  const appPool = createPool(appUrl);

  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const runSuffix = tenantA.slice(0, 8);
  const slugA = `rls-verify-a-${runSuffix}`;
  const slugB = `rls-verify-b-${runSuffix}`;

  try {
    // 1. Inspect RLS catalog state across all 28 tables + role flags
    const rlsMeta = await ownerPool.query<{
      relname: string;
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = ANY($1::text[])`,
      [EXPECTED_RLS_TABLES]
    );
    assert.equal(
      rlsMeta.rowCount,
      EXPECTED_RLS_TABLES.length,
      `Expected ${EXPECTED_RLS_TABLES.length} RLS tables, found ${rlsMeta.rowCount}`
    );
    for (const row of rlsMeta.rows) {
      assert.equal(row.relrowsecurity, true, `RLS not enabled on ${row.relname}`);
      assert.equal(row.relforcerowsecurity, true, `FORCE RLS not enabled on ${row.relname}`);
    }

    const roleMeta = await ownerPool.query<{
      rolsuper: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      rolbypassrls: boolean;
      rolcanlogin: boolean;
    }>('SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls, rolcanlogin FROM pg_roles WHERE rolname = $1', [
      'shams_app',
    ]);
    assert.equal(roleMeta.rowCount, 1, 'Role shams_app must exist');
    const role = roleMeta.rows[0];
    assert.equal(role.rolcanlogin, true);
    assert.equal(role.rolsuper, false);
    assert.equal(role.rolcreatedb, false);
    assert.equal(role.rolcreaterole, false);
    assert.equal(role.rolbypassrls, false);

    // 2. Seed two test tenants as owner
    await ownerPool.query('INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3), ($4, $5, $6)', [
      tenantA,
      'شركة الاختبار أ',
      slugA,
      tenantB,
      'شركة الاختبار ب',
      slugB,
    ]);
    await ownerPool.query(
      'INSERT INTO customers (tenant_id, id, name) VALUES ($1, $2, $3), ($4, $5, $6)',
      [tenantA, `C-A-${runSuffix}`, 'عميل أ', tenantB, `C-B-${runSuffix}`, 'عميل ب']
    );
    await ownerPool.query(
      'INSERT INTO store (tenant_id, key, value) VALUES ($1, $2, $3::jsonb), ($4, $5, $6::jsonb)',
      [tenantA, 'test_key', '{"owner":"A"}', tenantB, 'test_key', '{"owner":"B"}']
    );
    await ownerPool.query(
      'INSERT INTO users (tenant_id, id, username, display_name, password_hash, role) VALUES ($1, $2, $3, $4, $5, $6)',
      [tenantA, `U-A-${runSuffix}`, `user_${runSuffix}`, 'مستخدم أ', '$2b$12$testhashplaceholder0000000000000000000000000000000', 'admin']
    );

    const appClient = await appPool.connect();
    try {
      const currentUserRes = await appClient.query<{ current_user: string }>('SELECT current_user');
      assert.equal(currentUserRes.rows[0]?.current_user, 'shams_app', 'App connection must run as shams_app');

      // Case (a): Fail-closed without app.current_tenant and with empty ''
      const noTenantCustomers = await appClient.query('SELECT id FROM customers');
      const noTenantTenants = await appClient.query('SELECT id FROM tenants');
      const noTenantUsers = await appClient.query('SELECT id FROM users');
      assert.equal(noTenantCustomers.rowCount, 0, 'Case (a) customers without tenant must return 0 rows');
      assert.equal(noTenantTenants.rowCount, 0, 'Case (a) tenants without tenant must return 0 rows');
      assert.equal(noTenantUsers.rowCount, 0, 'Case (a) users without tenant must return 0 rows');

      await appClient.query('BEGIN');
      await appClient.query("SELECT set_config('app.current_tenant', '', true)");
      const emptyTenantCustomers = await appClient.query('SELECT id FROM customers');
      assert.equal(emptyTenantCustomers.rowCount, 0, 'Case (a) empty app.current_tenant must fail-closed with 0 rows');
      await appClient.query('ROLLBACK');

      // Case (b): Scoped to tenantA -> sees only A, zero from B
      await appClient.query('BEGIN');
      await appClient.query("SELECT set_config('app.current_tenant', $1, true)", [tenantA]);

      const scopedCustomers = await appClient.query<{ tenant_id: string; id: string }>(
        'SELECT tenant_id, id FROM customers'
      );
      assert.equal(scopedCustomers.rowCount, 1, 'Case (b) must see exactly 1 customer of tenantA');
      assert.equal(scopedCustomers.rows[0]?.tenant_id, tenantA);

      const scopedStore = await appClient.query<{ tenant_id: string; key: string }>(
        'SELECT tenant_id, key FROM store'
      );
      assert.equal(scopedStore.rowCount, 1);
      assert.equal(scopedStore.rows[0]?.tenant_id, tenantA);

      const scopedTenants = await appClient.query<{ id: string }>('SELECT id FROM tenants');
      assert.equal(scopedTenants.rowCount, 1);
      assert.equal(scopedTenants.rows[0]?.id, tenantA);

      // Case (c): Cross-tenant INSERT with tenantB inside tenantA session rejected (42501 RLS violation)
      await appClient.query('SAVEPOINT sp_cross_insert');
      await expectPgErrorCode(
        () =>
          appClient.query('INSERT INTO customers (tenant_id, id, name) VALUES ($1, $2, $3)', [
            tenantB,
            `C-HACK-${runSuffix}`,
            'اختراق',
          ]),
        '42501',
        'Cross-tenant INSERT into customers'
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_cross_insert');

      await appClient.query('SAVEPOINT sp_superadmin_escalation');
      await expectPgErrorCode(
        () =>
          appClient.query(
            'INSERT INTO users (tenant_id, id, username, display_name, password_hash, role) VALUES ($1, $2, $3, $4, $5, $6)',
            [tenantA, `U-ESC-${runSuffix}`, `esc_${runSuffix}`, 'تصعيد', 'x', 'super_admin']
          ),
        '42501',
        'Tenant privilege escalation to super_admin'
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_superadmin_escalation');

      // Case (c2): Regular tenant session sees 0 rows & cannot INSERT/UPDATE/DELETE super_admin_audit_logs
      const noSuperAudit = await appClient.query('SELECT id FROM super_admin_audit_logs');
      assert.equal(noSuperAudit.rowCount, 0, 'Tenant session must see 0 super_admin_audit_logs');

      await appClient.query('SAVEPOINT sp_audit_insert');
      await expectPgErrorCode(
        () =>
          appClient.query(
            'INSERT INTO super_admin_audit_logs (actor_user_id, actor_username, action_type) VALUES ($1, $2, $3)',
            ['u-hack', 'hacker', 'TEST']
          ),
        '42501',
        'Tenant INSERT into super_admin_audit_logs'
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_audit_insert');

      await appClient.query('SAVEPOINT sp_audit_update');
      await expectPgErrorCode(
        () => appClient.query("UPDATE super_admin_audit_logs SET reason = 'tampered'"),
        '42501',
        'Tenant UPDATE on super_admin_audit_logs'
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_audit_update');

      await appClient.query('SAVEPOINT sp_audit_delete');
      await expectPgErrorCode(
        () => appClient.query('DELETE FROM super_admin_audit_logs'),
        '42501',
        'Tenant DELETE on super_admin_audit_logs'
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_audit_delete');

      // Case (c3): Cross-tenant background_jobs insert rejected (42501 RLS violation)
      await appClient.query('SAVEPOINT sp_job_cross_insert');
      await expectPgErrorCode(
        () =>
          appClient.query(
            'INSERT INTO background_jobs (tenant_id, requested_by_user_id, job_type) VALUES ($1, $2, $3)',
            [tenantB, 'u-hack', 'monthly_financial']
          ),
        '42501',
        'Cross-tenant INSERT into background_jobs'
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_job_cross_insert');

      // Case (c4): Cross-tenant notification_settings/templates/logs insert rejected (42501 RLS violation)
      await appClient.query('SAVEPOINT sp_notif_settings_cross');
      await expectPgErrorCode(
        () =>
          appClient.query(
            'INSERT INTO notification_settings (tenant_id, is_enabled) VALUES ($1, $2)',
            [tenantB, true]
          ),
        '42501',
        'Cross-tenant INSERT into notification_settings'
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_notif_settings_cross');

      await appClient.query('SAVEPOINT sp_notif_tpl_cross');
      await expectPgErrorCode(
        () =>
          appClient.query(
            'INSERT INTO notification_templates (tenant_id, event_type, channel, body_template) VALUES ($1, $2, $3, $4)',
            [tenantB, 'invoice_created', 'whatsapp', 'cross']
          ),
        '42501',
        'Cross-tenant INSERT into notification_templates'
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_notif_tpl_cross');

      await appClient.query('SAVEPOINT sp_notif_log_cross');
      await expectPgErrorCode(
        () =>
          appClient.query(
            'INSERT INTO notification_logs (tenant_id, event_type, channel, provider_type, recipient_phone, rendered_message) VALUES ($1, $2, $3, $4, $5, $6)',
            [tenantB, 'manual_test', 'sms', 'mock', '+218910000000', 'cross']
          ),
        '42501',
        'Cross-tenant INSERT into notification_logs'
      );
      await appClient.query('ROLLBACK TO SAVEPOINT sp_notif_log_cross');

      await appClient.query('COMMIT');

      // Case (d): _migrations & DROP TABLE denied for shams_app
      await expectPgErrorCode(
        () => appClient.query('SELECT filename FROM _migrations'),
        '42501',
        'SELECT on _migrations as shams_app'
      );
      await expectPgErrorCode(
        () => appClient.query('DELETE FROM _migrations'),
        '42501',
        'DELETE on _migrations as shams_app'
      );
      await expectPgErrorCode(
        () => appClient.query('DROP TABLE customers'),
        '42501',
        'DROP TABLE customers as shams_app'
      );

      // Verify hardened SECURITY DEFINER auth/branding functions
      const loginLookup = await appClient.query<{ tenant_id: string; username: string }>(
        'SELECT tenant_id, username FROM auth_lookup_user_for_login($1, $2)',
        [`user_${runSuffix}`, slugA]
      );
      assert.equal(loginLookup.rowCount, 1);
      assert.equal(loginLookup.rows[0]?.tenant_id, tenantA);

      const brandLookup = await appClient.query<{ id: string; slug: string }>(
        'SELECT id, slug FROM public_lookup_tenant_by_slug($1)',
        [slugA]
      );
      assert.equal(brandLookup.rowCount, 1);
      assert.equal(brandLookup.rows[0]?.id, tenantA);
    } finally {
      appClient.release();
    }

    console.log(
      `[RLS Verify] PASSED: ${EXPECTED_RLS_TABLES.length}/${EXPECTED_RLS_TABLES.length} tables enforce FORCE RLS, fail-closed without tenant, tenantA isolated from tenantB, cross-tenant/audit mutations & DDL/_migrations denied.`
    );
  } finally {
    // Cleanup seeded test tenants cleanly (cascades to child tables)
    await ownerPool.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [[tenantA, tenantB]]);
    await appPool.end();
    await ownerPool.end();
  }
}

export async function verifyRlsCLI(): Promise<void> {
  try {
    await verifyRlsIsolation();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[RLS Verify] Failed: ${message}`);
    process.exitCode = 1;
  }
}
