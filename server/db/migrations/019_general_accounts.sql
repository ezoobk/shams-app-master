-- General accounts (الحسابات العامة): named accounts that are neither customers nor suppliers, such as
-- expense heads (rent, electricity), other income, staff/partner advances and custody (سُلف وعُهد).
-- Treasury vouchers can be posted to them (payments.party_type = 'account'), which gives each account a
-- running balance and a statement: balance = opening + paid out ('out') - received ('in').

CREATE TABLE IF NOT EXISTS public.general_accounts (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (btrim(name) <> ''),
  kind TEXT NOT NULL DEFAULT 'expense' CHECK (kind IN ('expense', 'revenue', 'advance', 'other')),
  phone TEXT,
  notes TEXT,
  opening_balance NUMERIC(14,3) NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_general_accounts_tenant_name ON public.general_accounts (tenant_id, name);

REVOKE ALL ON TABLE public.general_accounts FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.general_accounts TO shams_app;

ALTER TABLE public.general_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.general_accounts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_general_accounts ON public.general_accounts;
CREATE POLICY tenant_isolation_general_accounts
  ON public.general_accounts
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

-- Vouchers posted to a general account: either direction, never allocated to an invoice.
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_party_type_check;
ALTER TABLE public.payments ADD CONSTRAINT payments_party_type_check
  CHECK (party_type IN ('customer', 'supplier', 'other', 'account'));

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_allocation_matches_party;
ALTER TABLE public.payments ADD CONSTRAINT payments_allocation_matches_party CHECK (
  (party_type = 'customer' AND purchase_invoice_id IS NULL)
  OR (party_type = 'supplier' AND invoice_id IS NULL)
  OR (party_type IN ('other', 'account') AND invoice_id IS NULL AND purchase_invoice_id IS NULL)
);

ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_account_has_party;
ALTER TABLE public.payments ADD CONSTRAINT payments_account_has_party CHECK (party_type <> 'account' OR party_id IS NOT NULL);
