-- ============================================================================
-- Duha - Migration 045: Technicians' production invoices on an open work order
-- - open_work_order_id: the open work order a production invoice (type إنتاجية) was made for. The invoice stays
--   outside the order's cost lines, percentage and customer invoice.
-- - Kept on deleted_invoices too, so an archived invoice still names its order.
-- ============================================================================

ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS open_work_order_id TEXT;
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS open_work_order_id TEXT;

CREATE INDEX IF NOT EXISTS idx_invoices_tenant_open_work_order
  ON public.invoices (tenant_id, open_work_order_id) WHERE open_work_order_id IS NOT NULL;
