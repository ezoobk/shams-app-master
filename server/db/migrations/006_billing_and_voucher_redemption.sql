-- ============================================================================
-- Shams SaaS - Migration 006: Billing, Bank Receipts & Voucher Redemption (T2B.3)
-- - Aligns payment_receipts.bank_reference and enforces partial unique index.
-- - Adds hardened SECURITY DEFINER `redeem_subscription_voucher` strictly bound to
--   session tenant GUC (`app.current_tenant_id` / `app.current_tenant`), FOR UPDATE
--   locking, active-seat quota check (409 conflict), and cumulative period extension.
-- - Adds `super_admin`-gated SECURITY DEFINER helpers for voucher generation/listing
--   while preserving total table-level REVOKE ALL on `public.vouchers` from `shams_app`.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_receipts' AND column_name = 'reference_number'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'payment_receipts' AND column_name = 'bank_reference'
  ) THEN
    ALTER TABLE public.payment_receipts RENAME COLUMN reference_number TO bank_reference;
  END IF;
END $$;

ALTER TABLE public.payment_receipts
  ADD COLUMN IF NOT EXISTS period_days INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS voucher_id UUID REFERENCES public.vouchers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS notes TEXT;

DROP INDEX IF EXISTS uq_payment_receipts_tenant_bank_ref;
CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_receipts_tenant_bank_ref
  ON public.payment_receipts (tenant_id, LOWER(BTRIM(bank_reference)))
  WHERE status IN ('pending_review', 'approved')
    AND bank_reference IS NOT NULL
    AND BTRIM(bank_reference) <> '';

