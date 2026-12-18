/** Which public page the header sits on, so its own link is marked and section links stay on-page. */
export type LandingHeaderPage = 'landing' | 'customers' | 'requests' | 'legal';

const SECTION_LINKS = [
  { id: 'features', label: 'المزايا' },
  { id: 'industries', label: 'القطاعات' },
  { id: 'pricing', label: 'الأسعار' },
  { id: 'faq', label: 'الأسئلة الشائعة' },
] as const;

const PAGE_LINKS = [
  { page: 'customers', href: '?page=customers', label: 'عملاؤنا' },
  { page: 'requests', href: '?page=requests', label: 'طلبات شراء' },
] as const;

/** `?mode=landing` keeps returning users (who would otherwise get the login form) on the landing page. */
export const LANDING_HREF = '?mode=landing';

/** Links shared by the landing page and the public pages (`?page=customers`, `?page=requests`, legal pages). */
export function landingNavLinks(current: LandingHeaderPage) {
  const onLanding = current === 'landing';
  return [
    ...SECTION_LINKS.map((s) => ({
      key: s.id,
      href: onLanding ? `#${s.id}` : `${LANDING_HREF}#${s.id}`,
      label: s.label,
      active: false,
    })),
    ...PAGE_LINKS.map((p) => ({ key: p.page, href: p.href, label: p.label, active: p.page === current })),
  ];
}
