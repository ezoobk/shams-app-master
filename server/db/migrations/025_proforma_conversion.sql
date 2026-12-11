-- Proforma → final conversion links (see src/views/Invoices/InvoiceEditor/utils/proformaConversion.ts).
-- source_proforma_id: on a final invoice, the proforma it was converted from.
-- converted_to: on a proforma, the final invoices created from it (a proforma may be converted in parts;
--               each line tracks its own `convertedQty` inside `items`).
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS source_proforma_id TEXT;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS converted_to JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS source_proforma_id TEXT;
ALTER TABLE public.deleted_invoices ADD COLUMN IF NOT EXISTS converted_to JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_invoices_tenant_source_proforma
  ON public.invoices (tenant_id, source_proforma_id) WHERE source_proforma_id IS NOT NULL;