CREATE INDEX IF NOT EXISTS idx_payment_receipts_tenant_created
  ON public.payment_receipts (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_receipts_status_created
  ON public.payment_receipts (status, created_at DESC);

-- Ensure `public.vouchers` stays strictly inaccessible to `shams_app` directly
REVOKE ALL ON TABLE public.vouchers FROM PUBLIC, shams_app;

-- ─── 1. Atomically Redeem Subscription Voucher (Tenant-GUC Bound) ────────────
CREATE OR REPLACE FUNCTION public.redeem_subscription_voucher(
  p_user_id TEXT,
  p_code_hash TEXT
)
RETURNS TABLE (
  receipt_id UUID,
  plan_code TEXT,
  billing_cycle TEXT,
  status TEXT,
  period_days INTEGER,
  current_period_end TIMESTAMPTZ,
  max_users INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_tenant_raw TEXT;
  v_tenant_id UUID;
  v_clean_hash TEXT := lower(btrim(COALESCE(p_code_hash, '')));
  v_voucher public.vouchers%ROWTYPE;
  v_plan public.plans%ROWTYPE;
  v_sub public.subscriptions%ROWTYPE;
  v_active_users INTEGER := 0;
  v_days INTEGER := 30;
  v_base_end TIMESTAMPTZ;
  v_new_period_end TIMESTAMPTZ;
  v_effective_price NUMERIC(14,3) := 0;
  v_receipt_id UUID;
BEGIN
  v_tenant_raw := COALESCE(
    NULLIF(btrim(COALESCE(current_setting('app.current_tenant_id', true), '')), ''),
    NULLIF(btrim(COALESCE(current_setting('app.current_tenant', true), '')), '')
  );
  IF v_tenant_raw IS NULL THEN
    RAISE EXCEPTION 'TENANT_CONTEXT_REQUIRED: سياق المستأجر غير متوفر لتفعيل القسيمة.'
      USING ERRCODE = '42501';
  END IF;

  v_tenant_id := v_tenant_raw::uuid;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'VOUCHER_INVALID: صيغة كود القسيمة غير صالحة.'
      USING ERRCODE = 'P0001';
  END IF;

  PERFORM 1 FROM public.tenants t WHERE t.id = v_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TENANT_NOT_FOUND: لم يتم العثور على سجل الشركة.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT *
  INTO v_voucher
  FROM public.vouchers v
  WHERE v.code_hash = v_clean_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'VOUCHER_INVALID: كود القسيمة غير صحيح أو غير موجود.'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_voucher.is_redeemed = TRUE THEN
    RAISE EXCEPTION 'VOUCHER_ALREADY_REDEEMED: تم استخدام كود القسيمة مسبقاً ولا يمكن إعادة تفعيله.'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_voucher.expires_at IS NOT NULL AND v_voucher.expires_at <= NOW() THEN
    RAISE EXCEPTION 'VOUCHER_EXPIRED: انتهت صلاحية كود القسيمة.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT *
  INTO v_plan
  FROM public.plans p
  WHERE p.code = v_voucher.plan_code AND p.is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PLAN_NOT_FOUND: الباقة المرتبطة بهذه القسيمة غير متوفرة حالياً.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT COUNT(*)::int
  INTO v_active_users
  FROM public.users u
  WHERE u.tenant_id = v_tenant_id AND u.is_active = TRUE;

  IF v_plan.max_users IS NOT NULL AND v_active_users > v_plan.max_users THEN
    RAISE EXCEPTION 'PLAN_USER_SEAT_CONFLICT: عدد المستخدمين النشطين الحاليين (%) يتجاوز الحد الأقصى للباقة المستهدفة (%).',
      v_active_users, v_plan.max_users
      USING ERRCODE = 'P0001';
  END IF;

  SELECT *
  INTO v_sub
  FROM public.subscriptions s
  WHERE s.tenant_id = v_tenant_id
  FOR UPDATE;

  v_days := GREATEST(1, COALESCE(v_voucher.duration_days, 30));
  v_base_end := GREATEST(COALESCE(v_sub.current_period_end, NOW()), NOW());
  v_new_period_end := v_base_end + make_interval(days => v_days);

  v_effective_price := CASE v_voucher.billing_cycle
    WHEN 'yearly' THEN v_plan.price_yearly
    WHEN 'quarterly' THEN v_plan.price_quarterly
    ELSE v_plan.price_monthly
  END;

  UPDATE public.vouchers
  SET is_redeemed = TRUE,
      redeemed_by_tenant_id = v_tenant_id,
      redeemed_by_user_id = NULLIF(btrim(COALESCE(p_user_id, '')), ''),
      redeemed_at = NOW()
  WHERE id = v_voucher.id;

  INSERT INTO public.subscriptions (
    tenant_id, plan_code, status, billing_cycle, trial_ends_at,
    current_period_start, current_period_end, auto_renew, updated_at
  )
  VALUES (
    v_tenant_id, v_plan.code, 'active', v_voucher.billing_cycle, v_sub.trial_ends_at,
    NOW(), v_new_period_end, FALSE, NOW()
  )
  ON CONFLICT (tenant_id) DO UPDATE SET
    plan_code = EXCLUDED.plan_code,
    status = 'active',
    billing_cycle = EXCLUDED.billing_cycle,
    current_period_start = CASE
      WHEN public.subscriptions.status = 'active' AND public.subscriptions.current_period_end > NOW()
        THEN public.subscriptions.current_period_start
      ELSE NOW()
    END,
    current_period_end = EXCLUDED.current_period_end,
    updated_at = NOW();

  UPDATE public.tenants
  SET plan = v_plan.code,
      status = 'active',
      max_users = COALESCE(v_plan.max_users, 1000),
      updated_at = NOW()
  WHERE id = v_tenant_id;

  INSERT INTO public.payment_receipts (
    tenant_id, plan_code, billing_cycle, payment_method, bank_name,
    bank_reference, amount, currency, status, reviewed_by, reviewed_at,
    period_days, voucher_id, notes
  )
  VALUES (
    v_tenant_id, v_plan.code, v_voucher.billing_cycle, 'voucher', 'قسيمة تفعيل فورية',
    NULL, v_effective_price, v_plan.currency, 'approved',
    COALESCE(NULLIF(btrim(COALESCE(p_user_id, '')), ''), 'voucher_system'),
    NOW(), v_days, v_voucher.id,
    'تفعيل عبر قسيمة رقم ' || v_voucher.code_prefix
  )
  RETURNING id INTO v_receipt_id;

  RETURN QUERY
  SELECT v_receipt_id, v_plan.code, v_voucher.billing_cycle, 'active'::TEXT,
         v_days, v_new_period_end, v_plan.max_users;
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_subscription_voucher(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_subscription_voucher(TEXT, TEXT) TO shams_app;

-- ─── 2. Super-Admin Only Voucher Issuance & Listing (SECURITY DEFINER) ──────
CREATE OR REPLACE FUNCTION public.admin_create_voucher(
  p_code_hash TEXT,
  p_code_prefix TEXT,
  p_plan_code TEXT,
  p_billing_cycle TEXT DEFAULT 'monthly',
  p_duration_days INTEGER DEFAULT 30,
  p_expires_at TIMESTAMPTZ DEFAULT NULL,
  p_created_by TEXT DEFAULT 'super_admin'
)
RETURNS TABLE (
  id UUID,
  code_prefix TEXT,
  plan_code TEXT,
  billing_cycle TEXT,
  duration_days INTEGER,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean_hash TEXT := lower(btrim(COALESCE(p_code_hash, '')));
  v_clean_prefix TEXT := upper(btrim(COALESCE(p_code_prefix, '')));
  v_days INTEGER := GREATEST(1, LEAST(COALESCE(p_duration_days, 30), 3650));
  v_cycle TEXT := COALESCE(NULLIF(btrim(p_billing_cycle), ''), 'monthly');
BEGIN
  IF current_setting('app.is_super_admin', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'SUPER_ADMIN_REQUIRED: هذه العملية مخصصة لمدير المنصة فقط.'
      USING ERRCODE = '42501';
  END IF;

  IF v_clean_hash !~ '^[0-9a-f]{64}$' OR v_clean_prefix = '' THEN
    RAISE EXCEPTION 'INVALID_VOUCHER_INPUT: بيانات القسيمة غير مكتملة أو غير صالحة.'
      USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.plans p WHERE p.code = p_plan_code AND p.is_active = TRUE) THEN
    RAISE EXCEPTION 'PLAN_NOT_FOUND: الباقة المطلوبة غير موجودة.'
      USING ERRCODE = '22023';
  END IF;

  IF v_cycle NOT IN ('monthly', 'quarterly', 'yearly') THEN
    RAISE EXCEPTION 'INVALID_BILLING_CYCLE: دورة الفوترة غير صالحة.'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  INSERT INTO public.vouchers (
    code_hash, code_prefix, plan_code, billing_cycle, duration_days, expires_at, created_by
  )
  VALUES (
    v_clean_hash, v_clean_prefix, p_plan_code, v_cycle, v_days, p_expires_at,
    COALESCE(NULLIF(btrim(COALESCE(p_created_by, '')), ''), 'super_admin')
  )
  RETURNING public.vouchers.id, public.vouchers.code_prefix, public.vouchers.plan_code,
            public.vouchers.billing_cycle, public.vouchers.duration_days,
            public.vouchers.expires_at, public.vouchers.created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_voucher(TEXT, TEXT, TEXT, TEXT, INTEGER, TIMESTAMPTZ, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_create_voucher(TEXT, TEXT, TEXT, TEXT, INTEGER, TIMESTAMPTZ, TEXT) TO shams_app;

CREATE OR REPLACE FUNCTION public.admin_list_vouchers(
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
  id UUID,
  code_prefix TEXT,
  plan_code TEXT,
  billing_cycle TEXT,
  duration_days INTEGER,
  is_redeemed BOOLEAN,
  redeemed_by_tenant_id UUID,
  redeemed_tenant_slug TEXT,
  redeemed_tenant_name TEXT,
  redeemed_by_user_id TEXT,
  redeemed_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
BEGIN
  IF current_setting('app.is_super_admin', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'SUPER_ADMIN_REQUIRED: هذه العملية مخصصة لمدير المنصة فقط.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT v.id, v.code_prefix, v.plan_code, v.billing_cycle, v.duration_days,
         v.is_redeemed, v.redeemed_by_tenant_id, t.slug, t.name,
         v.redeemed_by_user_id, v.redeemed_at, v.expires_at, v.created_by, v.created_at
  FROM public.vouchers v
  LEFT JOIN public.tenants t ON t.id = v.redeemed_by_tenant_id
  ORDER BY v.created_at DESC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_vouchers(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_vouchers(INTEGER) TO shams_app;
