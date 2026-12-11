-- New companies try the Pro plan during the free trial (estimates, HR, shipping, fingerprint devices),
-- instead of Starter, which hid the modules the landing page advertises. Existing tenants are unchanged.
-- The latest public_register_tenant body is patched in place (grants are kept by CREATE OR REPLACE);
-- the migration fails loudly when the function no longer matches.
DO $$
DECLARE
  def TEXT;
  patched TEXT;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO STRICT def
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'public_register_tenant'
    AND position('p_industry' IN pg_get_function_arguments(p.oid)) > 0;

  patched := def;
  patched := replace(
    patched,
    'VALUES (v_company, v_slug, ''starter'', ''trial'', NOW() + make_interval(days => v_trial_days), 3, v_settings, FALSE)',
    'VALUES (v_company, v_slug, ''pro'', ''trial'', NOW() + make_interval(days => v_trial_days), COALESCE((SELECT p.max_users FROM public.plans p WHERE p.code = ''pro''), 10), v_settings, FALSE)'
  );
  patched := replace(
    patched,
    'VALUES (v_tenant_id, ''starter'', ''trial'', ''monthly''',
    'VALUES (v_tenant_id, ''pro'', ''trial'', ''monthly'''
  );
  patched := replace(
    patched,
    'v_slug, ''starter''::TEXT, ''trial''::TEXT, v_trial_ends_at, 3, FALSE',
    'v_slug, ''pro''::TEXT, ''trial''::TEXT, v_trial_ends_at, (SELECT t.max_users FROM public.tenants t WHERE t.id = v_tenant_id), FALSE'
  );

  IF position('''starter''' IN patched) > 0 OR patched = def THEN
    RAISE EXCEPTION 'Migration 026: public_register_tenant no longer matches the expected body';
  END IF;
  EXECUTE patched;
END $$;
