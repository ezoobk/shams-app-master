-- ============================================================================
-- Shams SaaS - Migration 004: Global Case-Insensitive Usernames & Auto-Slug (T2B.1B)
-- - Enforces global case-insensitive trimmed uniqueness on `users.username`.
-- - Updates `auth_lookup_user_for_login` to support username+password login
--   without requiring `tenantSlug`, while honoring explicit `p_tenant_slug`.
-- - Updates `public_register_tenant` to make `p_slug` optional and auto-generate
--   readable `{base}-{YYMMDD}-{HHMM}-{seq}` slugs in Africa/Tripoli timezone.
-- ============================================================================

UPDATE public.users
SET username = btrim(username)
WHERE username <> btrim(username);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_username_global_ci
  ON public.users (LOWER(BTRIM(username)));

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
  WHERE LOWER(BTRIM(u.username)) = LOWER(BTRIM(COALESCE(p_username, '')))
    AND u.is_active = TRUE
    AND (
      p_tenant_slug IS NULL
      OR BTRIM(p_tenant_slug) = ''
      OR LOWER(t.slug) = LOWER(BTRIM(p_tenant_slug))
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION auth_lookup_user_for_login(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_lookup_user_for_login(TEXT, TEXT) TO shams_app;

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
  v_reserved CONSTANT TEXT[] := ARRAY[
    'admin', 'superadmin', 'api', 'app', 'auth', 'login',
    'register', 'billing', 'storage', 'system', 'public',
    'health', 'support', 'www'
  ];
  v_raw_slug TEXT := lower(btrim(COALESCE(p_slug, '')));
  v_slug TEXT;
  v_raw_base TEXT;
  v_base TEXT;
  v_stamp TEXT;
  v_prefix_bucket TEXT;
  v_seq INTEGER;
  v_candidate TEXT;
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
  IF v_company = '' OR length(v_company) < 2 OR v_username = '' OR length(v_username) < 3 THEN
    RAISE EXCEPTION 'INVALID_ONBOARDING_INPUT' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_password_hash, '') !~ '^\$2[aby]?\$\d{2}\$[./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'INVALID_PASSWORD_HASH' USING ERRCODE = '22023';
  END IF;

  IF v_raw_slug <> '' THEN
    IF v_raw_slug !~ '^[a-z0-9][a-z0-9-]{2,62}$' THEN
      RAISE EXCEPTION 'INVALID_TENANT_SLUG' USING ERRCODE = '22023';
    END IF;
    IF v_raw_slug = ANY (v_reserved) THEN
      RAISE EXCEPTION 'RESERVED_TENANT_SLUG' USING ERRCODE = '22023';
    END IF;
    v_slug := v_raw_slug;
  ELSE
    v_raw_base := regexp_replace(
      regexp_replace(lower(COALESCE(p_company_name_en, '')), '[^a-z0-9]+', '-', 'g'),
      '(^-+|-+$)',
      '',
      'g'
    );
    v_base := regexp_replace(left(v_raw_base, 24), '-+$', '', 'g');
    IF v_base = '' OR v_base = ANY (v_reserved) THEN
      v_base := 'org';
    END IF;

    v_stamp := to_char(NOW() AT TIME ZONE 'Africa/Tripoli', 'YYMMDD-HH24MI');
    v_prefix_bucket := v_base || '-' || v_stamp;

    PERFORM pg_advisory_xact_lock(hashtext('shams_autoslug:' || v_prefix_bucket));

    SELECT COALESCE(
      MAX((regexp_match(t.slug, '^' || v_prefix_bucket || '-([0-9]+)$'))[1]::integer),
      0
    ) + 1
    INTO v_seq
    FROM public.tenants t
    WHERE t.slug LIKE v_prefix_bucket || '-%';

    LOOP
      v_candidate := v_prefix_bucket || '-' || lpad(v_seq::text, 2, '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.slug = v_candidate);
      v_seq := v_seq + 1;
    END LOOP;
    v_slug := v_candidate;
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
