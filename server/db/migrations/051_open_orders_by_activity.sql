-- ============================================================================
-- Duha - Migration 051: Starter opens open work orders for contracting companies only
-- - New module key contracting_work_orders: in a company whose activity
--   (tenants.settings.industry, chosen at registration, changed by the platform
--   owner) is contracting it opens work_orders; in any other company it opens nothing.
-- - Starter carries it instead of work_orders, at the same price.
-- - Nobody loses anything: companies on Starter today keep work_orders as an
--   addition of their own, unless the platform owner had switched it off for them.
-- ============================================================================

INSERT INTO public.subscriptions (
  tenant_id, plan_code, status, billing_cycle, trial_ends_at, current_period_start, current_period_end
)
SELECT t.id, 'starter', t.status, 'monthly', t.trial_ends_at, t.created_at, t.trial_ends_at
FROM public.tenants t
WHERE COALESCE(NULLIF(t.plan, ''), 'starter') = 'starter'
  AND NOT EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.tenant_id = t.id);

UPDATE public.subscriptions s
SET feature_overrides = jsonb_build_object(
      'add', COALESCE(s.feature_overrides->'add', '[]'::jsonb) || '["work_orders"]'::jsonb,
      'remove', COALESCE(s.feature_overrides->'remove', '[]'::jsonb)
    ),
    updated_at = NOW()
WHERE s.plan_code = 'starter'
  AND EXISTS (SELECT 1 FROM public.plans p WHERE p.code = 'starter' AND p.features ? 'work_orders')
  AND NOT COALESCE(s.feature_overrides->'add', '[]'::jsonb) ? 'work_orders'
  AND NOT COALESCE(s.feature_overrides->'remove', '[]'::jsonb) ? 'work_orders';

UPDATE public.plans
SET features = (features - 'work_orders' - 'contracting_work_orders') || '["contracting_work_orders"]'::jsonb,
    updated_at = NOW()
WHERE code = 'starter';

-- The one place in SQL that knows a company's effective modules (as applyFeatureOverrides in the app).
CREATE OR REPLACE FUNCTION public.tenant_has_feature(p_tenant_id UUID, p_feature TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((
    SELECT CASE
      WHEN COALESCE(s.feature_overrides->'remove', '[]'::jsonb) ? p_feature AND p_feature <> 'core' THEN FALSE
      WHEN COALESCE(s.feature_overrides->'add', '[]'::jsonb) ? p_feature THEN TRUE
      WHEN p.features ? p_feature THEN TRUE
      WHEN p_feature = 'attendance' THEN
        (COALESCE(s.feature_overrides->'add', '[]'::jsonb) ? 'hr' OR p.features ? 'hr')
        AND NOT COALESCE(s.feature_overrides->'remove', '[]'::jsonb) ? 'hr'
      WHEN p_feature = 'work_orders' THEN
        t.settings->>'industry' = 'contracting'
        AND (COALESCE(s.feature_overrides->'add', '[]'::jsonb) ? 'contracting_work_orders'
             OR p.features ? 'contracting_work_orders')
      ELSE FALSE
    END
    FROM public.tenants t
    LEFT JOIN public.subscriptions s ON s.tenant_id = t.id
    JOIN public.plans p ON p.code = COALESCE(s.plan_code, NULLIF(t.plan, ''), 'starter')
    WHERE t.id = p_tenant_id
  ), FALSE);
$$;

REVOKE ALL ON FUNCTION public.tenant_has_feature(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tenant_has_feature(UUID, TEXT) TO shams_app;
