-- ============================================================================
-- Duha - Migration 036: Public purchase requests (طلبات الشراء العامة)
-- - A company posts what it wants to buy; it shows at once on the public «طلبات شراء» page.
-- - Suppliers answer with direct contact or an offer form that lands in the company's system.
-- - Visible publicly only while: status = 'open', not frozen by the platform, deadline not passed
--   (Libya date), and the company is active or on trial.
-- - Contact fields are kept apart from the request's public fields so that later supplier
--   accounts can be shown more detail without contact data, with no rebuild.
-- - Public reads and offer submits go only through SECURITY DEFINER functions below.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.public_purchase_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  item TEXT NOT NULL,
  quantity NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  deadline DATE NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  -- Contact (shown to visitors now; may later be limited to signed-in suppliers)
  contact_name TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  contact_whatsapp TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  -- open | frozen (hidden by the company) | awarded | closed (deadline passed)
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'frozen', 'awarded', 'closed')),
  admin_frozen BOOLEAN NOT NULL DEFAULT FALSE,
  admin_freeze_reason TEXT NOT NULL DEFAULT '',
  admin_frozen_at TIMESTAMPTZ,
  awarded_offer_id UUID,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  CONSTRAINT chk_ppr_lengths CHECK (
    char_length(item) BETWEEN 2 AND 160 AND char_length(unit) <= 30 AND char_length(city) <= 80
    AND char_length(note) <= 1000 AND char_length(contact_name) <= 80 AND char_length(contact_phone) <= 40
    AND char_length(contact_whatsapp) <= 40 AND char_length(contact_email) <= 120
    AND char_length(admin_freeze_reason) <= 300
  )
);

CREATE INDEX IF NOT EXISTS idx_ppr_tenant ON public.public_purchase_requests (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ppr_public ON public.public_purchase_requests (deadline)
  WHERE status = 'open' AND admin_frozen = FALSE;

CREATE TABLE IF NOT EXISTS public.public_purchase_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  request_id UUID NOT NULL REFERENCES public.public_purchase_requests(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  supplier_company TEXT NOT NULL DEFAULT '',
  supplier_phone TEXT NOT NULL,
  price NUMERIC(14, 3) CHECK (price IS NULL OR price >= 0),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'rejected')),
  seen_at TIMESTAMPTZ,
  decided_at TIMESTAMPTZ,
  -- For later supplier accounts (no account system yet)
  supplier_account_id UUID,
  -- Hash of the sender's network address, only for rate limits; never shown
  source_hash TEXT NOT NULL DEFAULT '',
  phone_key TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_ppo_lengths CHECK (
    char_length(supplier_name) BETWEEN 2 AND 80 AND char_length(supplier_company) <= 120
    AND char_length(supplier_phone) BETWEEN 6 AND 40 AND char_length(note) <= 1000
  )
);

