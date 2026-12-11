-- Sell-price tiers per material grade (e.g. [{"name":"عادي","price":120},{"name":"ممتاز","price":160}]).
-- default_price stays the reference/cost price used by estimates; tiers are optional and only offered as
-- choices on invoice lines (see src/config/linePricing.ts).
ALTER TABLE public.master_materials ADD COLUMN IF NOT EXISTS price_tiers JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'master_materials_price_tiers_array_chk') THEN
    ALTER TABLE public.master_materials
      ADD CONSTRAINT master_materials_price_tiers_array_chk CHECK (jsonb_typeof(price_tiers) = 'array');
  END IF;
END $$;
