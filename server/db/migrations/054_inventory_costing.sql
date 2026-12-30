-- ============================================================================
-- Duha - Migration 054: Inventory costing (stage 2)
-- - master_materials.alt_units: other units a material is bought or sold in,
--   [{unit, factor}], one of them being `factor` of the material's own unit.
-- - purchase_invoices.extra_costs: transport, customs… paid to someone else but part of
--   what the materials cost, [{id, name, amount}]. Never part of the supplier's debt.
-- - purchase_invoices.returns: what went back to the supplier, [{id, date, by, reason,
--   amount, lines}]. Written by the return endpoint only.
-- Lines keep their own flags in their JSON (toCost, returnedQty, materialId of an open
-- work order line). Everything starts empty, so nothing changes for existing documents.
-- Plan: docs/design/inventory.md
-- ============================================================================

ALTER TABLE public.master_materials ADD COLUMN IF NOT EXISTS alt_units JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS extra_costs JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.purchase_invoices ADD COLUMN IF NOT EXISTS returns JSONB NOT NULL DEFAULT '[]'::jsonb;
