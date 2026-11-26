-- ============================================================================
-- Shams SaaS - Migration 007: Official Subscription Invoices & Alerts (T2B.4)
-- - Enforces read-only access for `shams_app` on `subscription_invoices`
--   (SELECT under FORCE RLS; REVOKE INSERT/UPDATE/DELETE).
-- - Creates internal counter `subscription_invoice_counters` revoked from `shams_app`
--   generating atomic sequential numbers `SUB-YYYY-00001` (Africa/Tripoli year).
-- - Adds idempotent historical snapshot columns (`NUMERIC(14,3)` amounts,
--   `TIMESTAMPTZ` period bounds, tenant/plan/payment snapshots without raw vouchers).
-- - Adds `admin_issue_subscription_invoice` and updates `redeem_subscription_voucher`
--   to atomically issue & link `payment_receipts.subscription_invoice_id`.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.subscription_invoice_counters (
  year INT PRIMARY KEY,
  last_seq INT NOT NULL DEFAULT 0
);

REVOKE ALL ON TABLE public.subscription_invoice_counters FROM PUBLIC, shams_app;

ALTER TABLE public.subscription_invoices
  ADD COLUMN IF NOT EXISTS tenant_name_snapshot TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tenant_slug_snapshot TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS plan_name_ar_snapshot TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS plan_name_en_snapshot TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS period_start TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS period_end TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'bank_transfer',
  ADD COLUMN IF NOT EXISTS payment_reference_snapshot TEXT;

CREATE INDEX IF NOT EXISTS idx_subscription_invoices_tenant_issued
  ON public.subscription_invoices (tenant_id, issued_at DESC);

REVOKE ALL ON TABLE public.subscription_invoices FROM PUBLIC, shams_app;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.subscription_invoices FROM shams_app;
GRANT SELECT ON TABLE public.subscription_invoices TO shams_app;

