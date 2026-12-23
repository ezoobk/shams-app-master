-- ============================================================================
-- Duha - Migration 042: Work templates are removed as a module
-- - Sections (works_of) are now managed next to estimates, and an estimate keeps
--   its own section list (estimates.section_ids) without any template. Reuse is
--   done by copying a previous estimate.
-- - The 'work_templates' feature key leaves every plan and every company override.
-- - Nothing is dropped: the work_templates table and estimates.template_id /
--   template_version stay as history (the app no longer reads or writes them).
-- ============================================================================

UPDATE public.plans p
SET features = COALESCE(
      (SELECT jsonb_agg(f) FROM jsonb_array_elements_text(p.features) AS f WHERE f <> 'work_templates'),
      '[]'::jsonb
    ),
    updated_at = NOW()
WHERE p.features ? 'work_templates';

UPDATE public.subscriptions s
SET feature_overrides = jsonb_build_object(
      'add', COALESCE(
        (SELECT jsonb_agg(f) FROM jsonb_array_elements_text(COALESCE(s.feature_overrides->'add', '[]'::jsonb)) AS f
         WHERE f <> 'work_templates'),
        '[]'::jsonb),
      'remove', COALESCE(
        (SELECT jsonb_agg(f) FROM jsonb_array_elements_text(COALESCE(s.feature_overrides->'remove', '[]'::jsonb)) AS f
         WHERE f <> 'work_templates'),
        '[]'::jsonb)
    ),
    updated_at = NOW()
WHERE (s.feature_overrides->'add') ? 'work_templates'
   OR (s.feature_overrides->'remove') ? 'work_templates';
