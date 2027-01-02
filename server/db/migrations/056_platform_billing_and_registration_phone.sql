-- ============================================================================
-- Duha - Migration 056: How companies pay the platform, and how to reach them
-- - platform_billing_settings: one row the platform owner fills in from the admin
--   panel: the bank accounts subscribers transfer to and the WhatsApp number for
--   manual payment. Every company reads it; only a super admin transaction writes.
--   It starts empty: no account or number ships with the program.
-- - public_register_tenant_with_phone: registers the company exactly as
--   public_register_tenant does, then keeps the phone the owner typed, in the same
--   transaction: tenants.settings.contactPhone (seen by the platform) and the
--   company's own phones setting (printed on its documents).
-- (052-055 are used by another branch.)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.platform_billing_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  bank_accounts JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(bank_accounts) = 'array'),
  whatsapp TEXT NOT NULL DEFAULT '' CHECK (whatsapp ~ '^[0-9]{0,15}$'),
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO public.platform_billing_settings (id) VALUES (TRUE) ON CONFLICT (id) DO NOTHING;

REVOKE ALL ON TABLE public.platform_billing_settings FROM PUBLIC;
GRANT SELECT, UPDATE ON TABLE public.platform_billing_settings TO shams_app;
ALTER TABLE public.platform_billing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_billing_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS platform_billing_settings_read ON public.platform_billing_settings;
CREATE POLICY platform_billing_settings_read ON public.platform_billing_settings FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS platform_billing_settings_write ON public.platform_billing_settings;
CREATE POLICY platform_billing_settings_write ON public.platform_billing_settings FOR UPDATE
  USING (current_setting('app.is_super_admin', true) = 'true')
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true');

CREATE OR REPLACE FUNCTION public.public_register_tenant_with_phone(
  p_company_name TEXT, p_company_name_en TEXT, p_slug TEXT, p_admin_username TEXT, p_admin_display_name TEXT,
  p_admin_job_title TEXT, p_password_hash TEXT, p_invoice_prefix TEXT, p_currency TEXT, p_industry TEXT, p_phone TEXT
)
RETURNS TABLE(tenant_id UUID, tenant_name TEXT, tenant_slug TEXT, plan TEXT, status TEXT, trial_ends_at TIMESTAMPTZ,
  max_users INTEGER, onboarding_completed BOOLEAN, user_uid UUID, user_id TEXT, username TEXT, display_name TEXT, permissions JSONB)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_phone TEXT := btrim(COALESCE(p_phone, ''));
  v_row RECORD;
BEGIN
  IF v_phone !~ '^09[0-9]{8}$' THEN
    RAISE EXCEPTION 'INVALID_PHONE' USING ERRCODE = '22023';
  END IF;

  -- NULL days: the inner function sets the length of the free trial.
  SELECT * INTO STRICT v_row FROM public.public_register_tenant(
    p_company_name, p_company_name_en, p_slug, p_admin_username, p_admin_display_name,
    p_admin_job_title, p_password_hash, p_invoice_prefix, p_currency, NULL, p_industry
  );

  PERFORM set_config('app.current_tenant', v_row.tenant_id::text, true);
  PERFORM set_config('app.is_super_admin', 'true', true);
  UPDATE public.tenants t
  SET settings = COALESCE(t.settings, '{}'::jsonb) || jsonb_build_object('contactPhone', v_phone)
  WHERE t.id = v_row.tenant_id;
  UPDATE public.store s
  SET value = s.value || jsonb_build_object('phones', v_phone)
  WHERE s.tenant_id = v_row.tenant_id AND s.key = 'shams_appSettings';
  PERFORM set_config('app.current_tenant', '', true);
  PERFORM set_config('app.is_super_admin', '', true);

  RETURN QUERY SELECT v_row.tenant_id, v_row.tenant_name, v_row.tenant_slug, v_row.plan, v_row.status, v_row.trial_ends_at,
    v_row.max_users, v_row.onboarding_completed, v_row.user_uid, v_row.user_id, v_row.username, v_row.display_name, v_row.permissions;
END;
$$;

REVOKE ALL ON FUNCTION public.public_register_tenant_with_phone(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_register_tenant_with_phone(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO shams_app;