-- Internal atomic invoice issuer (not directly callable by shams_app or PUBLIC)
CREATE OR REPLACE FUNCTION public._issue_paid_invoice_for_receipt(
  p_receipt_id UUID,
  p_payment_ref_override TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID, tenant_id UUID, subscription_id UUID, invoice_number TEXT,
  plan_code TEXT, billing_cycle TEXT, subtotal NUMERIC, discount_amount NUMERIC,
  total_amount NUMERIC, currency TEXT, status TEXT, issued_at TIMESTAMPTZ,
  due_at TIMESTAMPTZ, paid_at TIMESTAMPTZ, tenant_name_snapshot TEXT,
  tenant_slug_snapshot TEXT, plan_name_ar_snapshot TEXT, plan_name_en_snapshot TEXT,
  period_start TIMESTAMPTZ, period_end TIMESTAMPTZ, payment_method TEXT,
  payment_reference_snapshot TEXT, notes TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_receipt public.payment_receipts%ROWTYPE;
  v_tenant public.tenants%ROWTYPE;
  v_plan public.plans%ROWTYPE;
  v_sub public.subscriptions%ROWTYPE;
  v_existing public.subscription_invoices%ROWTYPE;
  v_year INT;
  v_seq INT;
  v_inv_num TEXT;
  v_subtotal NUMERIC(14,3);
  v_total NUMERIC(14,3);
  v_discount NUMERIC(14,3);
  v_pay_ref TEXT;
BEGIN
  SELECT * INTO v_receipt FROM public.payment_receipts pr WHERE pr.id = p_receipt_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'RECEIPT_NOT_FOUND: تعذر العثور على الإيصال لإصدار الفاتورة.' USING ERRCODE = 'P0001';
  END IF;
  IF v_receipt.status <> 'approved' THEN
    RAISE EXCEPTION 'RECEIPT_NOT_APPROVED: لا يمكن إصدار فاتورة لإيصال غير معتمد.' USING ERRCODE = 'P0001';
  END IF;

  IF v_receipt.subscription_invoice_id IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.subscription_invoices si WHERE si.id = v_receipt.subscription_invoice_id;
    IF FOUND THEN
      RETURN QUERY
      SELECT v_existing.id, v_existing.tenant_id, v_existing.subscription_id, v_existing.invoice_number,
             v_existing.plan_code, v_existing.billing_cycle, v_existing.subtotal, v_existing.discount_amount,
             v_existing.total_amount, v_existing.currency, v_existing.status, v_existing.issued_at,
             v_existing.due_at, v_existing.paid_at, v_existing.tenant_name_snapshot,
             v_existing.tenant_slug_snapshot, v_existing.plan_name_ar_snapshot, v_existing.plan_name_en_snapshot,
             v_existing.period_start, v_existing.period_end, v_existing.payment_method,
             v_existing.payment_reference_snapshot, v_existing.notes;
      RETURN;
    END IF;
  END IF;

  SELECT * INTO v_tenant FROM public.tenants t WHERE t.id = v_receipt.tenant_id;
  SELECT * INTO v_plan FROM public.plans p WHERE p.code = v_receipt.plan_code;
  SELECT * INTO v_sub FROM public.subscriptions s WHERE s.tenant_id = v_receipt.tenant_id;

  v_year := EXTRACT(YEAR FROM (NOW() AT TIME ZONE 'Africa/Tripoli'))::int;
  INSERT INTO public.subscription_invoice_counters (year, last_seq)
  VALUES (v_year, 1)
  ON CONFLICT (year) DO UPDATE
    SET last_seq = public.subscription_invoice_counters.last_seq + 1
  RETURNING last_seq INTO v_seq;

  v_inv_num := 'SUB-' || v_year::text || '-' || lpad(v_seq::text, 5, '0');
  v_subtotal := CASE v_receipt.billing_cycle
    WHEN 'yearly' THEN v_plan.price_yearly
    WHEN 'quarterly' THEN v_plan.price_quarterly
    ELSE v_plan.price_monthly
  END;
  v_total := COALESCE(NULLIF(v_receipt.amount, 0), v_subtotal);
  v_discount := GREATEST(0::numeric(14,3), v_subtotal - v_total);

  v_pay_ref := COALESCE(
    NULLIF(btrim(COALESCE(p_payment_ref_override, '')), ''),
    NULLIF(CONCAT_WS(' - ', NULLIF(btrim(COALESCE(v_receipt.bank_name, '')), ''), NULLIF(btrim(COALESCE(v_receipt.bank_reference, '')), '')), ''),
    v_receipt.payment_method
  );

  INSERT INTO public.subscription_invoices (
    tenant_id, subscription_id, invoice_number, plan_code, billing_cycle,
    subtotal, discount_amount, total_amount, currency, status, issued_at, due_at, paid_at,
    tenant_name_snapshot, tenant_slug_snapshot, plan_name_ar_snapshot, plan_name_en_snapshot,
    period_start, period_end, payment_method, payment_reference_snapshot, notes
  )
  VALUES (
    v_receipt.tenant_id, v_sub.id, v_inv_num, v_receipt.plan_code, v_receipt.billing_cycle,
    v_subtotal, v_discount, v_total, COALESCE(v_receipt.currency, v_plan.currency, 'د.ل'),
    'paid', NOW(), NOW(), COALESCE(v_receipt.reviewed_at, NOW()),
    COALESCE(v_tenant.name, ''), COALESCE(v_tenant.slug, ''), COALESCE(v_plan.name_ar, v_receipt.plan_code),
    COALESCE(v_plan.name_en, v_receipt.plan_code), v_sub.current_period_start, v_sub.current_period_end,
    v_receipt.payment_method, v_pay_ref, v_receipt.notes
  )
  RETURNING * INTO v_existing;

  UPDATE public.payment_receipts pr
  SET subscription_invoice_id = v_existing.id,
      updated_at = NOW()
  WHERE pr.id = p_receipt_id;

  RETURN QUERY
  SELECT v_existing.id, v_existing.tenant_id, v_existing.subscription_id, v_existing.invoice_number,
         v_existing.plan_code, v_existing.billing_cycle, v_existing.subtotal, v_existing.discount_amount,
         v_existing.total_amount, v_existing.currency, v_existing.status, v_existing.issued_at,
         v_existing.due_at, v_existing.paid_at, v_existing.tenant_name_snapshot,
         v_existing.tenant_slug_snapshot, v_existing.plan_name_ar_snapshot, v_existing.plan_name_en_snapshot,
         v_existing.period_start, v_existing.period_end, v_existing.payment_method,
         v_existing.payment_reference_snapshot, v_existing.notes;
END;
$$;

REVOKE ALL ON FUNCTION public._issue_paid_invoice_for_receipt(UUID, TEXT) FROM PUBLIC, shams_app;

-- Super-admin gated invoice issuer (`42501` unless `app.is_super_admin = 'true'`)
CREATE OR REPLACE FUNCTION public.admin_issue_subscription_invoice(
  p_receipt_id UUID
)
RETURNS TABLE (
  id UUID, tenant_id UUID, subscription_id UUID, invoice_number TEXT,
  plan_code TEXT, billing_cycle TEXT, subtotal NUMERIC, discount_amount NUMERIC,
  total_amount NUMERIC, currency TEXT, status TEXT, issued_at TIMESTAMPTZ,
  due_at TIMESTAMPTZ, paid_at TIMESTAMPTZ, tenant_name_snapshot TEXT,
  tenant_slug_snapshot TEXT, plan_name_ar_snapshot TEXT, plan_name_en_snapshot TEXT,
  period_start TIMESTAMPTZ, period_end TIMESTAMPTZ, payment_method TEXT,
  payment_reference_snapshot TEXT, notes TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_setting('app.is_super_admin', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'SUPER_ADMIN_REQUIRED: إصدار فواتير الاشتراك اليدوية مخصص لمدير المنصة فقط.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY SELECT * FROM public._issue_paid_invoice_for_receipt(p_receipt_id, NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_issue_subscription_invoice(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_issue_subscription_invoice(UUID) TO shams_app;

-- Update voucher redemption to preserve all 006 guards AND atomically issue+link paid invoice (masked prefix only)
DROP FUNCTION IF EXISTS public.redeem_subscription_voucher(TEXT, TEXT);

CREATE FUNCTION public.redeem_subscription_voucher(
  p_user_id TEXT,
  p_code_hash TEXT
)
RETURNS TABLE (
  receipt_id UUID,
  invoice_id UUID,
  invoice_number TEXT,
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
  v_invoice_id UUID;
  v_invoice_number TEXT;
BEGIN
  v_tenant_raw := COALESCE(
    NULLIF(btrim(COALESCE(current_setting('app.current_tenant_id', true), '')), ''),
    NULLIF(btrim(COALESCE(current_setting('app.current_tenant', true), '')), '')
  );
  IF v_tenant_raw IS NULL THEN
    RAISE EXCEPTION 'TENANT_CONTEXT_REQUIRED: سياق المستأجر غير متوفر لتفعيل القسيمة.' USING ERRCODE = '42501';
  END IF;

  v_tenant_id := v_tenant_raw::uuid;
  IF v_clean_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'VOUCHER_INVALID: صيغة كود القسيمة غير صالحة.' USING ERRCODE = 'P0001';
  END IF;

  PERFORM 1 FROM public.tenants t WHERE t.id = v_tenant_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TENANT_NOT_FOUND: لم يتم العثور على سجل الشركة.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_voucher FROM public.vouchers v WHERE v.code_hash = v_clean_hash FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'VOUCHER_INVALID: كود القسيمة غير صحيح أو غير موجود.' USING ERRCODE = 'P0001';
  END IF;
  IF v_voucher.is_redeemed = TRUE THEN
    RAISE EXCEPTION 'VOUCHER_ALREADY_REDEEMED: تم استخدام كود القسيمة مسبقاً ولا يمكن إعادة تفعيله.' USING ERRCODE = 'P0001';
  END IF;
  IF v_voucher.expires_at IS NOT NULL AND v_voucher.expires_at <= NOW() THEN
    RAISE EXCEPTION 'VOUCHER_EXPIRED: انتهت صلاحية كود القسيمة.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_plan FROM public.plans p WHERE p.code = v_voucher.plan_code AND p.is_active = TRUE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PLAN_NOT_FOUND: الباقة المرتبطة بهذه القسيمة غير متوفرة حالياً.' USING ERRCODE = 'P0001';
  END IF;

  SELECT COUNT(*)::int INTO v_active_users FROM public.users u WHERE u.tenant_id = v_tenant_id AND u.is_active = TRUE;
  IF v_plan.max_users IS NOT NULL AND v_active_users > v_plan.max_users THEN
    RAISE EXCEPTION 'PLAN_USER_SEAT_CONFLICT: عدد المستخدمين النشطين الحاليين (%) يتجاوز الحد الأقصى للباقة المستهدفة (%).',
      v_active_users, v_plan.max_users USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions s WHERE s.tenant_id = v_tenant_id FOR UPDATE;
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
  RETURNING public.payment_receipts.id INTO v_receipt_id;

  SELECT fi.id, fi.invoice_number
  INTO v_invoice_id, v_invoice_number
  FROM public._issue_paid_invoice_for_receipt(v_receipt_id, 'قسيمة ' || v_voucher.code_prefix) AS fi;

  RETURN QUERY
  SELECT v_receipt_id, v_invoice_id, v_invoice_number, v_plan.code, v_voucher.billing_cycle,
         'active'::TEXT, v_days, v_new_period_end, v_plan.max_users;
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_subscription_voucher(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_subscription_voucher(TEXT, TEXT) TO shams_app;
