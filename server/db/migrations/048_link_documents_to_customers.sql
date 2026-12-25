-- ============================================================================
-- Duha - Migration 048: Sales documents keep their customer's number
-- - Invoices from the editor carried only the customer's name, so correcting the
--   name in the register emptied that customer's account. Every invoice and
--   voucher whose name is exactly one registered customer's now gets that
--   customer's id. It is the match the statements already use, so no balance
--   changes; no amount, name or date is touched.
-- - Left as they are: names nobody registered, names two customers share, the
--   walk-in cash customer's sales (its name is fixed) and production invoices
--   (their name is a technician's).
-- ============================================================================

-- Changing a voucher's party must not recompute any invoice's paid amount.
ALTER TABLE public.payments DISABLE TRIGGER trg_payments_sync_paid_amounts;

DO $$
DECLARE
  t RECORD;
BEGIN
  PERFORM set_config('app.is_super_admin', 'true', true);
  FOR t IN SELECT id FROM public.tenants LOOP
    PERFORM set_config('app.current_tenant', t.id::text, true);

    CREATE TEMP TABLE _named_customers ON COMMIT DROP AS
      SELECT btrim(name) AS name, MIN(id) AS id
      FROM public.customers
      WHERE tenant_id = t.id AND btrim(COALESCE(name, '')) <> ''
      GROUP BY btrim(name)
      HAVING COUNT(*) = 1 AND NOT BOOL_OR(is_cash);

    UPDATE public.invoices d SET customer_id = c.id
    FROM _named_customers c
    WHERE d.tenant_id = t.id AND d.customer_id IS NULL AND d.type <> 'إنتاجية' AND btrim(d.customer_name) = c.name;

    UPDATE public.deleted_invoices d SET customer_id = c.id
    FROM _named_customers c
    WHERE d.tenant_id = t.id AND d.customer_id IS NULL AND d.type <> 'إنتاجية' AND btrim(d.customer_name) = c.name;

    UPDATE public.payments p SET party_id = c.id
    FROM _named_customers c
    WHERE p.tenant_id = t.id AND p.party_type = 'customer' AND p.party_id IS NULL AND btrim(p.party_name) = c.name;

    DROP TABLE _named_customers;
  END LOOP;
  PERFORM set_config('app.current_tenant', '', true);
  PERFORM set_config('app.is_super_admin', '', true);
END $$;

ALTER TABLE public.payments ENABLE TRIGGER trg_payments_sync_paid_amounts;
