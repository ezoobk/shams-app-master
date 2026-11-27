-- ============================================================================
-- Shams SaaS - Migration 010: Tenant-Isolated Background Jobs Ledger (T4.1)
-- - Creates `background_jobs` with strict ENABLE & FORCE ROW LEVEL SECURITY.
-- - Stores job metadata, status (`queued|processing|completed|failed`), progress,
--   export storage key (`tenants/{tenantId}/exports/{jobId}.{ext}`), and safe
--   sanitized error messages without ever storing raw stack traces or Base64.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.background_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  requested_by_user_id TEXT NOT NULL,
  job_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  progress INT NOT NULL DEFAULT 0
    CHECK (progress >= 0 AND progress <= 100),
  params JSONB NOT NULL DEFAULT '{}'::jsonb,
  result_storage_key TEXT,
  result_filename TEXT,
  result_mime_type TEXT,
  error_message TEXT,
  attempts INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_background_jobs_tenant_created
  ON public.background_jobs (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_background_jobs_tenant_status
  ON public.background_jobs (tenant_id, status);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.background_jobs TO shams_app;

ALTER TABLE public.background_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.background_jobs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_background_jobs ON public.background_jobs;
CREATE POLICY tenant_isolation_background_jobs
  ON public.background_jobs
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );
