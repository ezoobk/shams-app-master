-- Each company links its own fingerprint agent from its settings (docs/design/fingerprint-agent.md).
-- `agent_devices` keeps one row per linked agent (the PC program and its key). The fingerprint devices it
-- reads move to their own table, and that table is what the plan's device limit counts.

ALTER TABLE public.agent_devices
  ADD COLUMN IF NOT EXISTS host_name TEXT,
  ADD COLUMN IF NOT EXISTS networks JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS agent_version TEXT;

-- One active agent per company: the latest one stays, older ones lose access.
UPDATE public.agent_devices d
SET status = 'revoked', updated_at = NOW()
WHERE d.status = 'active' AND EXISTS (
  SELECT 1 FROM public.agent_devices n
  WHERE n.tenant_id = d.tenant_id AND n.status = 'active' AND (n.created_at, n.id) > (d.created_at, d.id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_agent_devices_one_active
  ON public.agent_devices (tenant_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.fingerprint_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  ip TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 4370 CHECK (port BETWEEN 1 AND 65535),
  comm_key_enc TEXT,
  serial_number TEXT,
  model TEXT,
  log_count INTEGER,
  last_ok_at TIMESTAMPTZ,
  last_punch_at TIMESTAMPTZ,
  last_error_code TEXT,
  last_error TEXT,
  last_error_at TIMESTAMPTZ,
  -- The last «test» or «pull now» asked from the settings page; the agent runs it on its next check-in.
  command_id UUID,
  command TEXT CHECK (command IN ('test', 'pull')),
  command_requested_at TIMESTAMPTZ,
  command_done_at TIMESTAMPTZ,
  command_ok BOOLEAN,
  command_message TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, ip, port)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fingerprint_devices TO shams_app;
ALTER TABLE public.fingerprint_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fingerprint_devices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_fingerprint_devices ON public.fingerprint_devices;
CREATE POLICY tenant_isolation_fingerprint_devices ON public.fingerprint_devices
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

-- One open code per company; asking for a new code replaces the previous one.
CREATE TABLE IF NOT EXISTS public.agent_pairing_codes (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.agent_pairing_codes TO shams_app;
ALTER TABLE public.agent_pairing_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_pairing_codes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_agent_pairing_codes ON public.agent_pairing_codes;
CREATE POLICY tenant_isolation_agent_pairing_codes ON public.agent_pairing_codes
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

-- The agent has no company until its code is accepted, so the exchange runs here. The code is deleted as it
-- is read (single use under concurrency), the company's previous agent loses access, and the new one is
-- saved. Returns nothing for an unknown, used or expired code.
CREATE OR REPLACE FUNCTION public.public_claim_agent_pairing_code(
  p_code_hash TEXT,
  p_key_hash TEXT,
  p_key_prefix TEXT,
  p_host_name TEXT,
  p_networks JSONB,
  p_agent_version TEXT
)
RETURNS TABLE (agent_id UUID, tenant_id UUID, tenant_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_code public.agent_pairing_codes%ROWTYPE;
  v_agent UUID;
  v_name TEXT;
BEGIN
  PERFORM set_config('app.is_super_admin', 'true', true);

  DELETE FROM public.agent_pairing_codes c
  WHERE c.code_hash = p_code_hash
  RETURNING c.* INTO v_code;

  IF FOUND AND v_code.expires_at > NOW() THEN
    SELECT t.name INTO v_name FROM public.tenants t
    WHERE t.id = v_code.tenant_id AND t.status NOT IN ('suspended', 'cancelled')
    FOR UPDATE;

    IF v_name IS NOT NULL THEN
      UPDATE public.agent_devices d SET status = 'revoked', updated_at = NOW()
      WHERE d.tenant_id = v_code.tenant_id AND d.status = 'active';

      INSERT INTO public.agent_devices (
        tenant_id, name, host_name, networks, agent_version, api_key_hash, api_key_prefix, status,
        created_by, last_heartbeat_at
      )
      VALUES (
        v_code.tenant_id, left(p_host_name, 120), left(p_host_name, 120), COALESCE(p_networks, '[]'::jsonb),
        left(p_agent_version, 40), p_key_hash, p_key_prefix, 'active', v_code.created_by, NULL
      )
      RETURNING id INTO v_agent;
    END IF;
  END IF;

  PERFORM set_config('app.is_super_admin', '', true);
  IF v_agent IS NOT NULL THEN
    RETURN QUERY SELECT v_agent, v_code.tenant_id, v_name;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.public_claim_agent_pairing_code(TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_claim_agent_pairing_code(TEXT, TEXT, TEXT, TEXT, JSONB, TEXT) TO shams_app;
