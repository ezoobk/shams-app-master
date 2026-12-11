-- Phase 4b: general receipt / payment vouchers (treasury).
-- - payments.direction: 'in' (سند قبض) or 'out' (سند صرف). Customer payments are always 'in' and supplier
--   payments always 'out', so statements and balances keep their meaning.
-- - party_type 'other': vouchers not tied to a customer or supplier (expenses, other income) with a free-text
--   party name and a category. They never touch invoices or account statements.

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS direction TEXT;
UPDATE public.payments SET direction = CASE WHEN party_type = 'supplier' THEN 'out' ELSE 'in' END WHERE direction IS NULL;
ALTER TABLE public.payments ALTER COLUMN direction SET NOT NULL;
ALTER TABLE public.payments ALTER COLUMN direction SET DEFAULT 'in';

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS category TEXT;

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_party_type_check;
ALTER TABLE public.payments ADD CONSTRAINT payments_party_type_check
  CHECK (party_type IN ('customer', 'supplier', 'other'));

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_direction_check;
ALTER TABLE public.payments ADD CONSTRAINT payments_direction_check CHECK (
  direction IN ('in', 'out')
  AND (party_type <> 'customer' OR direction = 'in')
  AND (party_type <> 'supplier' OR direction = 'out')
);

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_allocation_matches_party;
ALTER TABLE public.payments ADD CONSTRAINT payments_allocation_matches_party CHECK (
  (party_type = 'customer' AND purchase_invoice_id IS NULL)
  OR (party_type = 'supplier' AND invoice_id IS NULL)
  OR (party_type = 'other' AND invoice_id IS NULL AND purchase_invoice_id IS NULL)
);

CREATE INDEX IF NOT EXISTS idx_payments_tenant_date ON public.payments (tenant_id, date DESC, created_at DESC);
