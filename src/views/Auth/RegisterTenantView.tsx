import React, { useState } from 'react';
import {
  DEFAULT_REGISTRATION_INDUSTRY,
  INDUSTRY_KEYS,
  INDUSTRY_PROFILES,
  isIndustryKey,
  type IndustryKey,
} from '../../config/industryProfiles';
import {
  Building2,
  Loader2,
  Upload,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  Copy,
  Check,
} from 'lucide-react';
import {
  apiRegisterTenant,
  saveTenantOnboarding,
  type TenantProfile,
} from '../../api/onboardingApi';
import { uploadStorageFile, resolveStorageAssetUrl } from '../../api/storageApi';
import type { User } from '../../types';

interface RegisterTenantViewProps {
  onBackToLogin: () => void;
  onComplete: (user: User, slug: string) => void;
}

export const RegisterTenantView: React.FC<RegisterTenantViewProps> = ({
  onBackToLogin,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [companyName, setCompanyName] = useState('');
  const [companyNameEn, setCompanyNameEn] = useState('');
  const [adminDisplayName, setAdminDisplayName] = useState('');
  const [adminJobTitle, setAdminJobTitle] = useState('المدير العام');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [invoicePrefix, setInvoicePrefix] = useState('Ref');
  const [currency, setCurrency] = useState('د.ل');
  const [industry, setIndustry] = useState<IndustryKey>(() => {
    if (typeof window === 'undefined') return DEFAULT_REGISTRATION_INDUSTRY;
    const fromUrl = new URLSearchParams(window.location.search).get('industry');
    return isIndustryKey(fromUrl) ? fromUrl : DEFAULT_REGISTRATION_INDUSTRY;
  });

  const [address, setAddress] = useState('');
  const [phones, setPhones] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [stampUrl, setStampUrl] = useState<string | null>(null);
  const [uploadingAsset, setUploadingAsset] = useState<'logo' | 'stamp' | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState('');
  const [registeredSession, setRegisteredSession] = useState<{
    user: User;
    tenant: TenantProfile;
  } | null>(null);

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (adminPassword.length < 8) {
      setError('كلمة المرور يجب أن لا تقل عن 8 أحرف.');
      return;
    }
    if (adminPassword !== confirmPassword) {
      setError('كلمة المرور وتأكيدها غير متطابقتين.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRegisterTenant({
        companyName: companyName.trim(),
        companyNameEn: companyNameEn.trim(),
        adminDisplayName: adminDisplayName.trim(),
        adminJobTitle: adminJobTitle.trim() || 'المدير العام',
        adminUsername: adminUsername.trim(),
        adminPassword,
        invoicePrefix: invoicePrefix.trim() || 'Ref',
        currency: currency.trim() || 'د.ل',
        industry,
      });

      if (!res.success || !res.data) {
        setError(res.error || 'تعذر تسجيل الشركة حالياً.');
        return;
      }

      setRegisteredSession({ user: res.data.user, tenant: res.data.tenant });
      setStep(2);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssetUpload = async (field: 'logo' | 'stamp', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAsset(field);
    setError('');
    try {
      const category = field === 'logo' ? 'logos' : 'stamps';
      const res = await uploadStorageFile(file, category, { imagesOnly: true });
      if (!res.success || !res.data) {
        setError(res.error || 'فشل رفع الصورة.');
        return;
      }
      if (field === 'logo') setLogoUrl(res.data.url);
      else setStampUrl(res.data.url);
    } finally {
      setUploadingAsset(null);
      e.target.value = '';
    }
  };

  const handleFinishOnboarding = async (skipSave: boolean) => {
    if (!registeredSession) return;
    if (skipSave) {
      onComplete(registeredSession.user, registeredSession.tenant.slug);
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const res = await saveTenantOnboarding({
        companyName: companyName.trim(),
        companyNameEn: companyNameEn.trim(),
        address: address.trim(),
        phones: phones.trim(),
        logoBase64: logoUrl,
        stamp: stampUrl,
        invoicePrefix: invoicePrefix.trim() || 'Ref',
        currency: currency.trim() || 'د.ل',
        markCompleted: true,
      });

      if (!res.success) {
        setError(res.error || 'تعذر حفظ إعدادات الشركة.');
        return;
      }
      const nextUser = res.data?.user ? res.data.user : registeredSession.user;
      onComplete(nextUser, registeredSession.tenant.slug);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyTenantUrl = async () => {
    if (!registeredSession || typeof window === 'undefined') return;
    const directUrl = `${window.location.origin}/?tenant=${encodeURIComponent(registeredSession.tenant.slug)}`;
    try {
      await navigator.clipboard.writeText(directUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl p-6 sm:p-8">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black text-slate-900">تسجيل شركة جديدة</h1>
              <p className="text-xs text-slate-500">فترة تجريبية مجانية لمدة 14 يوماً — الخطوة {step} من 2</p>
            </div>
          </div>
          {step === 1 && (
            <button type="button" onClick={onBackToLogin} className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1">
              <ArrowRight className="w-3.5 h-3.5" />
              العودة للدخول
            </button>
          )}
        </div>

        {step === 1 ? (
          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم الشركة (عربي) *</label>
                <input required type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" placeholder="مثال: مصنع النور للأعمال المعدنية" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم الشركة (إنجليزي — اختياري)</label>
                <input type="text" dir="ltr" value={companyNameEn} onChange={(e) => setCompanyNameEn(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" placeholder="Al-Noor Steel Co." />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">نوع النشاط *</label>
              <select
                value={industry}
                onChange={(e) => setIndustry(isIndustryKey(e.target.value) ? e.target.value : DEFAULT_REGISTRATION_INDUSTRY)}
                className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500 bg-white"
              >
                {INDUSTRY_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {INDUSTRY_PROFILES[key].labelAr}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                يحدد مسميات حقول المنتجات في التسعير وأوامر العمل والمطبوعات، ويمكن تغييره لاحقاً من الإعدادات.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم المدير الأول *</label>
                <input required type="text" value={adminDisplayName} onChange={(e) => setAdminDisplayName(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" placeholder="الاسم الكامل" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">المسمى الوظيفي</label>
                <input type="text" value={adminJobTitle} onChange={(e) => setAdminJobTitle(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم الدخول *</label>
                <input required type="text" dir="ltr" value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" placeholder="admin_user" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">كلمة المرور (8+) *</label>
                <input required type="password" minLength={8} value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">تأكيد كلمة المرور *</label>
                <input required type="password" minLength={8} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" />
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              يتم توليد معرّف فريد لشركتك تلقائياً عند الإنشاء لتسجيل الدخول لاحقاً باسم المستخدم وكلمة المرور مباشرة.
            </p>

            {error && <div className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl p-2.5">{error}</div>}

            <button type="submit" disabled={isSubmitting} className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors">
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isSubmitting ? 'جاري إنشاء المنشأة...' : 'إنشاء الشركة وبدء الفترة التجريبية'}</span>
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 space-y-2">
              <div className="font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>تم إنشاء المنشأة وبدء الفترة التجريبية (14 يوماً) بنجاح!</span>
              </div>
              {registeredSession && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 border border-emerald-200 px-3 py-2">
                  <div>
                    <span className="text-slate-500">معرّف المنشأة: </span>
                    <span className="font-mono font-bold text-slate-800" dir="ltr">
                      {registeredSession.tenant.slug}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyTenantUrl()}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 font-bold transition-colors"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedLink ? 'تم النسخ' : 'نسخ رابط شركتك'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">البادئة التسلسلية للفواتير</label>
                <input type="text" dir="ltr" value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">العملة الافتراضية</label>
                <input type="text" value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">العنوان</label>
                <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" placeholder="المدينة - ليبيا" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">أرقام الهاتف</label>
                <input type="text" dir="ltr" value={phones} onChange={(e) => setPhones(e.target.value)} className="w-full p-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500" placeholder="091xxxxxxx" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="border border-dashed border-slate-300 rounded-xl p-3 text-center cursor-pointer hover:border-blue-400 transition-colors bg-slate-50">
                <div className="text-xs font-bold text-slate-700 mb-2">شعار الشركة</div>
                {logoUrl ? (
                  <img src={resolveStorageAssetUrl(logoUrl)} crossOrigin="anonymous" alt="الشعار" className="h-14 mx-auto object-contain mb-1" />
                ) : (
                  <Upload className="w-6 h-6 mx-auto text-slate-400 mb-1" />
                )}
                <span className="text-[11px] text-blue-600 font-bold">{uploadingAsset === 'logo' ? 'جاري الرفع...' : 'رفع الشعار'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploadingAsset !== null} onChange={(e) => handleAssetUpload('logo', e)} className="hidden" />
              </label>

              <label className="border border-dashed border-slate-300 rounded-xl p-3 text-center cursor-pointer hover:border-blue-400 transition-colors bg-slate-50">
                <div className="text-xs font-bold text-slate-700 mb-2">الختم الرسمي</div>
                {stampUrl ? (
                  <img src={resolveStorageAssetUrl(stampUrl)} crossOrigin="anonymous" alt="الختم" className="h-14 mx-auto object-contain mb-1" />
                ) : (
                  <Upload className="w-6 h-6 mx-auto text-slate-400 mb-1" />
                )}
                <span className="text-[11px] text-blue-600 font-bold">{uploadingAsset === 'stamp' ? 'جاري الرفع...' : 'رفع الختم'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploadingAsset !== null} onChange={(e) => handleAssetUpload('stamp', e)} className="hidden" />
              </label>
            </div>

            {error && <div className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl p-2.5">{error}</div>}

            <div className="flex items-center gap-3 pt-1">
              <button type="button" disabled={isSubmitting || uploadingAsset !== null} onClick={() => void handleFinishOnboarding(false)} className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2">
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowLeft className="w-4 h-4" />}
                <span>حفظ الإعدادات والدخول للنظام</span>
              </button>
              <button type="button" disabled={isSubmitting || uploadingAsset !== null} onClick={() => void handleFinishOnboarding(true)} className="px-4 py-3 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 text-xs font-bold">
                تخطي الآن
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
