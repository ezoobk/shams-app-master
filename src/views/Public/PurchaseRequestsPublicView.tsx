import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Mail, MapPin, MessageCircle, Phone, Search, Send, User } from 'lucide-react';
import { PLATFORM_NAME_AR } from '../../config/platformBrand';
import { LandingHeader } from '../Landing/LandingHeader';
import { firstPhoneNumber, whatsappDigits } from '../../config/publicProfile';
import { PURCHASE_REQUEST_LIMITS as L, deadlineText, type PublicOfferInput, type PublicPurchaseRequest } from '../../config/purchaseRequests';
import { fetchPublicPurchaseRequests, submitPublicOffer } from '../../api/purchaseRequestApi';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';

const linkClass =
  'font-bold text-brand-ink hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary';
const contactClass =
  'inline-flex items-center gap-1.5 rounded-control border border-border-subtle bg-surface-card px-3 py-1.5 text-xs font-bold text-ink hover:border-brand-primary hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-primary';

const EMPTY_OFFER: PublicOfferInput = { supplierName: '', supplierCompany: '', supplierPhone: '', price: null, note: '', website: '' };

const OfferFormModal: React.FC<{ request: PublicPurchaseRequest; onClose: () => void }> = ({ request, onClose }) => {
  const [value, setValue] = useState<PublicOfferInput>(EMPTY_OFFER);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const set = <K extends keyof PublicOfferInput>(k: K, v: PublicOfferInput[K]) => setValue((p) => ({ ...p, [k]: v }));

  const send = async () => {
    setSending(true);
    setError('');
    const res = await submitPublicOffer(request.id, value);
    setSending(false);
    if (!res.success) {
      setError(res.error || 'تعذر الإرسال.');
      return;
    }
    setSent(true);
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      closeOnBackdrop={!sending}
      title={sent ? 'وصل عرضك' : `أرسل عرضك على «${request.item}»`}
      description={sent ? undefined : 'يصل عرضك إلى الشركة داخل نظامها، وتتواصل معك على رقمك إذا ناسبها.'}
      footer={
        sent ? (
          <Button onClick={onClose}>تم</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={sending}>
              إلغاء
            </Button>
            <Button type="submit" form="offer-form" icon={Send} loading={sending}>
              إرسال العرض
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <p className="flex items-start gap-2 text-sm text-ink">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success-ink" aria-hidden />
          أُرسل عرضك إلى {request.buyerLabel}. سيتواصلون معك على الرقم الذي كتبته إذا قبلوا العرض.
        </p>
      ) : (
        <form
          id="offer-form"
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {/* Hidden from people; automated senders fill it and their offer is dropped. */}
          <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
            <label>
              Website
              <input type="text" tabIndex={-1} autoComplete="off" value={value.website} onChange={(e) => set('website', e.target.value)} />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="اسمك" required>
              {(ids) => (
                <Input id={ids.id} aria-describedby={ids.describedBy} required minLength={2} maxLength={L.supplierName} autoComplete="name" value={value.supplierName} onChange={(e) => set('supplierName', e.target.value)} />
              )}
            </Field>
            <Field label="رقم الهاتف" required>
              {(ids) => (
                <Input id={ids.id} aria-describedby={ids.describedBy} required dir="ltr" type="tel" minLength={6} maxLength={L.supplierPhone} autoComplete="tel" value={value.supplierPhone} onChange={(e) => set('supplierPhone', e.target.value)} />
              )}
            </Field>
            <Field label="اسم شركتك (اختياري)">
              {(ids) => (
                <Input id={ids.id} aria-describedby={ids.describedBy} maxLength={L.supplierCompany} autoComplete="organization" value={value.supplierCompany} onChange={(e) => set('supplierCompany', e.target.value)} />
              )}
            </Field>
            <Field label="السعر الإجمالي (د.ل)" hint="اتركه فارغاً إن أردت التفاوض">
              {(ids) => (
                <Input
                  id={ids.id}
                  aria-describedby={ids.describedBy}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={value.price ?? ''}
                  onChange={(e) => set('price', e.target.value === '' ? null : Number(e.target.value))}
                />
              )}
            </Field>
          </div>
          <Field label="تفاصيل العرض" hint="مدة التوريد، المواصفات، الضمان…">
            {(ids) => (
              <Textarea id={ids.id} aria-describedby={ids.describedBy} rows={3} maxLength={L.offerNote} value={value.note} onChange={(e) => set('note', e.target.value)} />
            )}
          </Field>
          {error && (
            <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">
              {error}
            </p>
          )}
        </form>
      )}
    </Modal>
  );
};

