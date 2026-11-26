-- ============================================================================
-- Shams SaaS - Migration 008: Local ZKTeco Agent Devices & Cloud Ingestion (T2C.1)
-- - Creates `agent_devices` with ENABLE & FORCE ROW LEVEL SECURITY (`tenant_isolation_agent_devices`).
-- - Adds SECURITY DEFINER `auth_lookup_agent_device_by_key_hash` strictly for active devices.
-- - Adds `device_id` on `hr_attendance_logs` + partial unique index `uq_hr_attendance_agent_dedup`
--   enforcing database-level batch idempotency without affecting legacy SQLite records.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.agent_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  serial_number TEXT,
  device_ip TEXT,
  api_key_hash TEXT NOT NULL UNIQUE,
  api_key_prefix TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  last_heartbeat_at TIMESTAMPTZ,
  last_sync_at TIMESTAMPTZ,
  last_sync_count INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_devices_tenant_status
  ON public.agent_devices (tenant_id, status, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agent_devices TO shams_app;

ALTER TABLE public.agent_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_devices FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_agent_devices ON public.agent_devices;
CREATE POLICY tenant_isolation_agent_devices ON public.agent_devices
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

-- Security-hardened lookup strictly returning active devices only
CREATE OR REPLACE FUNCTION public.auth_lookup_agent_device_by_key_hash(
  p_key_hash TEXT
)
RETURNS TABLE (
  device_id UUID,
  tenant_id UUID,
  tenant_status TEXT,
  device_name TEXT,
  status TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT d.id AS device_id,
         d.tenant_id,
         t.status AS tenant_status,
         d.name AS device_name,
         d.status
  FROM public.agent_devices d
  JOIN public.tenants t ON t.id = d.tenant_id
  WHERE d.api_key_hash = lower(btrim(COALESCE(p_key_hash, '')))
    AND d.status = 'active'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.auth_lookup_agent_device_by_key_hash(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_lookup_agent_device_by_key_hash(TEXT) TO shams_app;

-- Idempotent device attribution & deduplication partial unique index on attendance punches
ALTER TABLE public.hr_attendance_logs
  ADD COLUMN IF NOT EXISTS device_id UUID REFERENCES public.agent_devices(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_attendance_agent_dedup
  ON public.hr_attendance_logs (tenant_id, device_id, user_id, check_time)
  WHERE device_id IS NOT NULL;
