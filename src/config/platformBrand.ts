/**
 * Neutral platform identity shown to tenants when they have not configured their own
 * company name or logo yet. Change these values to rename the SaaS platform in one place.
 *
 * Tenant-facing screens, prints and notifications must fall back to these values (or to the
 * tenant's own name), never to a specific customer's company name.
 */
export const PLATFORM_NAME_AR = 'منصة إدارة الورش والمصانع';
export const PLATFORM_NAME_EN = 'Workshop & Factory Manager';

/** Short description shown next to the name (titles, login, landing). */
export const PLATFORM_TAGLINE_AR = 'منصة إدارة الورش والمصانع';
export const PLATFORM_TAGLINE_EN = 'Workshop & Factory Management';

/** Generic fallback for a tenant company name on prints when nothing is configured. */
export const FALLBACK_COMPANY_NAME_AR = 'اسم الشركة';
export const FALLBACK_COMPANY_NAME_EN = 'Company Name';
