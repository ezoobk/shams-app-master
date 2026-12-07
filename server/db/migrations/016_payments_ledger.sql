-- Phase 4: partial payments and account statements.
-- - payments: customer receipts (سند قبض) and supplier payments (سند صرف), optionally allocated to one
--   sales invoice or purchase invoice. Unallocated payments count "on account" in statements.
-- - invoices.paid_amount / purchase_invoices.paid_amount are maintained by a trigger (never by clients).
-- - customers/suppliers.opening_balance: balance brought forward when a tenant starts on the platform.
-- Existing invoices are left unpaid (paid_amount = 0) by decision of the platform owner.

ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS opening_balance NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE public.suppliers ADD COLUMN IF NOT EXISTS opening_balance NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(14,3) NOT NULL DEFAULT 0;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(14,3) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.payments (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'supplier')),
  party_id TEXT,
  party_name TEXT NOT NULL DEFAULT '',
  invoice_id TEXT,
  purchase_invoice_id TEXT,
  amount NUMERIC(14,3) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash', 'bank_transfer', 'cheque', 'card', 'other')),
  reference TEXT,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id),
  CONSTRAINT payments_allocation_matches_party CHECK (
    (party_type = 'customer' AND purchase_invoice_id IS NULL)
    OR (party_type = 'supplier' AND invoice_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_payments_tenant_party_date ON public.payments (tenant_id, party_type, party_id, date);
CREATE INDEX IF NOT EXISTS idx_payments_tenant_invoice ON public.payments (tenant_id, invoice_id) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payments_tenant_purchase_invoice ON public.payments (tenant_id, purchase_invoice_id) WHERE purchase_invoice_id IS NOT NULL;

REVOKE ALL ON TABLE public.payments FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payments TO shams_app;

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_payments ON public.payments;
CREATE POLICY tenant_isolation_payments
  ON public.payments
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

-- Keeps paid_amount equal to the sum of allocated payments (runs as the caller, so RLS still applies).
CREATE OR REPLACE FUNCTION public._recalc_document_paid_amount(
  p_tenant_id UUID,
  p_invoice_id TEXT,
  p_purchase_invoice_id TEXT
) RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_invoice_id IS NOT NULL THEN
    UPDATE public.invoices i
    SET paid_amount = COALESCE((
          SELECT SUM(p.amount) FROM public.payments p
          WHERE p.tenant_id = p_tenant_id AND p.invoice_id = p_invoice_id
        ), 0)
    WHERE i.tenant_id = p_tenant_id AND i.id = p_invoice_id;
  END IF;
  IF p_purchase_invoice_id IS NOT NULL THEN
    UPDATE public.purchase_invoices pi
    SET paid_amount = COALESCE((
          SELECT SUM(p.amount) FROM public.payments p
          WHERE p.tenant_id = p_tenant_id AND p.purchase_invoice_id = p_purchase_invoice_id
        ), 0)
    WHERE pi.tenant_id = p_tenant_id AND pi.id = p_purchase_invoice_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.payments_sync_paid_amounts()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM public._recalc_document_paid_amount(OLD.tenant_id, OLD.invoice_id, OLD.purchase_invoice_id);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM public._recalc_document_paid_amount(NEW.tenant_id, NEW.invoice_id, NEW.purchase_invoice_id);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_sync_paid_amounts ON public.payments;
CREATE TRIGGER trg_payments_sync_paid_amounts
  AFTER INSERT OR UPDATE OR DELETE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.payments_sync_paid_amounts();

REVOKE ALL ON FUNCTION public._recalc_document_paid_amount(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._recalc_document_paid_amount(UUID, TEXT, TEXT) TO shams_app;
