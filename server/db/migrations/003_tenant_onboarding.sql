-- ============================================================================
-- Shams SaaS - Migration 003: Tenant Self-Registration & Onboarding (T2B.1)
-- - Safely adds onboarding tracking columns to `tenants` (100% idempotent).
-- - Exposes hardened SECURITY DEFINER functions for public slug checks and
--   atomic tenant + first-admin registration with strict bcrypt hash checks.
-- ============================================================================

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS max_users INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;

UPDATE public.tenants
SET onboarding_completed = TRUE,
    onboarding_completed_at = COALESCE(onboarding_completed_at, created_at)
WHERE slug = 'shams'
  AND status = 'active'
  AND onboarding_completed = FALSE;

CREATE OR REPLACE FUNCTION public_check_tenant_slug(
  p_slug TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tenants t
    WHERE t.slug = lower(btrim(COALESCE(p_slug, '')))
  );
$$;

REVOKE ALL ON FUNCTION public_check_tenant_slug(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_check_tenant_slug(TEXT) TO shams_app;

CREATE OR REPLACE FUNCTION public_register_tenant(
  p_company_name TEXT,
  p_company_name_en TEXT,
  p_slug TEXT,
  p_admin_username TEXT,
  p_admin_display_name TEXT,
  p_admin_job_title TEXT,
  p_password_hash TEXT,
  p_invoice_prefix TEXT DEFAULT 'Ref',
  p_currency TEXT DEFAULT 'د.ل',
  p_trial_days INTEGER DEFAULT 14
)
RETURNS TABLE (
  tenant_id UUID,
  tenant_name TEXT,
  tenant_slug TEXT,
  plan TEXT,
  status TEXT,
  trial_ends_at TIMESTAMPTZ,
  max_users INTEGER,
  onboarding_completed BOOLEAN,
  user_uid UUID,
  user_id TEXT,
  username TEXT,
  display_name TEXT,
  permissions JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_slug TEXT := lower(btrim(COALESCE(p_slug, '')));
  v_company TEXT := btrim(COALESCE(p_company_name, ''));
  v_company_en TEXT := COALESCE(NULLIF(btrim(COALESCE(p_company_name_en, '')), ''), v_company);
  v_username TEXT := btrim(COALESCE(p_admin_username, ''));
  v_display_name TEXT := COALESCE(NULLIF(btrim(COALESCE(p_admin_display_name, '')), ''), v_username);
  v_job_title TEXT := COALESCE(NULLIF(btrim(COALESCE(p_admin_job_title, '')), ''), 'المدير العام');
  v_prefix TEXT := COALESCE(NULLIF(btrim(COALESCE(p_invoice_prefix, '')), ''), 'Ref');
  v_currency TEXT := COALESCE(NULLIF(btrim(COALESCE(p_currency, '')), ''), 'د.ل');
  v_trial_days INTEGER := GREATEST(1, LEAST(COALESCE(p_trial_days, 14), 60));
  v_tenant_id UUID;
  v_trial_ends_at TIMESTAMPTZ;
  v_user_uid UUID;
  v_perms JSONB;
  v_settings JSONB;
BEGIN
  IF v_slug !~ '^[a-z0-9][a-z0-9-]{2,31}$' THEN
    RAISE EXCEPTION 'INVALID_TENANT_SLUG' USING ERRCODE = '22023';
  END IF;

  IF v_slug = ANY (ARRAY[
    'admin', 'superadmin', 'api', 'app', 'auth', 'login',
    'register', 'billing', 'storage', 'system', 'public',
    'health', 'support', 'www'
  ]) THEN
    RAISE EXCEPTION 'RESERVED_TENANT_SLUG' USING ERRCODE = '22023';
  END IF;

  IF v_company = '' OR length(v_company) < 2 OR v_username = '' OR length(v_username) < 3 THEN
    RAISE EXCEPTION 'INVALID_ONBOARDING_INPUT' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_password_hash, '') !~ '^\$2[aby]?\$\d{2}\$[./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'INVALID_PASSWORD_HASH' USING ERRCODE = '22023';
  END IF;

  v_perms := jsonb_build_object(
    'dashboard', jsonb_build_array('view', 'view_stats', 'view_invoices_summary', 'view_purchases_summary', 'view_wo_movements', 'view_hr_card', 'view_recent_activity', 'qa_estimates', 'qa_final_invoices', 'qa_work_orders', 'qa_shipping', 'qa_letters', 'view_hr_shortcuts'),
    'estimates', jsonb_build_array('view', 'create', 'edit', 'delete', 'print'),
    'workOrders', jsonb_build_array('view', 'create', 'edit', 'delete', 'print', 'change_status'),
    'invoices', jsonb_build_array('view', 'create', 'edit', 'delete', 'print'),
    'customers', jsonb_build_array('view', 'create', 'edit', 'delete'),
    'suppliers', jsonb_build_array('view', 'create', 'edit', 'delete'),
    'purchases', jsonb_build_array('view', 'create', 'edit', 'delete', 'print'),
    'drivers', jsonb_build_array('view', 'create', 'edit', 'delete'),
    'materials', jsonb_build_array('view', 'create', 'edit', 'delete'),
    'worksOf', jsonb_build_array('view', 'create', 'edit', 'delete'),
    'estimateCategories', jsonb_build_array('view', 'create', 'edit', 'delete'),
    'hr', jsonb_build_array('view', 'create', 'edit', 'delete', 'sync', 'payroll', 'print'),
    'reports', jsonb_build_array('view', 'view_financials', 'export'),
    'settings', jsonb_build_array('view', 'manage'),
    'users', jsonb_build_array('view', 'manage'),
    'auditLog', jsonb_build_array('view', 'manage', 'export')
  );

  v_settings := jsonb_build_object(
    'currency', v_currency,
    'invoicePrefix', v_prefix,
    'companyNameEn', v_company_en,
    'trialDays', v_trial_days
  );

  PERFORM set_config('app.is_super_admin', 'true', true);

  INSERT INTO public.tenants AS t (
    name,
    slug,
    plan,
    status,
    trial_ends_at,
    max_users,
    settings,
    onboarding_completed
  )
  VALUES (
    v_company,
    v_slug,
    'starter',
    'trial',
    NOW() + make_interval(days => v_trial_days),
    3,
    v_settings,
    FALSE
  )
  RETURNING t.id, t.trial_ends_at INTO v_tenant_id, v_trial_ends_at;

  PERFORM set_config('app.current_tenant', v_tenant_id::text, true);
  PERFORM set_config('app.is_super_admin', 'false', true);

  INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value)
  VALUES
    (v_tenant_id, 'ref', 0),
    (v_tenant_id, 'pinv', 0),
    (v_tenant_id, 'wo', 0),
    (v_tenant_id, 'sn', 0),
    (v_tenant_id, 'inv', 0)
  ON CONFLICT (tenant_id, counter_key) DO NOTHING;

  -- First admin role is enforced unconditionally inside SQL (never accepts role parameter)
  INSERT INTO public.users AS u (
    tenant_id,
    id,
    username,
    display_name,
    password_hash,
    role,
    job_title,
    permissions,
    data,
    is_active
  )
  VALUES (
    v_tenant_id,
    'admin-1',
    v_username,
    v_display_name,
    p_password_hash,
    'admin',
    v_job_title,
    v_perms,
    jsonb_build_object(
      'id', 'admin-1',
      'username', v_username,
      'displayName', v_display_name,
      'role', 'admin',
      'jobTitle', v_job_title,
      'permissions', v_perms
    ),
    TRUE
  )
  RETURNING u.uid INTO v_user_uid;

  INSERT INTO public.store (tenant_id, key, value)
  VALUES
    (
      v_tenant_id,
      'shams_appSettings',
      jsonb_build_object(
        'companyNameAr', v_company,
        'companyNameEn', v_company_en,
        'address', '',
        'cr', '',
        'phones', '',
        'email', '',
        'website', '',
        'logoBase64', NULL,
        'outboundLogPath', NULL,
        'printScale', 90,
        'currency', v_currency,
        'invoicePrefix', v_prefix
      )
    ),
    (
      v_tenant_id,
      'shams_idCounters',
      jsonb_build_object('ref', 1, 'wo', 1, 'sn', 1, 'pinv', 1, 'inv', 1)
    )
  ON CONFLICT (tenant_id, key) DO NOTHING;

  PERFORM set_config('app.current_tenant', '', true);
  PERFORM set_config('app.is_super_admin', '', true);

  RETURN QUERY SELECT
    v_tenant_id,
    v_company,
    v_slug,
    'starter'::TEXT,
    'trial'::TEXT,
    v_trial_ends_at,
    3,
    FALSE,
    v_user_uid,
    'admin-1'::TEXT,
    v_username,
    v_display_name,
    v_perms;
END;
$$;

REVOKE ALL ON FUNCTION public_register_tenant(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_register_tenant(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER) TO shams_app;
