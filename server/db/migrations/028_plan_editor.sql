-- Plan editor for the platform owner: prices, quotas and modules are editable from the super admin
-- panel. Everyone may still read the catalog, only a super admin transaction may change it, and plan
-- codes can be neither added nor removed (subscriptions, vouchers and receipts refer to them).
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS plans_read_all ON public.plans;
CREATE POLICY plans_read_all ON public.plans FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS plans_super_admin_update ON public.plans;
CREATE POLICY plans_super_admin_update ON public.plans FOR UPDATE
  USING (current_setting('app.is_super_admin', true) = 'true')
  WITH CHECK (current_setting('app.is_super_admin', true) = 'true');

GRANT UPDATE (
  name_ar, name_en, price_monthly, price_quarterly, price_semiannual, price_yearly,
  max_users, max_devices, max_employees, max_storage_mb, features, updated_at
) ON public.plans TO shams_app;
