-- ============================================================================
-- Duha - Migration 038: Modules that used to ride on others get their own key
-- - pos and sales_returns (were part of invoices), public_requests (purchases),
--   work_templates (estimates), composite_materials and showcase (every plan).
-- - attendance: sold alone or as part of full HR. The API treats hr as including
--   attendance, so plans with hr need no change here.
-- - Nobody loses anything: every plan and every company override that had the
--   parent module gets the new key too. Narrowing a plan is done afterwards in the
--   plan editor, which can keep the module for current subscribers.
-- - public_list_showcase_profiles() lists only companies whose plan includes
--   showcase (through tenant_has_feature()).
-- ============================================================================

-- 1) Plans: copy each new key onto the plans that had its parent.
UPDATE public.plans p
SET features = (
      SELECT jsonb_agg(DISTINCT f)
      FROM (
        SELECT jsonb_array_elements_text(p.features) AS f
        UNION SELECT 'pos' WHERE p.features ? 'invoices'
        UNION SELECT 'sales_returns' WHERE p.features ? 'invoices'
        UNION SELECT 'public_requests' WHERE p.features ? 'purchases'
        UNION SELECT 'work_templates' WHERE p.features ? 'estimates'
        UNION SELECT 'composite_materials'
        UNION SELECT 'showcase'
      ) x
    ),
    updated_at = NOW()
WHERE NOT (p.features ?& ARRAY['showcase', 'composite_materials']);

-- 2) Company overrides: an added or removed parent carries its new children along.
CREATE OR REPLACE FUNCTION pg_temp.expand_feature_list(list JSONB)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(jsonb_agg(DISTINCT f), '[]'::jsonb)
  FROM (
    SELECT jsonb_array_elements_text(COALESCE(list, '[]'::jsonb)) AS f
    UNION SELECT 'pos' WHERE list ? 'invoices'
    UNION SELECT 'sales_returns' WHERE list ? 'invoices'
    UNION SELECT 'public_requests' WHERE list ? 'purchases'
    UNION SELECT 'work_templates' WHERE list ? 'estimates'
  ) x;
$$;

UPDATE public.subscriptions s
SET feature_overrides = jsonb_build_object(
      'add', pg_temp.expand_feature_list(s.feature_overrides->'add'),
      'remove', pg_temp.expand_feature_list(s.feature_overrides->'remove')
    ),
    updated_at = NOW()
WHERE (s.feature_overrides->'add') ?| ARRAY['invoices', 'purchases', 'estimates']
   OR (s.feature_overrides->'remove') ?| ARRAY['invoices', 'purchases', 'estimates'];

-- 3) One place in SQL that knows a company's effective modules (plan + overrides, hr ⇒ attendance).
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

-- 4) «عملاؤنا» lists only companies whose plan includes it.
CREATE OR REPLACE FUNCTION public_list_showcase_profiles()
RETURNS TABLE (
  slug TEXT, display_name TEXT, tagline TEXT, about TEXT, industry TEXT, city TEXT,
  phone TEXT, whatsapp TEXT, email TEXT, website TEXT, show_logo BOOLEAN, listed_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.slug, COALESCE(NULLIF(btrim(p.display_name), ''), t.name), p.tagline, p.about, p.industry, p.city,
         p.phone, p.whatsapp, p.email, p.website, p.show_logo, p.listed_at
  FROM public.tenant_public_profiles p
  JOIN public.tenants t ON t.id = p.tenant_id
  WHERE p.is_listed = TRUE AND t.status IN ('active', 'trial')
    AND public.tenant_has_feature(t.id, 'showcase')
  ORDER BY p.listed_at DESC NULLS LAST
  LIMIT 500;
$$;

REVOKE ALL ON FUNCTION public_list_showcase_profiles() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_list_showcase_profiles() TO shams_app;
