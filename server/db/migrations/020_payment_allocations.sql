-- One voucher can settle several invoices: a receipt (or supplier payment) recorded from the account
-- statement is spread over the party's open invoices, oldest first. Each share is a row here; whatever is
-- left after the last open invoice stays unallocated on the voucher, i.e. a credit on the party's account.
-- invoices.paid_amount / purchase_invoices.paid_amount = direct payments (payments.invoice_id) + allocations.

CREATE TABLE IF NOT EXISTS public.payment_allocations (
  tenant_id UUID NOT NULL,
  payment_id TEXT NOT NULL,
  invoice_id TEXT,
  purchase_invoice_id TEXT,
  amount NUMERIC(14,3) NOT NULL CHECK (amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT payment_allocations_one_document CHECK ((invoice_id IS NULL) <> (purchase_invoice_id IS NULL)),
  CONSTRAINT payment_allocations_payment_fk FOREIGN KEY (tenant_id, payment_id)
    REFERENCES public.payments (tenant_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_allocations_doc
  ON public.payment_allocations (tenant_id, payment_id, COALESCE(invoice_id, ''), COALESCE(purchase_invoice_id, ''));
CREATE INDEX IF NOT EXISTS idx_payment_allocations_invoice
  ON public.payment_allocations (tenant_id, invoice_id) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payment_allocations_purchase_invoice
  ON public.payment_allocations (tenant_id, purchase_invoice_id) WHERE purchase_invoice_id IS NOT NULL;

REVOKE ALL ON TABLE public.payment_allocations FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payment_allocations TO shams_app;

ALTER TABLE public.payment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_allocations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_payment_allocations ON public.payment_allocations;
CREATE POLICY tenant_isolation_payment_allocations
  ON public.payment_allocations
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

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
        ), 0) + COALESCE((
          SELECT SUM(a.amount) FROM public.payment_allocations a
          WHERE a.tenant_id = p_tenant_id AND a.invoice_id = p_invoice_id
        ), 0)
    WHERE i.tenant_id = p_tenant_id AND i.id = p_invoice_id;
  END IF;
  IF p_purchase_invoice_id IS NOT NULL THEN
    UPDATE public.purchase_invoices pi
    SET paid_amount = COALESCE((
          SELECT SUM(p.amount) FROM public.payments p
          WHERE p.tenant_id = p_tenant_id AND p.purchase_invoice_id = p_purchase_invoice_id
        ), 0) + COALESCE((
          SELECT SUM(a.amount) FROM public.payment_allocations a
          WHERE a.tenant_id = p_tenant_id AND a.purchase_invoice_id = p_purchase_invoice_id
        ), 0)
    WHERE pi.tenant_id = p_tenant_id AND pi.id = p_purchase_invoice_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.payment_allocations_sync_paid_amounts()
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

DROP TRIGGER IF EXISTS trg_payment_allocations_sync_paid_amounts ON public.payment_allocations;
CREATE TRIGGER trg_payment_allocations_sync_paid_amounts
  AFTER INSERT OR UPDATE OR DELETE ON public.payment_allocations
  FOR EACH ROW EXECUTE FUNCTION public.payment_allocations_sync_paid_amounts();
