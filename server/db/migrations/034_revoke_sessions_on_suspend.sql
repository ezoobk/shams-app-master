-- ============================================================================
-- Duha - Migration 034: Any suspension ends open sessions
-- - A user switched from active to inactive (by the company admin, the platform
--   owner or any other path) gets users.sessions_revoked_at = NOW().
-- - A company leaving «active/trial» (frozen, cancelled, unpaid) gets the same
--   for all its users, since sign-in is refused for those statuses anyway.
-- The API compares sign-in tokens against these times (see 033).
-- ============================================================================

CREATE OR REPLACE FUNCTION users_revoke_sessions_on_deactivate()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.is_active = TRUE AND NEW.is_active IS DISTINCT FROM TRUE THEN
    NEW.sessions_revoked_at := NOW();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_revoke_sessions_on_deactivate ON public.users;
CREATE TRIGGER trg_users_revoke_sessions_on_deactivate
  BEFORE UPDATE OF is_active ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION users_revoke_sessions_on_deactivate();

CREATE OR REPLACE FUNCTION tenants_revoke_sessions_on_suspend()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.status IN ('active', 'trial') AND NEW.status NOT IN ('active', 'trial') THEN
    UPDATE public.users
    SET sessions_revoked_at = NOW()
    WHERE tenant_id = NEW.id AND role <> 'super_admin';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION tenants_revoke_sessions_on_suspend() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_tenants_revoke_sessions_on_suspend ON public.tenants;
CREATE TRIGGER trg_tenants_revoke_sessions_on_suspend
  AFTER UPDATE OF status ON public.tenants
  FOR EACH ROW
  EXECUTE FUNCTION tenants_revoke_sessions_on_suspend();

-- ─── Deleted users: the row is gone, so its revocation is kept here ──────────
CREATE TABLE IF NOT EXISTS public.user_session_revocations (
  tenant_id UUID NOT NULL,
  user_id TEXT NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, user_id)
);

ALTER TABLE public.user_session_revocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_session_revocations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_user_session_revocations ON public.user_session_revocations;
CREATE POLICY tenant_isolation_user_session_revocations ON public.user_session_revocations
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

CREATE OR REPLACE FUNCTION users_revoke_sessions_on_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.tenant_id IS NOT NULL THEN
    INSERT INTO public.user_session_revocations (tenant_id, user_id, revoked_at)
    VALUES (OLD.tenant_id, OLD.id, NOW())
    ON CONFLICT (tenant_id, user_id) DO UPDATE SET revoked_at = EXCLUDED.revoked_at;
    DELETE FROM public.user_session_revocations WHERE revoked_at < NOW() - INTERVAL '1 day';
  END IF;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION users_revoke_sessions_on_delete() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_users_revoke_sessions_on_delete ON public.users;
CREATE TRIGGER trg_users_revoke_sessions_on_delete
  AFTER DELETE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION users_revoke_sessions_on_delete();

CREATE OR REPLACE FUNCTION auth_recent_session_revocations()
RETURNS TABLE (tenant_id UUID, user_id TEXT, revoked_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.tenant_id, u.id, u.sessions_revoked_at
  FROM public.users u
  WHERE u.sessions_revoked_at IS NOT NULL
    AND u.sessions_revoked_at > NOW() - INTERVAL '9 hours'
  UNION ALL
  SELECT r.tenant_id, r.user_id, r.revoked_at
  FROM public.user_session_revocations r
  WHERE r.revoked_at > NOW() - INTERVAL '9 hours'
    AND NOT EXISTS (SELECT 1 FROM public.users u WHERE u.tenant_id = r.tenant_id AND u.id = r.user_id);
$$;

REVOKE ALL ON FUNCTION auth_recent_session_revocations() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_recent_session_revocations() TO shams_app;
