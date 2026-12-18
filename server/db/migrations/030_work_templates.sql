-- Work templates (قوالب الأعمال): a company describes each kind of job it does (kitchen, door, cladding
-- façade, bathroom, illuminated sign…) as an ordered pick of its shared sections (works_of) and the items
-- (master_items) under each, optionally with a default material and quantity per item. An estimate built
-- from a template loads only those sections and items, and keeps a snapshot of its own section list so
-- later template edits never change estimates or work orders already made (the user may pull an edit in).
-- Design: docs/design/work-templates.md

CREATE TABLE IF NOT EXISTS public.work_templates (
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (btrim(name) <> ''),
  category_id TEXT,
  -- [{ "worksOfId": "...", "items": [{ "masterItemId": "...", "defaultMaterialId": "..." | null, "defaultQty": 0 }] }]
  sections JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sections) = 'array'),
  default_profit_percentage NUMERIC(7,3),
  is_active BOOLEAN NOT NULL DEFAULT true,
  order_index INTEGER NOT NULL DEFAULT 0,
  -- Bumped by the client whenever the structure (sections, items, defaults) changes, so an estimate built
  -- from an older version can offer to pull the change in.
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_work_templates_tenant_order ON public.work_templates (tenant_id, order_index, id);

REVOKE ALL ON TABLE public.work_templates FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.work_templates TO shams_app;

ALTER TABLE public.work_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_templates FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_work_templates ON public.work_templates;
CREATE POLICY tenant_isolation_work_templates
  ON public.work_templates
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

-- Estimates remember the template they came from, which version of it, and their own section list.
-- All optional: estimates without a template keep today's behaviour (every company section).
ALTER TABLE public.estimates ADD COLUMN IF NOT EXISTS template_id TEXT;
ALTER TABLE public.estimates ADD COLUMN IF NOT EXISTS template_version INTEGER;
ALTER TABLE public.estimates ADD COLUMN IF NOT EXISTS section_ids JSONB;
