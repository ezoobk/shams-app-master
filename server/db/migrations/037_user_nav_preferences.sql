-- ============================================================================
-- Duha - Migration 037: Each user's own sidebar choices
-- - users.nav_preferences holds the menu tabs a user chose to hide, e.g.
--   {"hidden": ["hr", "reports"]}. It only hides; what a user may open is still
--   decided by permissions and the company's plan.
-- - Kept out of users.data on purpose: the user form saves that whole object,
--   so an admin editing a user would wipe the user's choices.
-- ============================================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS nav_preferences JSONB NOT NULL DEFAULT '{}'::jsonb;
