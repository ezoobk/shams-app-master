-- Phase 2: per-tenant module entitlements.
-- A tenant's effective features = plans.features + feature_overrides.add - feature_overrides.remove.
-- Shape: {"add": ["hr"], "remove": ["shipping"]}. Managed by super admins only (audited).

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS feature_overrides JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'subscriptions_feature_overrides_object_chk'
  ) THEN
    ALTER TABLE public.subscriptions
      ADD CONSTRAINT subscriptions_feature_overrides_object_chk
      CHECK (jsonb_typeof(feature_overrides) = 'object');
  END IF;
END $$;
