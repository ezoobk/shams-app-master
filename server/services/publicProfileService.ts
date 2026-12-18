import { getPool } from '../db/pool';
import { runInTenantTransaction, txQuery } from '../db/tenantContext';
import { RAW_STORAGE_URI_REGEX, hydrateSignedUrlsDeep } from './storage/storageService';
import {
  EMPTY_PUBLIC_PROFILE,
  normalizeWebsite,
  toShowcaseCompany,
  type PublicProfileInput,
  type ShowcaseCompany,
} from '../../src/config/publicProfile';

interface ProfileRow {
  is_listed: boolean;
  display_name: string;
  tagline: string;
  about: string;
  industry: string;
  city: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  show_logo: boolean;
}

const fromRow = (r: ProfileRow): PublicProfileInput => ({
  isListed: r.is_listed,
  displayName: r.display_name,
  tagline: r.tagline,
  about: r.about,
  industry: r.industry,
  city: r.city,
  phone: r.phone,
  whatsapp: r.whatsapp,
  email: r.email,
  website: r.website,
  showLogo: r.show_logo,
});

/** The company's own profile (inside its tenant transaction); `null` when it never saved one. */
export async function getOwnPublicProfileInTx(tenantId: string): Promise<PublicProfileInput | null> {
  const res = await txQuery<ProfileRow>(
    `SELECT is_listed, display_name, tagline, about, industry, city, phone, whatsapp, email, website, show_logo
     FROM public.tenant_public_profiles WHERE tenant_id = $1`,
    [tenantId]
  );
  return res.rows[0] ? fromRow(res.rows[0]) : null;
}

export async function saveOwnPublicProfileInTx(tenantId: string, input: PublicProfileInput): Promise<PublicProfileInput> {
  const p = { ...EMPTY_PUBLIC_PROFILE, ...input, website: input.website.trim() ? normalizeWebsite(input.website) : '' };
  const res = await txQuery<ProfileRow>(
    `INSERT INTO public.tenant_public_profiles AS p
       (tenant_id, is_listed, display_name, tagline, about, industry, city, phone, whatsapp, email, website, show_logo,
        listed_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, CASE WHEN $2 THEN NOW() END, NOW())
     ON CONFLICT (tenant_id) DO UPDATE SET
       is_listed = EXCLUDED.is_listed, display_name = EXCLUDED.display_name, tagline = EXCLUDED.tagline,
       about = EXCLUDED.about, industry = EXCLUDED.industry, city = EXCLUDED.city, phone = EXCLUDED.phone,
       whatsapp = EXCLUDED.whatsapp, email = EXCLUDED.email, website = EXCLUDED.website, show_logo = EXCLUDED.show_logo,
       listed_at = CASE WHEN EXCLUDED.is_listed AND NOT p.is_listed THEN NOW()
                        WHEN EXCLUDED.is_listed THEN p.listed_at ELSE NULL END,
       updated_at = NOW()
     RETURNING is_listed, display_name, tagline, about, industry, city, phone, whatsapp, email, website, show_logo`,
    [
      tenantId,
      p.isListed,
      p.displayName.trim(),
      p.tagline.trim(),
      p.about.trim(),
      p.industry.trim(),
      p.city.trim(),
      p.phone.trim(),
      p.whatsapp.trim(),
      p.email.trim(),
      p.website,
      p.showLogo,
    ]
  );
  return fromRow(res.rows[0]);
}

interface ShowcaseRow {
  slug: string;
  display_name: string;
  tagline: string;
  about: string;
  industry: string;
  city: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  show_logo: boolean;
}

/** Listed companies for the public page (no login); only filled fields are returned. */
export async function listShowcaseCompanies(): Promise<ShowcaseCompany[]> {
  const res = await getPool().query<ShowcaseRow>(
    `SELECT slug, display_name, tagline, about, industry, city, phone, whatsapp, email, website, show_logo
     FROM public.public_list_showcase_profiles()`
  );
  return res.rows.map((r) =>
    toShowcaseCompany({
      slug: r.slug,
      displayName: r.display_name,
      tagline: r.tagline,
      about: r.about,
      industry: r.industry,
      city: r.city,
      phone: r.phone,
      whatsapp: r.whatsapp,
      email: r.email,
      website: r.website,
      hasLogo: r.show_logo,
    })
  );
}

interface LookupRow {
  id: string;
  status: string;
}

/**
 * The logo of a listed company that chose to show it: inline image bytes, or a signed link to the
 * company's own stored file. Any other value (an outside address, say) counts as no logo, so this
 * endpoint can never redirect visitors elsewhere.
 */
export async function getShowcaseLogo(
  slug: string
): Promise<{ kind: 'bytes'; contentType: string; body: Buffer } | { kind: 'redirect'; url: string } | null> {
  const listed = (await listShowcaseCompanies()).find((c) => c.slug === slug && c.hasLogo);
  if (!listed) return null;
  const pool = getPool();
  const lookup = await pool.query<LookupRow>('SELECT id, status FROM public.public_lookup_tenant_by_slug($1)', [slug]);
  const tenant = lookup.rows[0];
  if (!tenant) return null;
  const raw = await runInTenantTransaction(
    async () => {
      const res = await txQuery<{ value: { logoBase64?: unknown; logo?: unknown } | null }>(
        "SELECT value FROM public.store WHERE key = 'shams_appSettings' LIMIT 1"
      );
      const v = res.rows[0]?.value;
      const logo = v && typeof v === 'object' ? v.logoBase64 || v.logo : '';
      return typeof logo === 'string' ? logo.trim() : '';
    },
    { pool, context: { tenantId: tenant.id, isSuperAdmin: false, userId: 'public_showcase', role: 'public' } }
  );
  if (!raw) return null;

  const m = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/.exec(raw);
  if (m) {
    const body = Buffer.from(m[2].replace(/\s/g, ''), 'base64');
    if (body.length === 0 || body.length > 2_000_000) return null;
    return { kind: 'bytes', contentType: m[1] === 'image/jpg' ? 'image/jpeg' : m[1], body };
  }
  if (RAW_STORAGE_URI_REGEX.test(raw) || raw.startsWith('tenants/')) {
    const signed = await hydrateSignedUrlsDeep(tenant.id, raw);
    return typeof signed === 'string' && signed ? { kind: 'redirect', url: signed } : null;
  }
  return null;
}
