-- Sales returns (استرجاع): a final invoice, including a quick sale, can be returned. The invoice moves to
-- the deleted-invoices archive marked 'returned' (kept for the audit trail), its products go back to their
-- manufacturing state, and what the customer paid is either kept as credit on their account or paid back
-- with a refund voucher. See server/services/salesReturnService.ts.

-- Why an archived invoice left the register, and what its return did with the money.
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS archive_reason TEXT NOT NULL DEFAULT 'deleted';
ALTER TABLE public.deleted_invoices DROP CONSTRAINT IF EXISTS deleted_invoices_archive_reason_check;
ALTER TABLE public.deleted_invoices ADD CONSTRAINT deleted_invoices_archive_reason_check
  CHECK (archive_reason IN ('deleted', 'returned'));
-- Local day of the return (the cashier's summary groups by it), who did it, and the paid amount it handled.
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS returned_on DATE;
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS returned_by TEXT;
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS returned_paid NUMERIC(14,3) NOT NULL DEFAULT 0;
-- 'credit' = kept on the customer's account, 'refund' = paid back; NULL when nothing had been paid.
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS return_mode TEXT;
ALTER TABLE public.deleted_invoices DROP CONSTRAINT IF EXISTS deleted_invoices_return_mode_check;
ALTER TABLE public.deleted_invoices ADD CONSTRAINT deleted_invoices_return_mode_check
  CHECK (return_mode IS NULL OR return_mode IN ('credit', 'refund'));
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS refund_payment_id TEXT;
CREATE INDEX IF NOT EXISTS idx_deleted_invoices_tenant_returned
  ON public.deleted_invoices (tenant_id, returned_on) WHERE archive_reason = 'returned';

-- A refund is the one voucher that pays money out to a customer: category 'sales_return', tied to the
-- returned invoice (which no longer counts as a receivable), never to a live invoice. On a receipt the
-- column marks credit that came back to the customer's account from a returned invoice.
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS returned_invoice_id TEXT;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_direction_check;
ALTER TABLE public.payments ADD CONSTRAINT payments_direction_check CHECK (
  direction IN ('in', 'out')
  AND (
    party_type <> 'customer'
    OR direction = 'in'
    OR (category = 'sales_return' AND returned_invoice_id IS NOT NULL AND invoice_id IS NULL)
  )
  AND (party_type <> 'supplier' OR direction = 'out')
);
CREATE INDEX IF NOT EXISTS idx_payments_tenant_returned_invoice
  ON public.payments (tenant_id, returned_invoice_id) WHERE returned_invoice_id IS NOT NULL;
