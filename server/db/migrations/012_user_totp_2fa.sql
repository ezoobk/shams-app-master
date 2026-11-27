-- ============================================================================
-- Shams SaaS - Migration 012: Tenant-Scoped User TOTP 2FA (T4.4)
-- - Creates `user_totp_factors` strictly keyed by `(tenant_id, user_id)` with
--   ON DELETE CASCADE FK to `public.users(tenant_id, id)` (`uq_users_tenant_id`).
-- - Enforces ENABLE & FORCE ROW LEVEL SECURITY (`tenant_isolation_user_totp_factors`).
-- - Tracks `last_used_step` to block TOTP replay attacks atomically and stores
--   single-use backup codes as HMAC-SHA256 digests in `backup_codes_hashes`.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_totp_factors (
  tenant_id UUID NOT NULL,
  user_id TEXT NOT NULL,
  encrypted_totp_secret TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  last_used_step BIGINT,
  backup_codes_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, user_id),
  CONSTRAINT fk_user_totp_factors_user
    FOREIGN KEY (tenant_id, user_id)
    REFERENCES public.users (tenant_id, id)
    ON DELETE CASCADE
);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_totp_factors TO shams_app;

ALTER TABLE public.user_totp_factors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_totp_factors FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_user_totp_factors ON public.user_totp_factors;
CREATE POLICY tenant_isolation_user_totp_factors
  ON public.user_totp_factors
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );
