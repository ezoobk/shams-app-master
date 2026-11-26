-- ============================================================================
-- Shams SaaS - Migration 005: Plans, Subscriptions & Owner User Guard (T2B.2)
-- - Creates plans, subscriptions, subscription_invoices, payment_receipts, vouchers.
-- - Enforces least privilege against ALTER DEFAULT PRIVILEGES (plans read-only,
--   vouchers revoked from shams_app; FORCE RLS across tenant billing tables).
-- - Adds users.is_owner + unique index + BEFORE DELETE/UPDATE protection trigger.
-- - Preserves 004 public_register_tenant auto-slug + creates trial subscription.
-- ============================================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_owner
  ON public.users (tenant_id)
  WHERE is_owner = TRUE;

UPDATE public.users AS u
SET is_owner = TRUE,
    updated_at = NOW()
WHERE u.uid IN (
  SELECT chosen.uid
  FROM (
    SELECT DISTINCT ON (t.id) t.id AS tid, u2.uid
    FROM public.tenants t
    JOIN public.users u2 ON u2.tenant_id = t.id
    WHERE u2.role = 'admin' AND u2.is_active = TRUE
    ORDER BY t.id, (u2.id = 'admin-root') DESC, u2.created_at ASC, u2.id ASC
  ) chosen
  WHERE NOT EXISTS (
    SELECT 1 FROM public.users u3
    WHERE u3.tenant_id = chosen.tid AND u3.is_owner = TRUE
  )
);

CREATE OR REPLACE FUNCTION guard_tenant_owner_and_last_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_other_admins INTEGER;
BEGIN
  IF OLD.tenant_id IS NULL THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP = 'DELETE' THEN
    -- Allow ON DELETE CASCADE when the parent tenant row itself has already been deleted
    IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = OLD.tenant_id) THEN
      RETURN OLD;
    END IF;
    IF OLD.is_owner = TRUE THEN
      RAISE EXCEPTION 'PROTECTED_OWNER_USER: لا يمكن حذف المالك الأساسي للشركة' USING ERRCODE = 'P0001';
    END IF;
    IF OLD.role = 'admin' AND OLD.is_active = TRUE THEN
      SELECT COUNT(*) INTO v_other_admins
      FROM public.users u
      WHERE u.tenant_id = OLD.tenant_id AND u.uid <> OLD.uid AND u.role = 'admin' AND u.is_active = TRUE;
      IF v_other_admins = 0 THEN
        RAISE EXCEPTION 'LAST_ACTIVE_ADMIN: لا يمكن حذف آخر مدير نشط في الشركة' USING ERRCODE = 'P0001';
      END IF;
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.is_owner = TRUE THEN
      IF NEW.is_owner IS DISTINCT FROM TRUE OR NEW.is_active IS DISTINCT FROM TRUE OR NEW.role <> 'admin' THEN
        RAISE EXCEPTION 'PROTECTED_OWNER_USER: لا يمكن تعطيل المالك الأساسي أو تغيير دوره أو إزالة ملكيته' USING ERRCODE = 'P0001';
      END IF;
    END IF;
    IF OLD.role = 'admin' AND OLD.is_active = TRUE AND (NEW.role <> 'admin' OR NEW.is_active IS DISTINCT FROM TRUE) THEN
      SELECT COUNT(*) INTO v_other_admins
      FROM public.users u
      WHERE u.tenant_id = OLD.tenant_id AND u.uid <> OLD.uid AND u.role = 'admin' AND u.is_active = TRUE;
      IF v_other_admins = 0 THEN
        RAISE EXCEPTION 'LAST_ACTIVE_ADMIN: لا يمكن تعطيل أو خفض دور آخر مدير نشط في الشركة' USING ERRCODE = 'P0001';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_users_owner_admin ON public.users;
CREATE TRIGGER trg_guard_users_owner_admin
  BEFORE DELETE OR UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION guard_tenant_owner_and_last_admin();

-- ─── 1. Plans Catalog (Read-only for shams_app) ─────────────────────────────
CREATE TABLE IF NOT EXISTS public.plans (
  code TEXT PRIMARY KEY CHECK (code IN ('starter', 'pro', 'enterprise')),
  name_ar TEXT NOT NULL,
  name_en TEXT NOT NULL,
  price_monthly NUMERIC(14,3) NOT NULL DEFAULT 0,
  price_quarterly NUMERIC(14,3) NOT NULL DEFAULT 0,
  price_yearly NUMERIC(14,3) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'د.ل',
  max_users INTEGER,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

REVOKE ALL ON TABLE public.plans FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.plans FROM shams_app;
GRANT SELECT ON TABLE public.plans TO shams_app;

INSERT INTO public.plans (code, name_ar, name_en, price_monthly, price_quarterly, price_yearly, currency, max_users, features, sort_order, is_active)
VALUES
  ('starter', 'باقة البداية (ورش صغيرة)', 'Starter', 150.000, 420.000, 1500.000, 'د.ل', 3, '["core","estimates","work_orders","invoices","purchases","customers","suppliers","reports"]'::jsonb, 1, TRUE),
  ('pro', 'الباقة الاحترافية (مصانع متوسطة)', 'Pro', 350.000, 990.000, 3500.000, 'د.ل', 10, '["core","estimates","work_orders","invoices","purchases","customers","suppliers","reports","hr","zkteco","shipping"]'::jsonb, 2, TRUE),
  ('enterprise', 'باقة الشركات الكبرى والمؤسسات', 'Enterprise', 750.000, 2100.000, 7500.000, 'د.ل', NULL, '["core","estimates","work_orders","invoices","purchases","customers","suppliers","reports","hr","zkteco","shipping","priority_support","executive_reports"]'::jsonb, 3, TRUE)
ON CONFLICT (code) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  name_en = EXCLUDED.name_en,
  price_monthly = EXCLUDED.price_monthly,
  price_quarterly = EXCLUDED.price_quarterly,
  price_yearly = EXCLUDED.price_yearly,
  currency = EXCLUDED.currency,
  max_users = EXCLUDED.max_users,
  features = EXCLUDED.features,
  sort_order = EXCLUDED.sort_order,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();

-- ─── 2. Subscriptions, Invoices, Payment Receipts, Vouchers ──────────────────
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL REFERENCES public.plans(code),
  status TEXT NOT NULL DEFAULT 'trial' CHECK (status IN ('trial', 'active', 'past_due', 'suspended', 'cancelled')),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'quarterly', 'yearly')),
  trial_ends_at TIMESTAMPTZ,
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ,
  auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.subscription_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  invoice_number TEXT NOT NULL UNIQUE,
  plan_code TEXT NOT NULL REFERENCES public.plans(code),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'quarterly', 'yearly')),
  subtotal NUMERIC(14,3) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14,3) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,3) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'د.ل',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'void', 'failed')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  due_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  subscription_invoice_id UUID REFERENCES public.subscription_invoices(id) ON DELETE SET NULL,
  plan_code TEXT NOT NULL REFERENCES public.plans(code),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'quarterly', 'yearly')),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('bank_transfer', 'sadad', 'tadawul', 'edfa3ly', 'voucher', 'cash')),
  bank_name TEXT,
  reference_number TEXT,
  amount NUMERIC(14,3) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'د.ل',
  receipt_storage_key TEXT,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending_review', 'approved', 'rejected')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.vouchers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash TEXT NOT NULL UNIQUE,
  code_prefix TEXT NOT NULL,
  plan_code TEXT NOT NULL REFERENCES public.plans(code),
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'quarterly', 'yearly')),
  duration_days INTEGER NOT NULL DEFAULT 30,
  is_redeemed BOOLEAN NOT NULL DEFAULT FALSE,
  redeemed_by_tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  redeemed_by_user_id TEXT,
  redeemed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Strict Fail-Closed RLS on billing tables + total revocation of `vouchers` from shams_app
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['subscriptions', 'subscription_invoices', 'payment_receipts'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%I ON public.%I '
      'USING (current_setting(''app.is_super_admin'', true) = ''true'' OR tenant_id = NULLIF(current_setting(''app.current_tenant'', true), '''')::uuid) '
      'WITH CHECK (current_setting(''app.is_super_admin'', true) = ''true'' OR tenant_id = NULLIF(current_setting(''app.current_tenant'', true), '''')::uuid);',
      tbl, tbl
    );
  END LOOP;
END $$;

ALTER TABLE public.vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vouchers FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS vouchers_admin_only ON public.vouchers;
CREATE POLICY vouchers_admin_only ON public.vouchers
  USING (current_setting('app.is_super_admin', true) = 'true')
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true');
REVOKE ALL ON TABLE public.vouchers FROM PUBLIC, shams_app;

-- ─── 3. Idempotent Backfill for Existing Tenants ────────────────────────────
UPDATE public.tenants
SET plan = CASE WHEN slug = 'shams' THEN 'enterprise' ELSE COALESCE(plan, 'starter') END,
    status = CASE WHEN slug = 'shams' THEN 'active' ELSE COALESCE(status, 'trial') END,
    max_users = CASE WHEN slug = 'shams' THEN 1000 ELSE COALESCE(max_users, 3) END,
    trial_ends_at = CASE WHEN status = 'trial' AND trial_ends_at IS NULL THEN NOW() + INTERVAL '14 days' ELSE trial_ends_at END,
    updated_at = NOW();

INSERT INTO public.subscriptions (tenant_id, plan_code, status, billing_cycle, trial_ends_at, current_period_start, current_period_end)
SELECT t.id,
       CASE WHEN t.slug = 'shams' THEN 'enterprise' ELSE t.plan END,
       CASE WHEN t.slug = 'shams' THEN 'active' ELSE t.status END,
       'monthly',
       t.trial_ends_at,
       t.created_at,
       CASE WHEN t.status = 'trial' THEN t.trial_ends_at ELSE NOW() + INTERVAL '365 days' END
FROM public.tenants t
ON CONFLICT (tenant_id) DO NOTHING;

-- ─── 4. Update public_register_tenant (preserves 004 + sets is_owner & subscription) ─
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
  tenant_id UUID, tenant_name TEXT, tenant_slug TEXT, plan TEXT, status TEXT,
  trial_ends_at TIMESTAMPTZ, max_users INTEGER, onboarding_completed BOOLEAN,
  user_uid UUID, user_id TEXT, username TEXT, display_name TEXT, permissions JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_reserved CONSTANT TEXT[] := ARRAY['admin','superadmin','api','app','auth','login','register','billing','storage','system','public','health','support','www'];
  v_raw_slug TEXT := lower(btrim(COALESCE(p_slug, '')));
  v_slug TEXT; v_raw_base TEXT; v_base TEXT; v_stamp TEXT; v_prefix_bucket TEXT; v_seq INTEGER; v_candidate TEXT;
  v_company TEXT := btrim(COALESCE(p_company_name, ''));
  v_company_en TEXT := COALESCE(NULLIF(btrim(COALESCE(p_company_name_en, '')), ''), v_company);
  v_username TEXT := btrim(COALESCE(p_admin_username, ''));
  v_display_name TEXT := COALESCE(NULLIF(btrim(COALESCE(p_admin_display_name, '')), ''), v_username);
  v_job_title TEXT := COALESCE(NULLIF(btrim(COALESCE(p_admin_job_title, '')), ''), 'المدير العام');
  v_prefix TEXT := COALESCE(NULLIF(btrim(COALESCE(p_invoice_prefix, '')), ''), 'Ref');
  v_currency TEXT := COALESCE(NULLIF(btrim(COALESCE(p_currency, '')), ''), 'د.ل');
  v_trial_days INTEGER := GREATEST(1, LEAST(COALESCE(p_trial_days, 14), 60));
  v_tenant_id UUID; v_trial_ends_at TIMESTAMPTZ; v_user_uid UUID; v_perms JSONB; v_settings JSONB;
BEGIN
  IF v_company = '' OR length(v_company) < 2 OR v_username = '' OR length(v_username) < 3 THEN
    RAISE EXCEPTION 'INVALID_ONBOARDING_INPUT' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(p_password_hash, '') !~ '^\$2[aby]?\$\d{2}\$[./A-Za-z0-9]{53}$' THEN
    RAISE EXCEPTION 'INVALID_PASSWORD_HASH' USING ERRCODE = '22023';
  END IF;

  IF v_raw_slug <> '' THEN
    IF v_raw_slug !~ '^[a-z0-9][a-z0-9-]{2,62}$' THEN RAISE EXCEPTION 'INVALID_TENANT_SLUG' USING ERRCODE = '22023'; END IF;
    IF v_raw_slug = ANY (v_reserved) THEN RAISE EXCEPTION 'RESERVED_TENANT_SLUG' USING ERRCODE = '22023'; END IF;
    v_slug := v_raw_slug;
  ELSE
    v_raw_base := regexp_replace(regexp_replace(lower(COALESCE(p_company_name_en, '')), '[^a-z0-9]+', '-', 'g'), '(^-+|-+$)', '', 'g');
    v_base := regexp_replace(left(v_raw_base, 24), '-+$', '', 'g');
    IF v_base = '' OR v_base = ANY (v_reserved) THEN v_base := 'org'; END IF;
    v_stamp := to_char(NOW() AT TIME ZONE 'Africa/Tripoli', 'YYMMDD-HH24MI');
    v_prefix_bucket := v_base || '-' || v_stamp;
    PERFORM pg_advisory_xact_lock(hashtext('shams_autoslug:' || v_prefix_bucket));
    SELECT COALESCE(MAX((regexp_match(t.slug, '^' || v_prefix_bucket || '-([0-9]+)$'))[1]::integer), 0) + 1
      INTO v_seq FROM public.tenants t WHERE t.slug LIKE v_prefix_bucket || '-%';
    LOOP
      v_candidate := v_prefix_bucket || '-' || lpad(v_seq::text, 2, '0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.slug = v_candidate);
      v_seq := v_seq + 1;
    END LOOP;
    v_slug := v_candidate;
  END IF;

  v_perms := jsonb_build_object(
    'dashboard', jsonb_build_array('view','view_stats','view_invoices_summary','view_purchases_summary','view_wo_movements','view_hr_card','view_recent_activity','qa_estimates','qa_final_invoices','qa_work_orders','qa_shipping','qa_letters','view_hr_shortcuts'),
    'estimates', jsonb_build_array('view','create','edit','delete','print'),
    'workOrders', jsonb_build_array('view','create','edit','delete','print','change_status'),
    'invoices', jsonb_build_array('view','create','edit','delete','print'),
    'customers', jsonb_build_array('view','create','edit','delete'),
    'suppliers', jsonb_build_array('view','create','edit','delete'),
    'purchases', jsonb_build_array('view','create','edit','delete','print'),
    'drivers', jsonb_build_array('view','create','edit','delete'),
    'materials', jsonb_build_array('view','create','edit','delete'),
    'worksOf', jsonb_build_array('view','create','edit','delete'),
    'estimateCategories', jsonb_build_array('view','create','edit','delete'),
    'hr', jsonb_build_array('view','create','edit','delete','sync','payroll','print'),
    'reports', jsonb_build_array('view','view_financials','export'),
    'settings', jsonb_build_array('view','manage'),
    'users', jsonb_build_array('view','manage'),
    'auditLog', jsonb_build_array('view','manage','export')
  );
  v_settings := jsonb_build_object('currency', v_currency, 'invoicePrefix', v_prefix, 'companyNameEn', v_company_en, 'trialDays', v_trial_days);

  PERFORM set_config('app.is_super_admin', 'true', true);
  INSERT INTO public.tenants AS t (name, slug, plan, status, trial_ends_at, max_users, settings, onboarding_completed)
  VALUES (v_company, v_slug, 'starter', 'trial', NOW() + make_interval(days => v_trial_days), 3, v_settings, FALSE)
  RETURNING t.id, t.trial_ends_at INTO v_tenant_id, v_trial_ends_at;

  PERFORM set_config('app.current_tenant', v_tenant_id::text, true);
  PERFORM set_config('app.is_super_admin', 'false', true);

  INSERT INTO public.subscriptions (tenant_id, plan_code, status, billing_cycle, trial_ends_at, current_period_start, current_period_end)
  VALUES (v_tenant_id, 'starter', 'trial', 'monthly', v_trial_ends_at, NOW(), v_trial_ends_at)
  ON CONFLICT (tenant_id) DO NOTHING;

  INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value)
  VALUES (v_tenant_id,'ref',0),(v_tenant_id,'pinv',0),(v_tenant_id,'wo',0),(v_tenant_id,'sn',0),(v_tenant_id,'inv',0)
  ON CONFLICT (tenant_id, counter_key) DO NOTHING;

  INSERT INTO public.users AS u (tenant_id, id, username, display_name, password_hash, role, job_title, permissions, data, is_active, is_owner)
  VALUES (
    v_tenant_id, 'admin-1', v_username, v_display_name, p_password_hash, 'admin', v_job_title, v_perms,
    jsonb_build_object('id','admin-1','username',v_username,'displayName',v_display_name,'role','admin','jobTitle',v_job_title,'isOwner',true,'permissions',v_perms),
    TRUE, TRUE
  )
  RETURNING u.uid INTO v_user_uid;

  INSERT INTO public.store (tenant_id, key, value)
  VALUES
    (v_tenant_id, 'shams_appSettings', jsonb_build_object('companyNameAr',v_company,'companyNameEn',v_company_en,'address','','cr','','phones','','email','','website','','logoBase64',NULL,'outboundLogPath',NULL,'printScale',90,'currency',v_currency,'invoicePrefix',v_prefix)),
    (v_tenant_id, 'shams_idCounters', jsonb_build_object('ref',1,'wo',1,'sn',1,'pinv',1,'inv',1))
  ON CONFLICT (tenant_id, key) DO NOTHING;

  PERFORM set_config('app.current_tenant', '', true);
  PERFORM set_config('app.is_super_admin', '', true);

  RETURN QUERY SELECT v_tenant_id, v_company, v_slug, 'starter'::TEXT, 'trial'::TEXT, v_trial_ends_at, 3, FALSE, v_user_uid, 'admin-1'::TEXT, v_username, v_display_name, v_perms;
END;
$$;

REVOKE ALL ON FUNCTION public_register_tenant(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_register_tenant(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER) TO shams_app;
