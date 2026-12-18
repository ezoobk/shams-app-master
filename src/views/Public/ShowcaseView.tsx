import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Globe, Mail, MapPin, MessageCircle, Phone, Search } from 'lucide-react';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';
import { LandingHeader } from '../Landing/LandingHeader';
import { firstPhoneNumber, whatsappDigits, type ShowcaseCompany } from '../../config/publicProfile';
import { fetchShowcaseCompanies, showcaseLogoUrl } from '../../api/publicProfileApi';
import { Input, Select } from '../../components/ui/Field';

const linkClass =
  'font-bold text-brand-ink hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary';
const contactClass =
  'inline-flex items-center gap-1.5 rounded-control border border-border-subtle bg-surface-card px-3 py-1.5 text-xs font-bold text-ink hover:border-brand-primary hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-primary';

const CompanyLogo: React.FC<{ company: ShowcaseCompany }> = ({ company }) => {
  const [failed, setFailed] = useState(false);
  if (!company.hasLogo || failed) {
    return (
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-control bg-brand-soft text-xl font-bold text-brand-ink" aria-hidden>
        {company.displayName.trim().charAt(0) || <Building2 className="h-6 w-6" />}
      </span>
    );
  }
  return (
    <img
      src={showcaseLogoUrl(company.slug)}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-14 w-14 shrink-0 rounded-control border border-border-subtle bg-white object-contain p-1"
    />
  );
};

const CompanyCard: React.FC<{ company: ShowcaseCompany }> = ({ company: c }) => {
  const wa = c.whatsapp ? whatsappDigits(c.whatsapp) : '';
  const tel = c.phone ? firstPhoneNumber(c.phone) : '';
  return (
    <li className="flex flex-col rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
      <div className="flex items-start gap-3">
        <CompanyLogo company={c} />
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-snug text-ink">{c.displayName}</h2>
          {c.tagline && <p className="mt-0.5 text-sm text-ink-muted">{c.tagline}</p>}
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {c.industry && <span className="rounded-full bg-surface-muted px-2.5 py-1 font-medium text-ink">{c.industry}</span>}
            {c.city && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 font-medium text-ink">
                <MapPin className="h-3 w-3" aria-hidden /> {c.city}
              </span>
            )}
          </div>
        </div>
      </div>
      {c.about && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink">{c.about}</p>}
      {(c.phone || wa || c.email || c.website) && (
        <div className="mt-auto flex flex-wrap gap-2 pt-4">
          {c.phone &&
            (tel ? (
              <a href={`tel:${tel}`} className={contactClass}>
                <Phone className="h-3.5 w-3.5" aria-hidden /> <bdi dir="ltr">{c.phone}</bdi>
              </a>
            ) : (
              <span className={contactClass}>
                <Phone className="h-3.5 w-3.5" aria-hidden /> <bdi dir="ltr">{c.phone}</bdi>
              </span>
            ))}
          {wa && (
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer nofollow" className={contactClass}>
              <MessageCircle className="h-3.5 w-3.5" aria-hidden /> واتساب
            </a>
          )}
          {c.email && (
            <a href={`mailto:${c.email}`} className={contactClass}>
              <Mail className="h-3.5 w-3.5" aria-hidden /> <bdi dir="ltr">{c.email}</bdi>
            </a>
          )}
          {c.website && (
            <a href={c.website} target="_blank" rel="noopener noreferrer nofollow" className={contactClass}>
              <Globe className="h-3.5 w-3.5" aria-hidden /> الموقع
            </a>
          )}
        </div>
      )}
    </li>
  );
};

/** Public «عملاؤنا» page (`?page=customers`): companies that chose to be listed, with what they filled in. */
export const ShowcaseView: React.FC = () => {
  const [companies, setCompanies] = useState<ShowcaseCompany[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('');

  useEffect(() => {
    const previous = document.title;
    document.title = `عملاؤنا | ${PLATFORM_NAME_AR}`;
    void fetchShowcaseCompanies().then((res) => {
      if (res.success && Array.isArray(res.data)) setCompanies(res.data);
      else {
        setCompanies([]);
        setError(res.error || 'تعذر تحميل القائمة.');
      }
    });
    return () => {
      document.title = previous;
    };
  }, []);

  const industries = useMemo(
    () => [...new Set((companies ?? []).map((c) => c.industry).filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, 'ar')),
    [companies]
  );
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (companies ?? []).filter(
      (c) =>
        (!industry || c.industry === industry) &&
        (!q || [c.displayName, c.tagline, c.about, c.city, c.industry].some((v) => v?.toLowerCase().includes(q)))
    );
  }, [companies, search, industry]);

  return (
    <div dir="rtl" className="min-h-screen bg-surface-app text-ink">
      <LandingHeader current="customers" />

      <section className="bg-brand-soft">
        <div className="mx-auto max-w-6xl px-4 py-12 text-center">
          <h1 className="text-3xl font-bold sm:text-4xl">عملاؤنا</h1>
          <p className="mx-auto mt-3 max-w-2xl text-ink-muted">
            ورش ومصانع تدير عملها على {PLATFORM_NAME_AR}. تواصل معها مباشرة.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-10">
        {companies && companies.length > 0 && (
          <div className="mb-6 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث بالاسم أو النشاط أو المدينة…"
                aria-label="بحث في الشركات"
                className="ps-9"
              />
            </div>
            {industries.length > 1 && (
              <Select value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label="النشاط" className="sm:w-60">
                <option value="">كل الأنشطة</option>
                {industries.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </Select>
            )}
          </div>
        )}

        {companies === null ? (
          <p className="text-center text-ink-muted" role="status">
            جارٍ التحميل…
          </p>
        ) : error ? (
          <p className="text-center text-danger-ink" role="alert">
            {error}
          </p>
        ) : companies.length === 0 ? (
          <p className="text-center text-ink-muted">لا توجد شركات معروضة بعد.</p>
        ) : shown.length === 0 ? (
          <p className="text-center text-ink-muted">لا توجد شركات مطابقة للبحث.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((c) => (
              <CompanyCard key={c.slug} company={c} />
            ))}
          </ul>
        )}

        <div className="mt-12 rounded-card border border-border-subtle bg-surface-card p-6 text-center">
          <h2 className="text-lg font-bold">تريد أن تظهر شركتك هنا؟</h2>
          <p className="mt-1 text-sm text-ink-muted">
            من داخل المنصة: الإعدادات العامة ← «الظهور في صفحة عملاؤنا». أو سجّل شركتك وجرّب مجاناً.
          </p>
          <a href={window.location.pathname} className={`mt-3 inline-block ${linkClass}`}>
            الذهاب إلى المنصة
          </a>
        </div>
      </main>
    </div>
  );
};
