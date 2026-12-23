-- New companies get a two-month free trial on Enterprise, the plan that includes every module
-- (it was 14 days on Pro). Existing companies, their plans and their dates are unchanged.
-- The latest public_register_tenant body is patched in place (grants are kept by CREATE OR REPLACE);
-- the migration fails loudly when the function no longer matches.
DO $$
DECLARE
  def TEXT;
  step TEXT[];
  patched TEXT;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO STRICT def
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'public_register_tenant'
    AND position('p_industry' IN pg_get_function_arguments(p.oid)) > 0;

  -- A database first migrated from a Windows checkout stored the body with CRLF line ends.
  patched := replace(def, E'\r\n', E'\n');

  FOREACH step SLICE 1 IN ARRAY ARRAY[
    ['p_trial_days integer DEFAULT 14', 'p_trial_days integer DEFAULT NULL::integer'],
    -- Two calendar months from today unless the caller asks for a number of days.
    ['GREATEST(1, LEAST(COALESCE(p_trial_days, 14), 60))',
     'GREATEST(1, LEAST(COALESCE(p_trial_days, (CURRENT_DATE + INTERVAL ''2 months'')::date - CURRENT_DATE), 62))'],
    -- 1000 stands for «unlimited» in tenants.max_users, as everywhere else.
    ['VALUES (v_company, v_slug, ''pro'', ''trial'', NOW() + make_interval(days => v_trial_days), COALESCE((SELECT p.max_users FROM public.plans p WHERE p.code = ''pro''), 10), v_settings, FALSE)',
     'VALUES (v_company, v_slug, ''enterprise'', ''trial'', NOW() + make_interval(days => v_trial_days), COALESCE((SELECT p.max_users FROM public.plans p WHERE p.code = ''enterprise''), 1000), v_settings, FALSE)'],
    ['VALUES (v_tenant_id, ''pro'', ''trial'', ''monthly''', 'VALUES (v_tenant_id, ''enterprise'', ''trial'', ''monthly'''],
    ['v_slug, ''pro''::TEXT, ''trial''::TEXT', 'v_slug, ''enterprise''::TEXT, ''trial''::TEXT']
  ] LOOP
    IF position(step[1] IN patched) = 0 THEN
      RAISE EXCEPTION 'Migration 043: public_register_tenant no longer matches the expected body: %', step[1];
    END IF;
    patched := replace(patched, step[1], step[2]);
  END LOOP;

  IF position('''pro''' IN patched) > 0 THEN
    RAISE EXCEPTION 'Migration 043: public_register_tenant still refers to the Pro plan';
  END IF;
  EXECUTE patched;
END $$;
