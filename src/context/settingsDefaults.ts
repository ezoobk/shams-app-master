import type { AppSettings } from '../types';

/** Neutral defaults for a tenant whose `shams_appSettings` store object has never been saved. */
export const EMPTY_APP_SETTINGS: AppSettings = {
  companyNameAr: '',
  companyNameEn: '',
  address: '',
  cr: '',
  phones: '',
  email: '',
  website: '',
  logoBase64: null,
  outboundLogPath: null,
  printScale: 90,
};

interface TenantNameSource {
  name?: string | null;
  settings?: Record<string, unknown>;
}

/**
 * Fills empty company names from the tenant's registered profile so prints and headers show the
 * tenant's own identity before the admin completes the settings page.
 */
export function resolveAppSettingsWithTenantFallback(
  stored: AppSettings | null | undefined,
  tenant: TenantNameSource | null | undefined
): AppSettings {
  const base: AppSettings = { ...EMPTY_APP_SETTINGS, ...(stored || {}) };
  const tenantName = String(tenant?.name || '').trim();
  const tenantNameEn = String(tenant?.settings?.companyNameEn || '').trim();
  if (!String(base.companyNameAr || '').trim() && tenantName) {
    base.companyNameAr = tenantName;
  }
  if (!String(base.companyNameEn || '').trim() && tenantNameEn) {
    base.companyNameEn = tenantNameEn;
  }
  return base;
}