CREATE INDEX IF NOT EXISTS idx_ppo_request ON public.public_purchase_offers (request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ppo_tenant_new ON public.public_purchase_offers (tenant_id) WHERE seen_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_ppo_phone ON public.public_purchase_offers (phone_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ppo_source ON public.public_purchase_offers (source_hash, created_at DESC);

ALTER TABLE public.public_purchase_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_purchase_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.public_purchase_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_purchase_offers FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_public_purchase_requests ON public.public_purchase_requests;
CREATE POLICY tenant_isolation_public_purchase_requests ON public.public_purchase_requests
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

DROP POLICY IF EXISTS tenant_isolation_public_purchase_offers ON public.public_purchase_offers;
CREATE POLICY tenant_isolation_public_purchase_offers ON public.public_purchase_offers
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_purchase_requests TO shams_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_purchase_offers TO shams_app;

-- Libya's calendar date, used for deadlines everywhere.
CREATE OR REPLACE FUNCTION public.ppr_today()
RETURNS DATE
LANGUAGE sql
STABLE
AS $$ SELECT (NOW() AT TIME ZONE 'Africa/Tripoli')::date $$;

GRANT EXECUTE ON FUNCTION public.ppr_today() TO shams_app;

-- Public list: only requests a visitor may see. The company name is given only when the company
-- shows its «عملاؤنا» card; otherwise the page uses a generic label.
CREATE OR REPLACE FUNCTION public_list_purchase_requests()
RETURNS TABLE (
  id UUID, item TEXT, quantity NUMERIC, unit TEXT, city TEXT, deadline DATE, note TEXT,
  created_at TIMESTAMPTZ, company_name TEXT, company_slug TEXT, company_industry TEXT,
  contact_name TEXT, contact_phone TEXT, contact_whatsapp TEXT, contact_email TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT r.id, r.item, r.quantity, r.unit, r.city, r.deadline, r.note, r.created_at,
         CASE WHEN p.is_listed THEN COALESCE(NULLIF(btrim(p.display_name), ''), t.name) END,
         CASE WHEN p.is_listed THEN t.slug END,
         CASE WHEN p.is_listed THEN NULLIF(btrim(p.industry), '') END,
         r.contact_name, r.contact_phone, r.contact_whatsapp, r.contact_email
  FROM public.public_purchase_requests r
  JOIN public.tenants t ON t.id = r.tenant_id
  LEFT JOIN public.tenant_public_profiles p ON p.tenant_id = r.tenant_id
  WHERE r.status = 'open' AND r.admin_frozen = FALSE AND r.deadline >= public.ppr_today()
    AND t.status IN ('active', 'trial')
  ORDER BY r.created_at DESC
  LIMIT 500;
$$;

REVOKE ALL ON FUNCTION public_list_purchase_requests() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_list_purchase_requests() TO shams_app;

-- Public offer submit. Checks the request is visible, applies per-phone and per-sender limits,
-- and stores the offer under the request's company. Errors are raised as 'PPR_*' codes.
CREATE OR REPLACE FUNCTION public_submit_purchase_offer(
  p_request_id UUID, p_name TEXT, p_company TEXT, p_phone TEXT, p_price NUMERIC, p_note TEXT, p_source_hash TEXT
)
RETURNS UUID
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tenant UUID;
  v_phone_key TEXT := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
  v_id UUID;
BEGIN
  SELECT r.tenant_id INTO v_tenant
  FROM public.public_purchase_requests r
  JOIN public.tenants t ON t.id = r.tenant_id
  WHERE r.id = p_request_id AND r.status = 'open' AND r.admin_frozen = FALSE
    AND r.deadline >= public.ppr_today() AND t.status IN ('active', 'trial')
  FOR SHARE OF r;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'PPR_NOT_OPEN';
  END IF;
  IF char_length(v_phone_key) < 6 THEN
    RAISE EXCEPTION 'PPR_BAD_PHONE';
  END IF;
  IF (SELECT COUNT(*) FROM public.public_purchase_offers o
      WHERE o.request_id = p_request_id AND o.phone_key = v_phone_key) >= 3 THEN
    RAISE EXCEPTION 'PPR_PHONE_LIMIT_REQUEST';
  END IF;
  IF (SELECT COUNT(*) FROM public.public_purchase_offers o
      WHERE o.phone_key = v_phone_key AND o.created_at > NOW() - INTERVAL '1 day') >= 20 THEN
    RAISE EXCEPTION 'PPR_PHONE_LIMIT_DAY';
  END IF;
  IF COALESCE(p_source_hash, '') <> '' AND (SELECT COUNT(*) FROM public.public_purchase_offers o
      WHERE o.source_hash = p_source_hash AND o.created_at > NOW() - INTERVAL '1 hour') >= 15 THEN
    RAISE EXCEPTION 'PPR_SOURCE_LIMIT';
  END IF;

  INSERT INTO public.public_purchase_offers
    (tenant_id, request_id, supplier_name, supplier_company, supplier_phone, price, note, source_hash, phone_key)
  VALUES (v_tenant, p_request_id, btrim(p_name), btrim(COALESCE(p_company, '')), btrim(p_phone), p_price,
          btrim(COALESCE(p_note, '')), COALESCE(p_source_hash, ''), v_phone_key)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public_submit_purchase_offer(UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_submit_purchase_offer(UUID, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT) TO shams_app;
