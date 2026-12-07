-- Phase 3: Plans v2.
-- 1. Semi-annual billing cycle ('semiannual', 180 days) with its own plan price.
-- 2. Per-plan resource quotas: fingerprint devices, HR employees and file storage (NULL = unlimited).
-- 3. Per-tenant storage usage counter (bytes uploaded), enforced by the upload route.

-- ─── 1. Plan columns ─────────────────────────────────────────────────────────
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS price_semiannual NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS max_devices INTEGER;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS max_employees INTEGER;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS max_storage_mb INTEGER;

-- Defaults (editable later by the platform owner): ~10% off 6 monthly payments.
UPDATE public.plans SET price_semiannual = 810.000,  max_devices = 1,    max_employees = 15,   max_storage_mb = 1024  WHERE code = 'starter';
UPDATE public.plans SET price_semiannual = 1890.000, max_devices = 3,    max_employees = 100,  max_storage_mb = 10240 WHERE code = 'pro';
UPDATE public.plans SET price_semiannual = 4050.000, max_devices = NULL, max_employees = NULL, max_storage_mb = NULL  WHERE code = 'enterprise';

-- ─── 2. Allow 'semiannual' wherever a billing cycle is stored ───────────────
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['subscriptions', 'subscription_invoices', 'payment_receipts', 'vouchers'] LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', t, t || '_billing_cycle_check');
    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (billing_cycle IN (''monthly'', ''quarterly'', ''semiannual'', ''yearly''))',
      t, t || '_billing_cycle_check'
    );
  END LOOP;
END $$;

-- Patch the price/cycle logic of the latest billing functions in place (bodies otherwise unchanged,
-- grants preserved by CREATE OR REPLACE). Fails loudly if a function no longer matches.
DO $$
DECLARE
  fn RECORD;
  def TEXT;
  patched TEXT;
BEGIN
  FOR fn IN
    SELECT p.oid, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('_issue_paid_invoice_for_receipt', 'redeem_subscription_voucher', 'admin_create_voucher')
  LOOP
    def := pg_get_functiondef(fn.oid);
    IF position('semiannual' IN def) > 0 THEN
      CONTINUE;
    END IF;
    patched := replace(
      def,
      'WHEN ''quarterly'' THEN v_plan.price_quarterly',
      'WHEN ''quarterly'' THEN v_plan.price_quarterly' || chr(10) || '    WHEN ''semiannual'' THEN v_plan.price_semiannual'
    );
    patched := replace(
      patched,
      'IN (''monthly'', ''quarterly'', ''yearly'')',
      'IN (''monthly'', ''quarterly'', ''semiannual'', ''yearly'')'
    );
    IF patched = def THEN
      RAISE EXCEPTION 'Migration 015: function % has no billing-cycle pattern to patch', fn.proname;
    END IF;
    EXECUTE patched;
  END LOOP;
END $$;

-- ─── 3. Storage usage counter ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.tenant_storage_usage (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  bytes_used BIGINT NOT NULL DEFAULT 0 CHECK (bytes_used >= 0),
  files_count INTEGER NOT NULL DEFAULT 0 CHECK (files_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

REVOKE ALL ON TABLE public.tenant_storage_usage FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON TABLE public.tenant_storage_usage TO shams_app;

ALTER TABLE public.tenant_storage_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_storage_usage FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_tenant_storage_usage ON public.tenant_storage_usage;
CREATE POLICY tenant_isolation_tenant_storage_usage
  ON public.tenant_storage_usage
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );
