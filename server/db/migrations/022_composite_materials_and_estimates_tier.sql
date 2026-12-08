-- 1) Composite materials (kits): a material built from other materials, available on every plan.
--    kind: 'simple' (plain material), 'kit' (cost = sum of components ÷ yield_qty, exploded on use),
--    'semi' (reserved for the inventory release: produced ahead and stocked).
--    components: [{"materialId": "<master_materials.id>", "qty": <number>}]
--    default_price of a kit is server-maintained (rolled up from its components after every save).
ALTER TABLE public.master_materials ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'simple';
ALTER TABLE public.master_materials ADD COLUMN IF NOT EXISTS components JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.master_materials ADD COLUMN IF NOT EXISTS yield_qty NUMERIC(14,3) NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'master_materials_kind_chk') THEN
    ALTER TABLE public.master_materials
      ADD CONSTRAINT master_materials_kind_chk CHECK (kind IN ('simple', 'kit', 'semi'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'master_materials_components_array_chk') THEN
    ALTER TABLE public.master_materials
      ADD CONSTRAINT master_materials_components_array_chk CHECK (jsonb_typeof(components) = 'array');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'master_materials_yield_positive_chk') THEN
    ALTER TABLE public.master_materials
      ADD CONSTRAINT master_materials_yield_positive_chk CHECK (yield_qty > 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_master_materials_tenant_kind ON public.master_materials (tenant_id, kind)
  WHERE kind <> 'simple';

-- 2) Detailed cost estimates move up to Pro and Enterprise. Companies already on Starter keep them
--    through a per-tenant override, so nobody loses a module they were using.

-- 2a) Legacy Starter tenants without a subscription row (features came from tenants.plan): give them a
--     row that mirrors the fallback the API used, so the override below has somewhere to live.
INSERT INTO public.subscriptions (tenant_id, plan_code, status, billing_cycle, trial_ends_at,
                                  current_period_start, current_period_end)
SELECT t.id, 'starter', t.status, 'monthly', t.trial_ends_at, t.created_at, t.trial_ends_at
FROM public.tenants t
WHERE COALESCE(NULLIF(t.plan, ''), 'starter') = 'starter'
  AND NOT EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.tenant_id = t.id)
  AND EXISTS (SELECT 1 FROM public.plans p WHERE p.code = 'starter' AND p.features @> '["estimates"]'::jsonb);

-- 2b) Existing Starter subscriptions keep estimates (unless a super admin explicitly removed it).
UPDATE public.subscriptions s
SET feature_overrides = jsonb_set(
      COALESCE(s.feature_overrides, '{}'::jsonb),
      '{add}',
      COALESCE(s.feature_overrides->'add', '[]'::jsonb) || '["estimates"]'::jsonb
    ),
    updated_at = NOW()
WHERE s.plan_code = 'starter'
  AND EXISTS (SELECT 1 FROM public.plans p WHERE p.code = 'starter' AND p.features @> '["estimates"]'::jsonb)
  AND NOT (COALESCE(s.feature_overrides->'add', '[]'::jsonb) @> '["estimates"]'::jsonb)
  AND NOT (COALESCE(s.feature_overrides->'remove', '[]'::jsonb) @> '["estimates"]'::jsonb);

-- 2c) Starter no longer includes estimates for new companies.
UPDATE public.plans
SET features = features - 'estimates'
WHERE code = 'starter' AND features @> '["estimates"]'::jsonb;
