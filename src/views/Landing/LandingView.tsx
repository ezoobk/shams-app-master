import { useEffect } from 'react';
import { ArrowLeft, Building2, CheckCircle2, ChevronDown, Factory, LogIn, ShieldCheck, Smartphone } from 'lucide-react';
import { PLATFORM_NAME_AR, PLATFORM_TAGLINE_AR } from '../../config/platformBrand';
import { INDUSTRY_PROFILES, INDUSTRY_KEYS } from '../../config/industryProfiles';
import { LANDING_FAQ, LANDING_FEATURES } from './landingContent';
import { LandingPricing } from './LandingPricing';
import { Button } from '../../components/ui/Button';

interface LandingViewProps {
  onLogin: () => void;
  onRegister: () => void;
}

const NAV_LINKS = [
  { href: '#features', label: 'المزايا' },
  { href: '#industries', label: 'القطاعات' },
  { href: '#pricing', label: 'الأسعار' },
  { href: '#faq', label: 'الأسئلة الشائعة' },
];

const HERO_POINTS = [
  { icon: CheckCircle2, text: '14 يوماً مجاناً على الباقة الاحترافية' },
  { icon: ShieldCheck, text: 'بيانات كل شركة معزولة' },
  { icon: Smartphone, text: 'يعمل على الجوال والحاسوب' },
];

/** Public marketing page shown to first-time visitors before they sign in or register a company. */
export function LandingView({ onLogin, onRegister }: LandingViewProps) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${PLATFORM_NAME_AR} | ${PLATFORM_TAGLINE_AR}: تسعير، تصنيع، فواتير، حسابات ورواتب`;
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div dir="rtl" className="min-h-screen bg-surface-app text-ink font-sans">
      <header className="sticky top-0 z-30 bg-surface-card/90 backdrop-blur border-b border-border-subtle">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="flex items-center gap-2 min-w-0 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            <span className="w-9 h-9 rounded-control bg-brand-primary flex items-center justify-center shrink-0">
              <Factory className="w-5 h-5 text-white" aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block font-bold text-base truncate">{PLATFORM_NAME_AR}</span>
              <span className="block text-xs text-ink-muted truncate">{PLATFORM_TAGLINE_AR}</span>
            </span>
          </a>
          <nav
            aria-label="أقسام الصفحة"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-muted"
          >
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} className="hover:text-ink transition-colors">
                {l.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="ghost" icon={LogIn} onClick={onLogin}>
              دخول
            </Button>
            <Button className="hidden sm:inline-flex" onClick={onRegister}>
              جرّب مجاناً
            </Button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="bg-brand-soft">
          <div className="max-w-6xl mx-auto px-4 py-16 sm:py-24 text-center">
            <h1 className="text-3xl sm:text-5xl font-bold leading-tight max-w-3xl mx-auto text-ink">
              أدِر ورشتك أو مصنعك من مكان واحد
            </h1>
            <p className="mt-5 text-base sm:text-lg text-ink-muted max-w-2xl mx-auto leading-relaxed">
              من عرض السعر إلى أمر التصنيع والفاتورة والتحصيل، مع الموظفين والرواتب وأجهزة البصمة. منصة عربية مصممة
              لطريقة عمل الورش والمصانع.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-md sm:max-w-none mx-auto">
              <Button size="lg" iconEnd={ArrowLeft} onClick={onRegister}>
                ابدأ تجربتك المجانية
              </Button>
              <Button size="lg" variant="secondary" onClick={onLogin}>
                لدي حساب، تسجيل الدخول
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-ink">
              {HERO_POINTS.map(({ icon: Icon, text }) => (
                <li key={text} className="inline-flex items-center gap-1.5">
                  <Icon className="w-4 h-4 text-success-ink" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="features" className="py-16 sm:py-20 scroll-mt-16">
          <div className="max-w-6xl mx-auto px-4">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold">كل ما تحتاجه دورة العمل</h2>
              <p className="mt-3 text-ink-muted">
                وحدات مترابطة: ما تُدخله مرة واحدة يظهر في الفاتورة وكشف الحساب والتقارير.
              </p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {LANDING_FEATURES.map(({ icon: Icon, title, text }) => (
                <li key={title} className="rounded-card bg-surface-card border border-border-subtle shadow-card p-5">
                  <span className="w-10 h-10 rounded-control bg-brand-soft text-brand-ink flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-bold">{title}</h3>
                  <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">{text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="industries" className="py-16 bg-surface-card border-y border-border-subtle scroll-mt-16">
          <div className="max-w-6xl mx-auto px-4 text-center">
            <h2 className="text-2xl sm:text-3xl font-bold">مهيأة لنشاطك من أول يوم</h2>
            <p className="mt-3 text-ink-muted max-w-2xl mx-auto">
              اختر نشاطك عند التسجيل لتحصل على حقول المنتجات والأمثلة والتصنيفات المناسبة له.
            </p>
            <ul className="mt-8 flex flex-wrap justify-center gap-3">
              {INDUSTRY_KEYS.map((key) => (
                <li
                  key={key}
                  className="inline-flex items-center gap-2 rounded-full bg-surface-muted px-4 py-2 text-sm font-medium text-ink"
                >
                  <Building2 className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                  {INDUSTRY_PROFILES[key].labelAr}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <LandingPricing onStart={onRegister} />

        <section id="faq" className="py-16 sm:py-20 scroll-mt-16">
          <div className="max-w-3xl mx-auto px-4">
            <h2 className="text-2xl sm:text-3xl font-bold text-center mb-8">أسئلة شائعة</h2>
            <div className="space-y-3">
              {LANDING_FAQ.map((item) => (
                <details key={item.q} className="group rounded-card bg-surface-card border border-border-subtle p-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">
                    <span>{item.q}</span>
                    <ChevronDown
                      className="w-4 h-4 shrink-0 text-ink-muted transition group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-3 text-sm text-ink-muted leading-relaxed">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-brand-primary text-white">
          <div className="max-w-6xl mx-auto px-4 py-14 text-center">
            <h2 className="text-2xl sm:text-3xl font-bold">جاهز لتنظيم عملك؟</h2>
            <p className="mt-3 text-white/85">سجّل شركتك في دقيقتين وابدأ مباشرة.</p>
            <Button size="lg" variant="secondary" className="mt-6" onClick={onRegister}>
              ابدأ تجربتك المجانية
            </Button>
          </div>
        </section>
      </main>

      <footer className="bg-ink text-white/70 text-sm">
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>
            © {new Date().getFullYear()} {PLATFORM_NAME_AR} · {PLATFORM_TAGLINE_AR}
          </span>
          <nav aria-label="الشروط والخصوصية" className="flex items-center gap-5">
            <a href="?page=terms" className="hover:text-white hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              شروط الاستخدام
            </a>
            <a href="?page=privacy" className="hover:text-white hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              سياسة الخصوصية
            </a>
          </nav>
          <button
            type="button"
            onClick={onLogin}
            className="font-bold text-white hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            تسجيل الدخول
          </button>
        </div>
      </footer>
    </div>
  );
}
