import { useEffect } from 'react';
import { ArrowLeft, Building2, CheckCircle2, ChevronDown, Factory, LogIn, ShieldCheck, Smartphone } from 'lucide-react';
import { PLATFORM_NAME_AR, PLATFORM_TAGLINE_AR } from '../../config/platformBrand';
import { INDUSTRY_PROFILES, INDUSTRY_KEYS } from '../../config/industryProfiles';
import { LANDING_FAQ, LANDING_FEATURES } from './landingContent';
import { LandingPricing } from './LandingPricing';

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
  { icon: CheckCircle2, text: 'تجربة مجانية 14 يوماً' },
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
    <div dir="rtl" className="min-h-screen bg-white text-slate-900 font-sans">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-2 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center flex-shrink-0">
              <Factory className="w-5 h-5 text-sky-300" aria-hidden="true" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block font-black text-base truncate">{PLATFORM_NAME_AR}</span>
              <span className="block text-[11px] font-bold text-slate-500 truncate">{PLATFORM_TAGLINE_AR}</span>
            </span>
          </a>
          <nav aria-label="أقسام الصفحة" className="hidden md:flex items-center gap-6 text-sm font-bold text-slate-600">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} className="hover:text-slate-900 transition">
                {l.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={onLogin}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-100 transition"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>دخول</span>
            </button>
            <button
              type="button"
              onClick={onRegister}
              className="hidden sm:inline-flex px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition"
            >
              جرّب مجاناً
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="bg-slate-900 text-white">
          <div className="max-w-6xl mx-auto px-4 py-16 sm:py-24 text-center">
            <h1 className="text-3xl sm:text-5xl font-black leading-tight max-w-3xl mx-auto">
              أدِر ورشتك أو مصنعك من مكان واحد
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
              من عرض السعر إلى أمر التصنيع والفاتورة والتحصيل، مع الموظفين والرواتب وأجهزة البصمة. منصة عربية مصممة
              لطريقة عمل الورش والمصانع.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-md sm:max-w-none mx-auto">
              <button
                type="button"
                onClick={onRegister}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-bold transition"
              >
                <span>ابدأ تجربتك المجانية</span>
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onLogin}
                className="px-6 py-3.5 rounded-xl border border-white/20 hover:bg-white/10 font-bold transition"
              >
                لدي حساب، تسجيل الدخول
              </button>
            </div>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-slate-300">
              {HERO_POINTS.map(({ icon: Icon, text }) => (
                <li key={text} className="inline-flex items-center gap-1.5">
                  <Icon className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="features" className="py-16 sm:py-20 scroll-mt-16">
          <div className="max-w-6xl mx-auto px-4">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <h2 className="text-2xl sm:text-3xl font-black">كل ما تحتاجه دورة العمل</h2>
              <p className="mt-3 text-slate-600">وحدات مترابطة: ما تُدخله مرة واحدة يظهر في الفاتورة وكشف الحساب والتقارير.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {LANDING_FEATURES.map(({ icon: Icon, title, text }) => (
                <article key={title} className="rounded-2xl border border-slate-200 p-5 hover:shadow-md transition">
                  <span className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-black">{title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="industries" className="py-16 bg-white border-t border-slate-100 scroll-mt-16">
          <div className="max-w-6xl mx-auto px-4 text-center">
            <h2 className="text-2xl sm:text-3xl font-black">مهيأة لنشاطك من أول يوم</h2>
            <p className="mt-3 text-slate-600 max-w-2xl mx-auto">
              اختر نشاطك عند التسجيل لتحصل على حقول المنتجات والأمثلة والتصنيفات المناسبة له.
            </p>
            <ul className="mt-8 flex flex-wrap justify-center gap-3">
              {INDUSTRY_KEYS.map((key) => (
                <li
                  key={key}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-700"
                >
                  <Building2 className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  {INDUSTRY_PROFILES[key].labelAr}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <LandingPricing onStart={onRegister} />

        <section id="faq" className="py-16 sm:py-20 scroll-mt-16">
          <div className="max-w-3xl mx-auto px-4">
            <h2 className="text-2xl sm:text-3xl font-black text-center mb-8">أسئلة شائعة</h2>
            <div className="space-y-3">
              {LANDING_FAQ.map((item) => (
                <details key={item.q} className="group rounded-2xl border border-slate-200 p-4 open:bg-slate-50">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold">
                    <span>{item.q}</span>
                    <ChevronDown className="w-4 h-4 flex-shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-blue-600 text-white">
          <div className="max-w-6xl mx-auto px-4 py-14 text-center">
            <h2 className="text-2xl sm:text-3xl font-black">جاهز لتنظيم عملك؟</h2>
            <p className="mt-3 text-blue-100">سجّل شركتك في دقيقتين وابدأ مباشرة.</p>
            <button
              type="button"
              onClick={onRegister}
              className="mt-6 px-8 py-3.5 rounded-xl bg-white text-blue-700 font-black hover:bg-blue-50 transition"
            >
              ابدأ تجربتك المجانية
            </button>
          </div>
        </section>
      </main>

      <footer className="bg-slate-900 text-slate-400 text-sm">
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>
            © {new Date().getFullYear()} {PLATFORM_NAME_AR} · {PLATFORM_TAGLINE_AR}
          </span>
          <button type="button" onClick={onLogin} className="font-bold text-slate-300 hover:text-white transition">
            تسجيل الدخول
          </button>
        </div>
      </footer>
    </div>
  );
}
