-- Quick sale (البيع السريع): a point-of-sale screen that sells in one step (customer → items → payment)
-- and produces the documents the other screens already produce: a final invoice, receipt vouchers
-- allocated to it, and serial numbers marked sold. Design: docs/design/quick-sale-pos.md

-- Button pages and screen settings a company arranges for its cashiers. Several layouts may exist; each
-- can be assigned to users, and one is the default for everyone else.
CREATE TABLE IF NOT EXISTS public.pos_layouts (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (btrim(name) <> ''),
  -- [{ "id", "name", "buttons": [{ "id", "kind", "refId", "tier", "label", "color", "price", "showPrice", "position" }] }]
  pages JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(pages) = 'array'),
  -- Screen settings (cart side, button size, payment methods, price/discount limits, receipt…).
  settings JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(settings) = 'object'),
  is_default BOOLEAN NOT NULL DEFAULT false,
  assigned_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(assigned_user_ids) = 'array'),
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

-- One row per completed sale, keyed by the id the browser generated for it, so a sale re-sent after a
-- dropped connection returns the first invoice instead of creating a second one.
CREATE TABLE IF NOT EXISTS public.pos_sales (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  client_sale_id TEXT NOT NULL CHECK (btrim(client_sale_id) <> ''),
  invoice_id TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, client_sale_id)
);

CREATE INDEX IF NOT EXISTS idx_pos_layouts_tenant_order ON public.pos_layouts (tenant_id, order_index, id);

REVOKE ALL ON TABLE public.pos_layouts FROM PUBLIC;
REVOKE ALL ON TABLE public.pos_sales FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pos_layouts TO shams_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.pos_sales TO shams_app;

ALTER TABLE public.pos_layouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_layouts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pos_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_sales FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_pos_layouts ON public.pos_layouts;
CREATE POLICY tenant_isolation_pos_layouts
  ON public.pos_layouts
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

DROP POLICY IF EXISTS tenant_isolation_pos_sales ON public.pos_sales;
CREATE POLICY tenant_isolation_pos_sales
  ON public.pos_sales
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

-- Where an invoice was made ('pos' for quick sales; NULL for the invoice editor), kept when it is deleted.
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS source TEXT;
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_source_date ON public.invoices (tenant_id, source, date) WHERE source IS NOT NULL;
