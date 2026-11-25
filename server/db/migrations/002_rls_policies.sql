-- ============================================================================
-- Shams SaaS - Migration 002: Application Role & Strict Fail-Closed RLS
-- - Creates/hardens non-privileged role `shams_app` (no hardcoded password).
-- - Enables & forces Row Level Security (USING + WITH CHECK) on all 27
--   tenant-governed tables (`tenants`, `tenant_counters`, `users`, and 24 ops).
-- - Locks down `_migrations` and exposes hardened SECURITY DEFINER helpers.
-- ============================================================================

-- 1. Restricted runtime application role (password injected safely by migrate.ts)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'shams_app') THEN
    CREATE ROLE shams_app WITH
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOBYPASSRLS
      NOREPLICATION;
  ELSE
    ALTER ROLE shams_app WITH
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOBYPASSRLS
      NOREPLICATION;
  END IF;
END $$;

-- 2. Schema and table privilege boundaries (Principle of Least Privilege)
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM shams_app;
GRANT USAGE ON SCHEMA public TO shams_app;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON TABLE _migrations FROM shams_app;
REVOKE ALL ON SEQUENCE _migrations_id_seq FROM PUBLIC;
REVOKE ALL ON SEQUENCE _migrations_id_seq FROM shams_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  tenants,
  tenant_counters,
  customers,
  drivers,
  master_materials,
  works_of,
  master_items,
  estimate_categories,
  estimates,
  work_orders,
  invoices,
  deleted_invoices,
  letters,
  shipping_orders,
  store,
  suppliers,
  purchase_invoices,
  users,
  audit_logs,
  hr_shifts,
  hr_employees,
  hr_attendance_logs,
  hr_transactions,
  hr_leaves,
  hr_payroll_records,
  hr_settlements,
  hr_overtime_records
TO shams_app;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO shams_app;
REVOKE ALL ON SEQUENCE _migrations_id_seq FROM shams_app;

-- Ensure future tables/sequences created by migrations automatically grant CRUD only (no DDL)
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO shams_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO shams_app;

-- 3. Strict Fail-Closed RLS on `tenants`
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenants_select_policy ON tenants;
DROP POLICY IF EXISTS tenants_insert_policy ON tenants;
DROP POLICY IF EXISTS tenants_update_policy ON tenants;
DROP POLICY IF EXISTS tenants_delete_policy ON tenants;

CREATE POLICY tenants_select_policy ON tenants
  FOR SELECT
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

CREATE POLICY tenants_insert_policy ON tenants
  FOR INSERT
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
  );

CREATE POLICY tenants_update_policy ON tenants
  FOR UPDATE
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

CREATE POLICY tenants_delete_policy ON tenants
  FOR DELETE
  USING (
    current_setting('app.is_super_admin', true) = 'true'
  );

-- 4. Strict Fail-Closed RLS on `users` (guards multi-tenant isolation & prevents privilege escalation)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_users ON users;

CREATE POLICY tenant_isolation_users ON users
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR (
      tenant_id IS NOT NULL
      AND tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
    )
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR (
      tenant_id IS NOT NULL
      AND role <> 'super_admin'
      AND tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
    )
  );

-- 5. Strict Fail-Closed RLS across `tenant_counters` and all 24 operational tables
DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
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
    'audit_logs',
    'hr_shifts',
    'hr_employees',
    'hr_attendance_logs',
    'hr_transactions',
    'hr_leaves',
    'hr_payroll_records',
    'hr_settlements',
    'hr_overtime_records'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON public.%I '
      'USING (tenant_id = NULLIF(current_setting(''app.current_tenant'', true), '''')::uuid) '
      'WITH CHECK (tenant_id = NULLIF(current_setting(''app.current_tenant'', true), '''')::uuid);',
      tbl,
      tbl
    );
  END LOOP;
END $$;

-- 6. Hardened SECURITY DEFINER authentication/branding lookup functions
CREATE OR REPLACE FUNCTION auth_lookup_user_for_login(
  p_username TEXT,
  p_tenant_slug TEXT DEFAULT NULL
)
RETURNS TABLE (
  uid UUID,
  tenant_id UUID,
  tenant_slug TEXT,
  tenant_status TEXT,
  id TEXT,
  username TEXT,
  display_name TEXT,
  password_hash TEXT,
  role TEXT,
  permissions JSONB,
  is_active BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    u.uid,
    u.tenant_id,
    t.slug AS tenant_slug,
    t.status AS tenant_status,
    u.id,
    u.username,
    u.display_name,
    u.password_hash,
    u.role,
    u.permissions,
    u.is_active
  FROM public.users u
  LEFT JOIN public.tenants t ON t.id = u.tenant_id
  WHERE u.username = btrim(p_username)
    AND u.is_active = TRUE
    AND (
      (
        p_tenant_slug IS NOT NULL
        AND btrim(p_tenant_slug) <> ''
        AND t.slug = btrim(p_tenant_slug)
      )
      OR (
        (p_tenant_slug IS NULL OR btrim(p_tenant_slug) = '')
        AND (
          u.tenant_id IS NULL
          OR (
            SELECT COUNT(*)
            FROM public.users u2
            WHERE u2.username = btrim(p_username)
              AND u2.is_active = TRUE
          ) = 1
        )
      )
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION auth_lookup_user_for_login(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_lookup_user_for_login(TEXT, TEXT) TO shams_app;

CREATE OR REPLACE FUNCTION public_lookup_tenant_by_slug(
  p_slug TEXT
)
RETURNS TABLE (
  id UUID,
  name TEXT,
  slug TEXT,
  status TEXT,
  plan TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.id, t.name, t.slug, t.status, t.plan
  FROM public.tenants t
  WHERE t.slug = btrim(p_slug)
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public_lookup_tenant_by_slug(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_lookup_tenant_by_slug(TEXT) TO shams_app;
