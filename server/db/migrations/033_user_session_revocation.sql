-- ============================================================================
-- Duha - Migration 033: Platform owner can suspend a company user at once
-- - users.sessions_revoked_at: sign-in tokens issued at or before it stop working.
-- - auth_recent_session_revocations(): lets the API (shams_app, under forced RLS)
--   read only the recent revocations, across companies, to check tokens. A token
--   lives 8 hours, so older revocations are not needed.
-- ============================================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS sessions_revoked_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_users_sessions_revoked_at
  ON public.users (sessions_revoked_at)
  WHERE sessions_revoked_at IS NOT NULL;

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
    AND u.sessions_revoked_at > NOW() - INTERVAL '9 hours';
$$;

REVOKE ALL ON FUNCTION auth_recent_session_revocations() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_recent_session_revocations() TO shams_app;
