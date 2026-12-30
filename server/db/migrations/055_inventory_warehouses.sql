-- ============================================================================
-- Duha - Migration 055: Inventory (stage 3)
-- - warehouse_id on the documents that move stock: the warehouse chosen for the whole document.
--   NULL means «as it moved before, or the main warehouse», so nothing changes for one warehouse.
-- - stock_transfers: a quantity moved between two warehouses. The company's total does not change.
-- - stock_assemblies: semi-finished materials made ahead: what went in, what came out, and what it cost.
--   A cancelled one keeps its row; its movements are reversed by new ones.
-- Plan: docs/design/inventory.md
-- ============================================================================

ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS warehouse_id TEXT;
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS warehouse_id TEXT;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS warehouse_id TEXT;
ALTER TABLE public.open_work_orders ADD COLUMN IF NOT EXISTS warehouse_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_warehouses_name ON public.warehouses (tenant_id, lower(btrim(name)));

CREATE TABLE IF NOT EXISTS public.stock_transfers (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date DATE NOT NULL,
  from_warehouse_id TEXT NOT NULL,
  to_warehouse_id TEXT NOT NULL CHECK (to_warehouse_id <> from_warehouse_id),
  -- [{materialId, qty}]
  lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  note TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS public.stock_assemblies (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date DATE NOT NULL,
  warehouse_id TEXT NOT NULL,
  material_id TEXT NOT NULL,
  qty NUMERIC(18,3) NOT NULL CHECK (qty > 0),
  value NUMERIC(18,3) NOT NULL DEFAULT 0,
  -- [{materialId, qty, value, stocked}]: stocked = false for labour and materials stock does not follow
  parts JSONB NOT NULL DEFAULT '[]'::jsonb,
  note TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cancelled_at TIMESTAMPTZ,
  cancelled_by TEXT,
  PRIMARY KEY (tenant_id, id)
);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['stock_transfers','stock_assemblies'] LOOP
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
  END LOOP;
END $$;
-- A transfer is undone by another transfer; an assembly is marked cancelled.
GRANT UPDATE (cancelled_at, cancelled_by) ON TABLE public.stock_assemblies TO shams_app;
