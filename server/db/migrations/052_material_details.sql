-- ============================================================================
-- Duha - Migration 052: Material details (inventory, stage 0)
-- - Categories a company arranges its materials in (steel, paint…), apart from the
--   work sections that estimates are built from.
-- - Code, barcode, category, description, usual supplier and an on/off switch on the
--   material. Everything is optional and existing materials stay active, so nothing
--   changes until a company fills them in. No stock is tracked yet.
-- - Purchase lines point at a material from inside their JSON (`materialId`); a line
--   without one is an expense, so earlier purchases need no change.
-- Plan: docs/design/inventory.md
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.material_categories (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (btrim(name) <> ''),
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

REVOKE ALL ON TABLE public.material_categories FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.material_categories TO shams_app;

ALTER TABLE public.material_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_categories FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_material_categories ON public.material_categories;
CREATE POLICY tenant_isolation_material_categories
  ON public.material_categories
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

ALTER TABLE public.master_materials
  ADD COLUMN IF NOT EXISTS code TEXT,
  ADD COLUMN IF NOT EXISTS barcode TEXT,
  ADD COLUMN IF NOT EXISTS category_id TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS supplier_id TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- The save checks this first with a clear message; the indexes hold when two saves meet.
CREATE UNIQUE INDEX IF NOT EXISTS uq_master_materials_code
  ON public.master_materials (tenant_id, lower(code)) WHERE code IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_master_materials_barcode
  ON public.master_materials (tenant_id, barcode) WHERE barcode IS NOT NULL;
