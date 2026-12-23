-- ============================================================================
-- Duha - Migration 040: What a company actually pays
-- - subscriptions.custom_prices: a price per cycle set by the platform owner for
--   one company (founding customers, deals). {"yearly": 600}. Empty = plan price.
--   custom_price_note says why; it outlives plan price changes until removed.
-- - subscriptions.setup_fee_paid_at: the plan's one-time setup fee is charged on a
--   company's first paid receipt only. Companies that exist today are marked as
--   settled, so the new fee applies to companies registering from now on.
-- - discount_codes: platform-wide codes (percent or fixed amount) limited by plan,
--   cycle, expiry and number of uses. Only a super admin transaction reads or
--   changes the table; companies check a code through check_discount_code().
-- - payment_receipts keeps the breakdown the company saw when paying: list_amount
--   (cycle price after any company price), setup_fee_amount, discount_code_id and
--   discount_amount. The invoice issuer uses it for the subtotal line.
-- ============================================================================

ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS custom_prices JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS custom_price_note TEXT NOT NULL DEFAULT '';
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS setup_fee_paid_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_custom_prices_chk') THEN
    ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_custom_prices_chk CHECK (
      jsonb_typeof(custom_prices) = 'object' AND char_length(custom_price_note) <= 300
    );
  END IF;
END $$;

-- Companies that exist before this release never agreed to a setup fee.
UPDATE public.subscriptions SET setup_fee_paid_at = COALESCE(setup_fee_paid_at, created_at, NOW())
WHERE setup_fee_paid_at IS NULL;

CREATE TABLE IF NOT EXISTS public.discount_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 200),
  kind TEXT NOT NULL CHECK (kind IN ('percent', 'fixed')),
  value NUMERIC(14,3) NOT NULL CHECK (value > 0),
  plan_codes JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(plan_codes) = 'array'),
  billing_cycles JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(billing_cycles) = 'array'),
  max_uses INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT discount_codes_percent_range CHECK (kind <> 'percent' OR value <= 100)
);

REVOKE ALL ON TABLE public.discount_codes FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON TABLE public.discount_codes TO shams_app;
ALTER TABLE public.discount_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discount_codes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS discount_codes_super_admin_only ON public.discount_codes;
CREATE POLICY discount_codes_super_admin_only ON public.discount_codes FOR ALL
  USING (current_setting('app.is_super_admin', true) = 'true')
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true');

ALTER TABLE public.payment_receipts ADD COLUMN IF NOT EXISTS list_amount NUMERIC(14,3);
ALTER TABLE public.payment_receipts ADD COLUMN IF NOT EXISTS setup_fee_amount NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE public.payment_receipts ADD COLUMN IF NOT EXISTS discount_code_id UUID
  REFERENCES public.discount_codes(id) ON DELETE SET NULL;
ALTER TABLE public.payment_receipts ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(14,3) NOT NULL DEFAULT 0;

-- A company checks a code before paying: only usable codes come back, and only what the price needs.
CREATE OR REPLACE FUNCTION public.check_discount_code(p_code TEXT, p_plan_code TEXT, p_cycle TEXT)
RETURNS TABLE (id UUID, code TEXT, kind TEXT, value NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT d.id, d.code, d.kind, d.value
  FROM public.discount_codes d
  WHERE d.code = upper(btrim(p_code))
    AND d.is_active = TRUE
    AND (d.expires_at IS NULL OR d.expires_at > NOW())
    AND (d.max_uses IS NULL OR d.used_count < d.max_uses)
    AND (jsonb_array_length(d.plan_codes) = 0 OR d.plan_codes ? p_plan_code)
    AND (jsonb_array_length(d.billing_cycles) = 0 OR d.billing_cycles ? p_cycle)
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.check_discount_code(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_discount_code(TEXT, TEXT, TEXT) TO shams_app;

-- The invoice subtotal is what the company was asked (cycle price + setup fee); older receipts keep
-- the plan price. Patched in place like migration 015, failing loudly if the body no longer matches.
DO $$
DECLARE
  def TEXT;
  patched TEXT;
BEGIN
  SELECT pg_get_functiondef('public._issue_paid_invoice_for_receipt(uuid,text)'::regprocedure) INTO STRICT def;
  IF position('v_receipt.list_amount' IN def) > 0 THEN
    RETURN;
  END IF;
  -- A database first migrated from a Windows checkout stored the body with CRLF line ends.
  def := replace(def, E'\r\n', E'\n');
  patched := replace(
    def,
    E'v_subtotal := CASE v_receipt.billing_cycle\n    WHEN ''yearly'' THEN v_plan.price_yearly\n    WHEN ''quarterly'' THEN v_plan.price_quarterly\n    WHEN ''semiannual'' THEN v_plan.price_semiannual\n    ELSE v_plan.price_monthly\n  END;',
    E'v_subtotal := COALESCE(v_receipt.list_amount + COALESCE(v_receipt.setup_fee_amount, 0), CASE v_receipt.billing_cycle\n    WHEN ''yearly'' THEN v_plan.price_yearly\n    WHEN ''quarterly'' THEN v_plan.price_quarterly\n    WHEN ''semiannual'' THEN v_plan.price_semiannual\n    ELSE v_plan.price_monthly\n  END);'
  );
  IF patched = def THEN
    RAISE EXCEPTION 'Migration 040: _issue_paid_invoice_for_receipt no longer matches the expected body';
  END IF;
  EXECUTE patched;
END $$;
