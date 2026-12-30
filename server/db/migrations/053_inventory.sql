-- ============================================================================
-- Duha - Migration 053: Inventory (stage 1)
-- - inventory_settings: one row per company once it switches stock on.
-- - warehouses: one main warehouse for now; ids are kept everywhere so more can follow.
-- - stock_items: which materials are tracked, since when, and their company-wide quantity,
--   value and average cost. Costs live here, not on master_materials, because every page
--   that lists materials reads that table.
-- - stock_balances: the quantity in each warehouse.
-- - stock_movements: the ledger. The app role can add rows but never change or delete them;
--   a correction is another movement.
-- - stock_documents: what each document was expanded to (parts of composites), so saving it
--   again after a composite changed does not rewrite its stock.
-- - stock_adjustments: opening quantities, counts and adjustments, with their reason.
-- - production_issues: per product and estimate line, what was issued.
-- Nothing is recorded for a company until it activates stock. Plan: docs/design/inventory.md
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.inventory_settings (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  start_date DATE NOT NULL,
  activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  activated_by TEXT,
  track_new BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.warehouses (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (btrim(name) <> ''),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_warehouses_default ON public.warehouses (tenant_id) WHERE is_default;

CREATE TABLE IF NOT EXISTS public.stock_items (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL,
  tracked BOOLEAN NOT NULL DEFAULT TRUE,
  -- Documents dated before starts_on, or saved before starts_at, were already in the counted quantity.
  starts_on DATE NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  reorder_level NUMERIC(18,3),
  qty NUMERIC(18,3) NOT NULL DEFAULT 0,
  value NUMERIC(18,3) NOT NULL DEFAULT 0,
  avg_cost NUMERIC(18,6),
  last_cost NUMERIC(18,6),
  last_purchase_on DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, material_id)
);

CREATE TABLE IF NOT EXISTS public.stock_balances (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  qty NUMERIC(18,3) NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, material_id, warehouse_id)
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  material_id TEXT NOT NULL,
  warehouse_id TEXT NOT NULL,
  date DATE NOT NULL,
  kind TEXT NOT NULL,
  qty NUMERIC(18,3) NOT NULL,
  unit_cost NUMERIC(18,6) NOT NULL DEFAULT 0,
  value NUMERIC(18,3) NOT NULL DEFAULT 0,
  -- True when no average was known and the cost came from the last purchase or the material's price.
  estimated BOOLEAN NOT NULL DEFAULT FALSE,
  doc_type TEXT NOT NULL,
  doc_id TEXT NOT NULL,
  line_key TEXT NOT NULL DEFAULT '',
  note TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_material ON public.stock_movements (tenant_id, material_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_doc ON public.stock_movements (tenant_id, doc_type, doc_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_date ON public.stock_movements (tenant_id, date);

CREATE TABLE IF NOT EXISTS public.stock_documents (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  doc_id TEXT NOT NULL,
  kits JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, doc_type, doc_id)
);

CREATE TABLE IF NOT EXISTS public.stock_adjustments (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('opening', 'count', 'adjust')),
  date DATE NOT NULL,
  warehouse_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (btrim(reason) <> ''),
  -- [{materialId, before, after, delta, unitCost}]
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS public.production_issues (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  serial_number TEXT NOT NULL,
  line_key TEXT NOT NULL,
  work_order_id TEXT NOT NULL,
  material_id TEXT NOT NULL,
  planned_qty NUMERIC(18,3) NOT NULL DEFAULT 0,
  issued_qty NUMERIC(18,3) NOT NULL DEFAULT 0,
  -- Of issued_qty, what the change to «ready» issued by itself; undone when the product goes back.
  auto_qty NUMERIC(18,3) NOT NULL DEFAULT 0,
  -- True: the user confirmed this quantity as final, so «ready» does not complete it to the estimate.
  settled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, serial_number, line_key)
);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['inventory_settings','warehouses','stock_items','stock_balances','stock_movements',
                           'stock_documents','stock_adjustments','production_issues'] LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, shams_app', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%s ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%s ON public.%I
         USING (current_setting(''app.is_super_admin'', true) = ''true''
                OR tenant_id = NULLIF(current_setting(''app.current_tenant'', true), '''')::uuid)
         WITH CHECK (current_setting(''app.is_super_admin'', true) = ''true''
                OR tenant_id = NULLIF(current_setting(''app.current_tenant'', true), '''')::uuid)', t, t);
    EXECUTE format('GRANT SELECT, INSERT ON TABLE public.%I TO shams_app', t);
    -- The ledger and the documents behind it are only ever added to.
    IF t NOT IN ('stock_movements', 'stock_adjustments') THEN
      EXECUTE format('GRANT UPDATE ON TABLE public.%I TO shams_app', t);
    END IF;
  END LOOP;
END $$;
