-- Credit left on a spread voucher (paid more than the open invoices) now settles invoices saved later,
-- oldest first. Only vouchers issued with "spread over open invoices" opt in; plain on-account payments
-- (the user chose not to touch invoice statuses) and older payments keep their previous behaviour.

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS auto_apply_credit BOOLEAN NOT NULL DEFAULT false;

UPDATE public.payments p
SET auto_apply_credit = true
WHERE p.auto_apply_credit = false
  AND p.invoice_id IS NULL
  AND p.purchase_invoice_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.payment_allocations a WHERE a.tenant_id = p.tenant_id AND a.payment_id = p.id
  );

CREATE INDEX IF NOT EXISTS idx_payments_tenant_auto_credit
  ON public.payments (tenant_id, party_type, party_id) WHERE auto_apply_credit;
