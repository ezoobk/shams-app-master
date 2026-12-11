-- Password recovery for company admins. The platform has no email/SMS channel of its own, so recovery is
-- operator-assisted: the admin files a request from the login screen, a super admin verifies their identity
-- and issues a single-use link. Only the SHA-256 of the link token is stored.
CREATE TABLE IF NOT EXISTS public.password_reset_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_uid UUID NOT NULL REFERENCES public.users(uid) ON DELETE CASCADE,
  contact TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'issued', 'completed', 'dismissed')),
  token_hash TEXT UNIQUE,
  token_expires_at TIMESTAMPTZ,
  handled_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT password_reset_issued_has_token CHECK (
    status <> 'issued' OR (token_hash IS NOT NULL AND token_expires_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_password_reset_requests_status
  ON public.password_reset_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_password_reset_requests_user
  ON public.password_reset_requests (user_uid, created_at DESC);

REVOKE ALL ON TABLE public.password_reset_requests FROM PUBLIC, shams_app;
GRANT SELECT, UPDATE ON TABLE public.password_reset_requests TO shams_app;

ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_requests FORCE ROW LEVEL SECURITY;

-- Tenants never see this table: requests are filed and completed through the functions below.
DROP POLICY IF EXISTS password_reset_requests_super_admin ON public.password_reset_requests;
CREATE POLICY password_reset_requests_super_admin
  ON public.password_reset_requests
  USING (current_setting('app.is_super_admin', true) = 'true')
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true');

-- Files a request for an active company admin. Returns nothing either way, so callers cannot tell
-- whether the username exists. At most 10 open requests per account per day.
CREATE OR REPLACE FUNCTION public.public_request_password_reset(p_username TEXT, p_contact TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID;
  v_tenant UUID;
  v_contact TEXT := left(btrim(COALESCE(p_contact, '')), 120);
BEGIN
  IF v_contact = '' THEN
    RAISE EXCEPTION 'INVALID_RESET_CONTACT' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.is_super_admin', 'true', true);

  SELECT u.uid, u.tenant_id INTO v_uid, v_tenant
  FROM public.users u
  WHERE lower(btrim(u.username)) = lower(btrim(COALESCE(p_username, '')))
    AND u.is_active = TRUE AND u.role = 'admin' AND u.tenant_id IS NOT NULL
  LIMIT 1;

  IF v_uid IS NOT NULL AND (
    SELECT COUNT(*) FROM public.password_reset_requests r
    WHERE r.user_uid = v_uid AND r.status = 'pending' AND r.created_at > NOW() - INTERVAL '1 day'
  ) < 10 THEN
    INSERT INTO public.password_reset_requests (tenant_id, user_uid, contact)
    VALUES (v_tenant, v_uid, v_contact);
  END IF;

  PERFORM set_config('app.is_super_admin', '', true);
END;
$$;

-- Consumes a link token and stores the new bcrypt hash. Returns the username, or NULL when the token is
-- unknown, expired or already used. The row lock makes the token single-use under concurrency.
CREATE OR REPLACE FUNCTION public.public_complete_password_reset(p_token_hash TEXT, p_password_hash TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_request public.password_reset_requests%ROWTYPE;
  v_username TEXT;
BEGIN
  IF COALESCE(p_password_hash, '') !~ '^\$2[aby]?\$\d{2}\$[./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'INVALID_PASSWORD_HASH' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.is_super_admin', 'true', true);

  SELECT * INTO v_request
  FROM public.password_reset_requests r
  WHERE r.token_hash = p_token_hash AND r.status = 'issued' AND r.token_expires_at > NOW()
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.users u
    SET password_hash = p_password_hash, updated_at = NOW()
    WHERE u.uid = v_request.user_uid AND u.is_active = TRUE AND u.role = 'admin'
    RETURNING u.username INTO v_username;

    IF v_username IS NOT NULL THEN
      UPDATE public.password_reset_requests
      SET status = 'completed', token_hash = NULL, updated_at = NOW()
      WHERE id = v_request.id;
      -- Any other open request or link for the same account is now moot.
      UPDATE public.password_reset_requests
      SET status = 'dismissed', token_hash = NULL, token_expires_at = NULL, updated_at = NOW()
      WHERE user_uid = v_request.user_uid AND status IN ('pending', 'issued');
    END IF;
  END IF;

  PERFORM set_config('app.is_super_admin', '', true);
  RETURN v_username;
END;
$$;

REVOKE ALL ON FUNCTION public.public_request_password_reset(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.public_complete_password_reset(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_request_password_reset(TEXT, TEXT) TO shams_app;
GRANT EXECUTE ON FUNCTION public.public_complete_password_reset(TEXT, TEXT) TO shams_app;
