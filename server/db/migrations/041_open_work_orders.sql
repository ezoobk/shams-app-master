-- ============================================================================
-- Duha - Migration 041: Open work orders (أمر عمل مفتوح)
-- - A job for one customer with no estimate and no work template: cost lines are added as money is spent
--   (materials, labour, transport, other), and the contractor's percentage is added on the total spent.
-- - Deposits and payments are ordinary customer receipts tied to the order (payments.open_work_order_id).
--   They are not spread over the customer's other invoices. Closing the order issues one final invoice and
--   moves those receipts onto it.
-- - A closed order is locked: no line, percentage or deposit changes.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.open_work_orders (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  site TEXT NOT NULL DEFAULT '',
  start_date DATE,
  delivery_date DATE,
  notes TEXT NOT NULL DEFAULT '',
  markup_percent NUMERIC(7, 3) NOT NULL DEFAULT 20,
  -- [{ id, date, kind: materials|labour|transport|other, desc, qty, unitCost }]
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  invoice_id TEXT,
  closed_at TIMESTAMPTZ,
  closed_by TEXT,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id),
  CONSTRAINT chk_owo_markup CHECK (markup_percent >= 0 AND markup_percent <= 1000),
  CONSTRAINT chk_owo_lines CHECK (jsonb_typeof(lines) = 'array'),
  CONSTRAINT chk_owo_closed CHECK (status = 'open' OR invoice_id IS NOT NULL),
  CONSTRAINT chk_owo_lengths CHECK (
    char_length(title) <= 200 AND char_length(customer_name) <= 200 AND char_length(site) <= 200
    AND char_length(notes) <= 2000
  )
);

CREATE INDEX IF NOT EXISTS idx_owo_tenant_status ON public.open_work_orders (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_owo_tenant_customer ON public.open_work_orders (tenant_id, customer_id);

REVOKE ALL ON TABLE public.open_work_orders FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.open_work_orders TO shams_app;

ALTER TABLE public.open_work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.open_work_orders FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_open_work_orders ON public.open_work_orders;
CREATE POLICY tenant_isolation_open_work_orders
  ON public.open_work_orders
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

-- Receipts taken on an open order (deposit, progress payment). Kept after closing as a trace of the order.
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS open_work_order_id TEXT;
CREATE INDEX IF NOT EXISTS idx_payments_tenant_open_work_order
  ON public.payments (tenant_id, open_work_order_id) WHERE open_work_order_id IS NOT NULL;
