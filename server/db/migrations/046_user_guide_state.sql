-- ============================================================================
-- Duha - Migration 046: What each user has seen of the first-use guide
-- - users.guide_state holds the welcome and the page guides a user finished or
--   skipped, e.g. {"seen": ["welcome", "estimates"], "auto": true}, so the guide
--   does not repeat on another device. Everyone starts empty: users who already
--   work in the system see it once too.
-- - Kept out of users.data for the same reason as nav_preferences (037): the user
--   form saves that whole object.
-- ============================================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS guide_state JSONB NOT NULL DEFAULT '{}'::jsonb;
