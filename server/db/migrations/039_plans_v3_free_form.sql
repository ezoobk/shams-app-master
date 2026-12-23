-- ============================================================================
-- Duha - Migration 039: The platform owner creates, copies and archives plans
-- - plans.code is no longer limited to starter/pro/enterprise: any short code
--   (lowercase letters, digits, - or _) that never changes once created.
--   tenants.plan now refers to plans(code) instead of a fixed list.
-- - New plan fields: description_ar, badge_ar, is_public (shown on the landing
--   and subscription pages), billing_cycles (which cycles can be bought),
--   setup_fee and setup_fee_waived_cycles (one-time fee, e.g. waived on yearly),
--   archived_at. Archiving = is_active FALSE: hidden from new purchases while
--   current subscribers keep the plan and can still renew it.
-- - Only a super admin transaction may insert or change plans (RLS + column grants).
-- ============================================================================

ALTER TABLE public.plans DROP CONSTRAINT IF EXISTS plans_code_check;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_code_format_chk') THEN
    ALTER TABLE public.plans
      ADD CONSTRAINT plans_code_format_chk CHECK (code ~ '^[a-z][a-z0-9_-]{1,31}$');
  END IF;
END $$;

ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_plan_check;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tenants_plan_fkey') THEN
    ALTER TABLE public.tenants
      ADD CONSTRAINT tenants_plan_fkey FOREIGN KEY (plan) REFERENCES public.plans(code);
  END IF;
END $$;

ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS description_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS badge_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS billing_cycles JSONB NOT NULL
  DEFAULT '["monthly","quarterly","semiannual","yearly"]'::jsonb;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS setup_fee NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS setup_fee_waived_cycles JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'plans_v3_shape_chk') THEN
    ALTER TABLE public.plans ADD CONSTRAINT plans_v3_shape_chk CHECK (
      jsonb_typeof(billing_cycles) = 'array'
      AND jsonb_array_length(billing_cycles) > 0
      AND billing_cycles <@ '["monthly","quarterly","semiannual","yearly"]'::jsonb
      AND jsonb_typeof(setup_fee_waived_cycles) = 'array'
      AND setup_fee_waived_cycles <@ '["monthly","quarterly","semiannual","yearly"]'::jsonb
      AND setup_fee >= 0
      AND char_length(description_ar) <= 300
      AND char_length(badge_ar) <= 40
    );
  END IF;
END $$;

DROP POLICY IF EXISTS plans_super_admin_insert ON public.plans;
CREATE POLICY plans_super_admin_insert ON public.plans FOR INSERT
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true');

GRANT INSERT (
  code, name_ar, name_en, price_monthly, price_quarterly, price_semiannual, price_yearly, currency,
  max_users, max_devices, max_employees, max_storage_mb, features, sort_order, is_active,
  description_ar, badge_ar, is_public, billing_cycles, setup_fee, setup_fee_waived_cycles
) ON public.plans TO shams_app;

GRANT UPDATE (
  name_ar, name_en, price_monthly, price_quarterly, price_semiannual, price_yearly,
  max_users, max_devices, max_employees, max_storage_mb, features, updated_at,
  sort_order, is_active, description_ar, badge_ar, is_public, billing_cycles,
  setup_fee, setup_fee_waived_cycles, archived_at
) ON public.plans TO shams_app;
