-- ============================================================================
-- Duha - Migration 047: The walk-in cash customer of every company
-- - customers.is_cash marks the one «عميل نقدي» a company has. Quick sales to a
--   walk-in carry that name and no customer id, and invoices without an id belong
--   to the customer of the same name, so earlier cash sales join the account
--   without changing any invoice or voucher.
-- - A company that already has a customer with exactly this name keeps it: that
--   record becomes the cash customer instead of a second one.
-- - New companies get theirs from a trigger, whichever way they are created.
-- ============================================================================

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS is_cash BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_one_cash
  ON public.customers (tenant_id) WHERE is_cash;

CREATE OR REPLACE FUNCTION public.create_cash_customer()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tenant TEXT := COALESCE(current_setting('app.current_tenant', true), '');
BEGIN
  -- Row security on customers follows the current company; put the caller's back afterwards.
  PERFORM set_config('app.current_tenant', NEW.id::text, true);
  INSERT INTO public.customers (tenant_id, id, name, is_cash)
  VALUES (NEW.id, 'CASH-CUSTOMER', 'عميل نقدي', TRUE)
  ON CONFLICT DO NOTHING;
  PERFORM set_config('app.current_tenant', v_tenant, true);
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.create_cash_customer() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_tenants_cash_customer ON public.tenants;
CREATE TRIGGER trg_tenants_cash_customer
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.create_cash_customer();

DO $$
DECLARE
  t RECORD;
BEGIN
  PERFORM set_config('app.is_super_admin', 'true', true);
  FOR t IN SELECT id FROM public.tenants LOOP
    PERFORM set_config('app.current_tenant', t.id::text, true);
    UPDATE public.customers SET is_cash = TRUE
    WHERE tenant_id = t.id
      AND id = (SELECT id FROM public.customers WHERE tenant_id = t.id AND btrim(name) = 'عميل نقدي' ORDER BY created_at, id LIMIT 1)
      AND NOT EXISTS (SELECT 1 FROM public.customers WHERE tenant_id = t.id AND is_cash);
    INSERT INTO public.customers (tenant_id, id, name, is_cash)
    SELECT t.id, 'CASH-CUSTOMER', 'عميل نقدي', TRUE
    WHERE NOT EXISTS (SELECT 1 FROM public.customers WHERE tenant_id = t.id AND is_cash);
  END LOOP;
  PERFORM set_config('app.current_tenant', '', true);
  PERFORM set_config('app.is_super_admin', '', true);
END $$;
