-- ============================================================================
-- Duha - Migration 050: Project budget on open work orders
-- - budget: what the company means to spend on the job; NULL when none was set. Compared with the total spent on
--   the order's screen only: it is not printed, and does not change the order's value or its invoice.
-- - Cost lines (lines JSONB) now carry "unit" as well. Lines saved before have none and read as «بند».
-- ============================================================================

ALTER TABLE public.open_work_orders ADD COLUMN IF NOT EXISTS budget NUMERIC(14, 3);

ALTER TABLE public.open_work_orders DROP CONSTRAINT IF EXISTS chk_owo_budget;
ALTER TABLE public.open_work_orders ADD CONSTRAINT chk_owo_budget CHECK (budget IS NULL OR budget >= 0);
