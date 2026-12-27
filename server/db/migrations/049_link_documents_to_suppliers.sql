-- ============================================================================
-- Duha - Migration 049: Purchase documents keep their supplier's number
-- - The same as 048 for suppliers: a purchase invoice or voucher whose name is
--   exactly one registered supplier's gets that supplier's id, so correcting the
--   name in the register keeps the account. No amount, name or date is touched
--   and no balance changes.
-- - Names nobody registered, and names two suppliers share, are left as they are.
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

    CREATE TEMP TABLE _named_suppliers ON COMMIT DROP AS
      SELECT btrim(name) AS name, MIN(id) AS id
      FROM public.suppliers
      WHERE tenant_id = t.id AND btrim(COALESCE(name, '')) <> ''
      GROUP BY btrim(name)
      HAVING COUNT(*) = 1;

    UPDATE public.purchase_invoices d SET supplier_id = s.id
    FROM _named_suppliers s
    WHERE d.tenant_id = t.id AND d.supplier_id IS NULL AND btrim(d.supplier_name) = s.name;

    UPDATE public.payments p SET party_id = s.id
    FROM _named_suppliers s
    WHERE p.tenant_id = t.id AND p.party_type = 'supplier' AND p.party_id IS NULL AND btrim(p.party_name) = s.name;

    DROP TABLE _named_suppliers;
  END LOOP;
  PERFORM set_config('app.current_tenant', '', true);
  PERFORM set_config('app.is_super_admin', '', true);
END $$;

ALTER TABLE public.payments ENABLE TRIGGER trg_payments_sync_paid_amounts;
