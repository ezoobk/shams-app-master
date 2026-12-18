-- ============================================================================
-- Duha - Migration 035: Companies' public profiles for the «عملاؤنا» page
-- - One optional profile per company, hidden until the company lists it
--   (is_listed = FALSE by default). Only the fields it fills in are shown.
-- - Forced RLS like every tenant table: a company reads and edits only its own.
-- - public_list_showcase_profiles(): the public page's only read path, returning
--   listed profiles of companies that are active or on trial, nothing else.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.tenant_public_profiles (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  is_listed BOOLEAN NOT NULL DEFAULT FALSE,
  display_name TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  about TEXT NOT NULL DEFAULT '',
  industry TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  show_logo BOOLEAN NOT NULL DEFAULT TRUE,
  listed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_public_profile_lengths CHECK (
    char_length(display_name) <= 120 AND char_length(tagline) <= 160 AND char_length(about) <= 800
    AND char_length(industry) <= 80 AND char_length(city) <= 80 AND char_length(phone) <= 40
    AND char_length(whatsapp) <= 40 AND char_length(email) <= 120 AND char_length(website) <= 200
  )
);

CREATE INDEX IF NOT EXISTS idx_tenant_public_profiles_listed
  ON public.tenant_public_profiles (listed_at DESC)
  WHERE is_listed = TRUE;

ALTER TABLE public.tenant_public_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_public_profiles FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_tenant_public_profiles ON public.tenant_public_profiles;
CREATE POLICY tenant_isolation_tenant_public_profiles ON public.tenant_public_profiles
  USING (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  )
  WITH CHECK (
    current_setting('app.is_super_admin', true) = 'true'
    OR tenant_id = NULLIF(current_setting('app.current_tenant', true), '')::uuid
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_public_profiles TO shams_app;

CREATE OR REPLACE FUNCTION public_list_showcase_profiles()
RETURNS TABLE (
  slug TEXT, display_name TEXT, tagline TEXT, about TEXT, industry TEXT, city TEXT,
  phone TEXT, whatsapp TEXT, email TEXT, website TEXT, show_logo BOOLEAN, listed_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT t.slug, COALESCE(NULLIF(btrim(p.display_name), ''), t.name), p.tagline, p.about, p.industry, p.city,
         p.phone, p.whatsapp, p.email, p.website, p.show_logo, p.listed_at
  FROM public.tenant_public_profiles p
  JOIN public.tenants t ON t.id = p.tenant_id
  WHERE p.is_listed = TRUE AND t.status IN ('active', 'trial')
  ORDER BY p.listed_at DESC NULLS LAST
  LIMIT 500;
$$;

REVOKE ALL ON FUNCTION public_list_showcase_profiles() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public_list_showcase_profiles() TO shams_app;
