-- ============================================================================
-- Shams SaaS - Migration 009: Super Admin Append-Only Audit Log & Role Alignment (T3.1)
-- - Aligns `chk_users_tenant_role` so an independent `super_admin` user can be
--   bound to platform tenant `shams` without disturbing `admin-root` or `is_owner`.
-- - Adds `chk_users_owner_must_be_admin` ensuring protected owners remain tenant admins.
-- - Creates `super_admin_audit_logs` with ENABLE & FORCE ROW LEVEL SECURITY
--   (SELECT & INSERT exclusively when `app.is_super_admin = 'true'`), REVOKE UPDATE/DELETE
--   from PUBLIC and `shams_app`, and BEFORE UPDATE OR DELETE append-only trigger.
-- ============================================================================

-- 1. Allow `super_admin` on platform tenant while enforcing tenant ownership for all non-super-admins
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS chk_users_tenant_role;

ALTER TABLE public.users
  ADD CONSTRAINT chk_users_tenant_role CHECK (
    role = 'super_admin' OR tenant_id IS NOT NULL
  );

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS chk_users_owner_must_be_admin;

ALTER TABLE public.users
  ADD CONSTRAINT chk_users_owner_must_be_admin CHECK (
    is_owner = FALSE OR role = 'admin'
  );

-- 2. Append-Only Platform Super Admin Audit Log
CREATE TABLE IF NOT EXISTS public.super_admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id TEXT NOT NULL,
  actor_username TEXT NOT NULL,
  action_type TEXT NOT NULL,
  target_tenant_id UUID,
  target_entity_id TEXT,
  reason TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_super_admin_audit_created
  ON public.super_admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_super_admin_audit_tenant
  ON public.super_admin_audit_logs (target_tenant_id, created_at DESC);

-- Override ALTER DEFAULT PRIVILEGES explicitly: only SELECT + INSERT for `shams_app`
REVOKE ALL ON TABLE public.super_admin_audit_logs FROM PUBLIC, shams_app;
REVOKE UPDATE, DELETE ON TABLE public.super_admin_audit_logs FROM PUBLIC, shams_app;
GRANT SELECT, INSERT ON TABLE public.super_admin_audit_logs TO shams_app;

ALTER TABLE public.super_admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.super_admin_audit_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS super_admin_audit_logs_admin_select ON public.super_admin_audit_logs;
CREATE POLICY super_admin_audit_logs_admin_select
  ON public.super_admin_audit_logs
  FOR SELECT
  USING (current_setting('app.is_super_admin', true) = 'true');

DROP POLICY IF EXISTS super_admin_audit_logs_admin_insert ON public.super_admin_audit_logs;
CREATE POLICY super_admin_audit_logs_admin_insert
  ON public.super_admin_audit_logs
  FOR INSERT
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true');

-- Append-Only DB Trigger (blocks UPDATE and DELETE unconditionally, even for owners)
CREATE OR REPLACE FUNCTION public.prevent_super_admin_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'APPEND_ONLY_AUDIT_LOG: سجل تدقيق الإدارة العليا للإضافة والقراءة فقط ولا يمكن تعديله أو حذفه.'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_super_admin_audit_append_only ON public.super_admin_audit_logs;
CREATE TRIGGER trg_super_admin_audit_append_only
  BEFORE UPDATE OR DELETE ON public.super_admin_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_super_admin_audit_mutation();