const RequestCard: React.FC<{ request: PublicPurchaseRequest; onOffer: () => void }> = ({ request: r, onOffer }) => {
  const c = r.contact;
  const tel = c?.contactPhone ? firstPhoneNumber(c.contactPhone) : '';
  const wa = c?.contactWhatsapp ? whatsappDigits(c.contactWhatsapp) : '';
  const waText = encodeURIComponent(`مرحباً، بخصوص طلب الشراء «${r.item}» المنشور على ${PLATFORM_NAME_AR}.`);
  return (
    <li className="flex flex-col rounded-card border border-border-subtle bg-surface-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold leading-snug text-ink">{r.item}</h2>
        <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-bold text-brand-ink">
          <bdi className="tabular-nums">{r.quantity}</bdi> {r.unit}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink-muted">
        {r.buyerSlug ? (
          <a href="?page=customers" className={linkClass}>
            {r.buyerLabel}
          </a>
        ) : (
          r.buyerLabel
        )}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
        {r.city && (
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 font-medium text-ink">
            <MapPin className="h-3 w-3" aria-hidden /> {r.city}
          </span>
        )}
        <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-1 font-medium text-warning-ink">
          <CalendarClock className="h-3 w-3" aria-hidden /> {deadlineText(r.deadline)}
        </span>
      </div>
      {r.note && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink">{r.note}</p>}
      <div className="mt-auto pt-4">
        {c && (
          <div className="mb-3 flex flex-wrap gap-2">
            {c.contactName && (
              <span className="inline-flex items-center gap-1.5 px-1 py-1.5 text-xs font-bold text-ink-muted">
                <User className="h-3.5 w-3.5" aria-hidden /> {c.contactName}
              </span>
            )}
            {c.contactPhone &&
              (tel ? (
                <a href={`tel:${tel}`} className={contactClass}>
                  <Phone className="h-3.5 w-3.5" aria-hidden /> <bdi dir="ltr">{c.contactPhone}</bdi>
                </a>
              ) : (
                <span className={contactClass}>
                  <Phone className="h-3.5 w-3.5" aria-hidden /> <bdi dir="ltr">{c.contactPhone}</bdi>
                </span>
              ))}
            {wa && (
              <a href={`https://wa.me/${wa}?text=${waText}`} target="_blank" rel="noopener noreferrer nofollow" className={contactClass}>
                <MessageCircle className="h-3.5 w-3.5" aria-hidden /> واتساب
              </a>
            )}
            {c.contactEmail && (
              <a href={`mailto:${c.contactEmail}`} className={contactClass}>
                <Mail className="h-3.5 w-3.5" aria-hidden /> <bdi dir="ltr">{c.contactEmail}</bdi>
              </a>
            )}
          </div>
        )}
        <Button className="w-full" icon={Send} onClick={onOffer}>
          أرسل عرضك
        </Button>
      </div>
    </li>
  );
};

/** Public «طلبات شراء» page (`?page=requests`): open requests suppliers can answer. */
export const PurchaseRequestsPublicView: React.FC = () => {
  const [list, setList] = useState<PublicPurchaseRequest[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [offerFor, setOfferFor] = useState<PublicPurchaseRequest | null>(null);

  useEffect(() => {
    const previous = document.title;
    document.title = `طلبات شراء | ${PLATFORM_NAME_AR}`;
    void fetchPublicPurchaseRequests().then((res) => {
      if (res.success && Array.isArray(res.data)) setList(res.data);
      else {
        setList([]);
        setError(res.error || 'تعذر تحميل الطلبات.');
      }
    });
    return () => {
      document.title = previous;
    };
  }, []);

  const cities = useMemo(
    () => [...new Set((list ?? []).map((r) => r.city.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar')),
    [list]
  );
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (list ?? []).filter(
      (r) => (!city || r.city.trim() === city) && (!q || [r.item, r.note, r.buyerLabel, r.city].some((v) => v.toLowerCase().includes(q)))
    );
  }, [list, search, city]);

  return (
    <div dir="rtl" className="min-h-screen bg-surface-app text-ink">
      <LandingHeader current="requests" />

      <section className="bg-brand-soft">
        <div className="mx-auto max-w-6xl px-4 py-12 text-center">
          <h1 className="text-3xl font-bold sm:text-4xl">طلبات شراء</h1>
          <p className="mx-auto mt-3 max-w-2xl text-ink-muted">
            ورش ومصانع على {PLATFORM_NAME_AR} تبحث عن موردين الآن. تواصل معها مباشرة أو أرسل عرضك.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-10">
        {list && list.length > 0 && (
          <div className="mb-6 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
              <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث عن صنف…" aria-label="بحث في الطلبات" className="ps-9" />
            </div>
            {cities.length > 1 && (
              <Select value={city} onChange={(e) => setCity(e.target.value)} aria-label="المدينة" className="sm:w-56">
                <option value="">كل المدن</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
          </div>
        )}

        {list === null ? (
          <p className="text-center text-ink-muted" role="status">
            جارٍ التحميل…
          </p>
        ) : error ? (
          <p className="text-center text-danger-ink" role="alert">
            {error}
          </p>
        ) : list.length === 0 ? (
          <p className="text-center text-ink-muted">لا توجد طلبات شراء مفتوحة الآن.</p>
        ) : shown.length === 0 ? (
          <p className="text-center text-ink-muted">لا توجد طلبات مطابقة للبحث.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((r) => (
              <RequestCard key={r.id} request={r} onOffer={() => setOfferFor(r)} />
            ))}
          </ul>
        )}

        <div className="mt-12 rounded-card border border-border-subtle bg-surface-card p-6 text-center">
          <h2 className="text-lg font-bold">تريد نشر طلب شراء؟</h2>
          <p className="mt-1 text-sm text-ink-muted">من داخل المنصة: صفحة «طلبات الشراء العامة». أو سجّل شركتك وجرّب مجاناً.</p>
          <a href={window.location.pathname} className={`mt-3 inline-block ${linkClass}`}>
            الذهاب إلى المنصة
          </a>
        </div>
      </main>

      {offerFor && <OfferFormModal request={offerFor} onClose={() => setOfferFor(null)} />}
    </div>
  );
};
