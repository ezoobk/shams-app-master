-- ============================================================================
-- Shams SaaS - Migration 011: Tenant-Isolated WhatsApp & SMS Notifications (T4.2)
-- - Upgrades `plans.features` idempotently so `pro` & `enterprise` include
--   `"notifications"` while `starter` stays cleanly gated without it.
-- - Creates `notification_settings`, `notification_templates`, and
--   `notification_logs` with strict ENABLE & FORCE ROW LEVEL SECURITY.
-- - Adds partial unique index `(tenant_id, dedup_key) WHERE dedup_key IS NOT NULL`
--   on `notification_logs` to prevent duplicate dispatches on retries or edits.
-- ============================================================================

UPDATE public.plans
SET features = features || '["notifications"]'::jsonb,
    updated_at = NOW()
WHERE code IN ('pro', 'enterprise')
  AND NOT (features @> '["notifications"]'::jsonb);

UPDATE public.plans
SET features = COALESCE(
      (
        SELECT jsonb_agg(elem)
        FROM jsonb_array_elements(features) AS elem
        WHERE elem #>> '{}' <> 'notifications'
      ),
      '[]'::jsonb
    ),
    updated_at = NOW()
WHERE code = 'starter'
  AND (features @> '["notifications"]'::jsonb);

CREATE TABLE IF NOT EXISTS public.notification_settings (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  default_channel TEXT NOT NULL DEFAULT 'whatsapp'
    CHECK (default_channel IN ('whatsapp', 'sms')),
  provider_type TEXT NOT NULL DEFAULT 'mock'
    CHECK (provider_type IN ('mock', 'whatsapp_cloud', 'sms_http')),
  whatsapp_phone_number_id TEXT,
  sms_gateway_url TEXT,
  sms_sender_id TEXT,
  default_admin_phone TEXT,
  encrypted_api_token TEXT,
  token_last4 TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notification_settings TO shams_app;

ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_settings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_notification_settings ON public.notification_settings;
CREATE POLICY tenant_isolation_notification_settings
  ON public.notification_settings
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

CREATE TABLE IF NOT EXISTS public.notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('invoice_created', 'subscription_activated', 'subscription_expiry', 'voucher_disbursement')),
  channel TEXT NOT NULL DEFAULT 'whatsapp'
    CHECK (channel IN ('whatsapp', 'sms')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  body_template TEXT NOT NULL,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, event_type)
);

CREATE INDEX IF NOT EXISTS idx_notification_templates_tenant
  ON public.notification_templates (tenant_id, event_type);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notification_templates TO shams_app;

ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_notification_templates ON public.notification_templates;
CREATE POLICY tenant_isolation_notification_templates
  ON public.notification_templates
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

CREATE TABLE IF NOT EXISTS public.notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  template_id UUID REFERENCES public.notification_templates(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('invoice_created', 'subscription_activated', 'subscription_expiry', 'voucher_disbursement', 'manual_test')),
  channel TEXT NOT NULL
    CHECK (channel IN ('whatsapp', 'sms')),
  provider_type TEXT NOT NULL
    CHECK (provider_type IN ('mock', 'whatsapp_cloud', 'sms_http')),
  recipient_phone TEXT NOT NULL,
  rendered_message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'failed')),
  provider_message_id TEXT,
  dedup_key TEXT,
  error_message TEXT,
  attempts INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notification_logs_tenant_dedup
  ON public.notification_logs (tenant_id, dedup_key)
  WHERE dedup_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notification_logs_tenant_created
  ON public.notification_logs (tenant_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notification_logs TO shams_app;

ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_notification_logs ON public.notification_logs;
CREATE POLICY tenant_isolation_notification_logs
  ON public.notification_logs
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );
