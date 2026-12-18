/** A company's optional public profile on the «عملاؤنا» page (hidden until the company lists it). */
export interface PublicProfileInput {
  isListed: boolean;
  displayName: string;
  tagline: string;
  about: string;
  industry: string;
  city: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  showLogo: boolean;
}

/** What the public page receives for one listed company: only filled fields. */
export interface ShowcaseCompany {
  slug: string;
  displayName: string;
  tagline?: string;
  about?: string;
  industry?: string;
  city?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  hasLogo: boolean;
}

export const PUBLIC_PROFILE_LIMITS = {
  displayName: 120,
  tagline: 160,
  about: 800,
  industry: 80,
  city: 80,
  phone: 40,
  whatsapp: 40,
  email: 120,
  website: 200,
} as const;

export const EMPTY_PUBLIC_PROFILE: PublicProfileInput = {
  isListed: false,
  displayName: '',
  tagline: '',
  about: '',
  industry: '',
  city: '',
  phone: '',
  whatsapp: '',
  email: '',
  website: '',
  showLogo: true,
};

/** Website as a safe absolute http(s) link, or '' when it is not one. */
export function normalizeWebsite(raw: string): string {
  const value = raw.trim();
  if (!value) return '';
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    if (!url.hostname.includes('.')) return '';
    return url.toString();
  } catch {
    return '';
  }
}

/** Digits for a wa.me link (Libyan numbers starting with 09 become 2189…), or '' when too short. */
export function whatsappDigits(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (/^09\d{8}$/.test(digits)) digits = `218${digits.slice(1)}`;
  return digits.length >= 8 ? digits : '';
}

/** The first phone number in a field that may hold several («0612245500 - 0914450066»), for a tel: link. */
export function firstPhoneNumber(raw: string): string {
  const m = /\+?\d[\d ]{5,}\d/.exec(raw);
  return m ? m[0].replace(/ /g, '') : '';
}

/** Drops empty fields so the public page shows only what the company filled in. */
export function toShowcaseCompany(row: {
  slug: string;
  displayName: string;
  tagline: string;
  about: string;
  industry: string;
  city: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  hasLogo: boolean;
}): ShowcaseCompany {
  const out: ShowcaseCompany = { slug: row.slug, displayName: row.displayName.trim(), hasLogo: row.hasLogo };
  const keys = ['tagline', 'about', 'industry', 'city', 'phone', 'whatsapp', 'email'] as const;
  for (const k of keys) {
    const v = row[k].trim();
    if (v) out[k] = v;
  }
  const site = normalizeWebsite(row.website);
  if (site) out.website = site;
  return out;
}
