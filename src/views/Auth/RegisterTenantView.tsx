import React, { useState } from 'react';
import {
  DEFAULT_REGISTRATION_INDUSTRY,
  INDUSTRY_KEYS,
  INDUSTRY_PROFILES,
  isIndustryKey,
  type IndustryKey,
} from '../../config/industryProfiles';
import { cleanPhone, isLibyanMobile, LIBYAN_MOBILE_ERROR } from '../../config/phoneNumbers';
import { Building2, Upload, ArrowRight, ArrowLeft, Sparkles, ShieldCheck, Copy, Check } from 'lucide-react';
import { apiRegisterTenant, saveTenantOnboarding, type TenantProfile } from '../../api/onboardingApi';
import { uploadStorageFile, resolveStorageAssetUrl } from '../../api/storageApi';
import type { User } from '../../types';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select } from '../../components/ui/Field';

interface RegisterTenantViewProps {
  onBackToLogin: () => void;
  onComplete: (user: User, slug: string) => void;
}

export const RegisterTenantView: React.FC<RegisterTenantViewProps> = ({ onBackToLogin, onComplete }) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [companyName, setCompanyName] = useState('');
  const [companyNameEn, setCompanyNameEn] = useState('');
  const [adminDisplayName, setAdminDisplayName] = useState('');
  const [adminJobTitle, setAdminJobTitle] = useState('المدير العام');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currency, setCurrency] = useState('د.ل');
  const [industry, setIndustry] = useState<IndustryKey>(() => {
    if (typeof window === 'undefined') return DEFAULT_REGISTRATION_INDUSTRY;
    const fromUrl = new URLSearchParams(window.location.search).get('industry');
    return isIndustryKey(fromUrl) ? fromUrl : DEFAULT_REGISTRATION_INDUSTRY;
  });

  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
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

    if (!isLibyanMobile(phone)) {
      setError(LIBYAN_MOBILE_ERROR);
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
        phone: cleanPhone(phone),
        currency: currency.trim() || 'د.ل',
        industry,
      });

      if (!res.success || !res.data) {
        setError(res.error || 'تعذر تسجيل الشركة حالياً.');
        return;
      }

      setRegisteredSession({ user: res.data.user, tenant: res.data.tenant });
      setPhones(cleanPhone(phone));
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

  const textField = (
    label: string,
    value: string,
    set: (v: string) => void,
    opts: {
      required?: boolean;
      type?: string;
      ltr?: boolean;
      placeholder?: string;
      minLength?: number;
      autoComplete?: string;
    } = {},
  ) => (
    <Field label={label} required={opts.required}>
      {({ id }) => (
        <Input
          id={id}
          type={opts.type ?? 'text'}
          dir={opts.ltr ? 'ltr' : undefined}
          required={opts.required}
          minLength={opts.minLength}
          autoComplete={opts.autoComplete}
          placeholder={opts.placeholder}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </Field>
  );
  const errorBox = error ? (
    <p role="alert" className="text-sm font-medium text-danger-ink bg-danger-soft rounded-control p-2.5">
      {error}
    </p>
  ) : null;
  const assetPicker = (field: 'logo' | 'stamp', label: string, url: string | null) => (
    <label className="border border-dashed border-border-strong rounded-card p-3 text-center cursor-pointer hover:border-brand-primary transition-colors bg-surface-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary">
      <span className="block text-xs font-bold text-ink mb-2">{label}</span>
      {url ? (
        <img
          src={resolveStorageAssetUrl(url)}
          crossOrigin="anonymous"
          alt={label}
          className="h-14 mx-auto object-contain mb-1"
        />
      ) : (
        <Upload className="w-6 h-6 mx-auto text-ink-muted mb-1" aria-hidden="true" />
      )}
      <span className="text-xs text-brand-ink font-bold">
        {uploadingAsset === field ? 'جاري الرفع...' : field === 'logo' ? 'رفع الشعار' : 'رفع الختم'}
      </span>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        disabled={uploadingAsset !== null}
        onChange={(e) => handleAssetUpload(field, e)}
        className="sr-only"
      />
    </label>
  );

  return (
    <div className="min-h-screen bg-surface-app flex items-center justify-center p-4" dir="rtl">
      <main className="w-full max-w-lg bg-surface-card border border-border-subtle rounded-card shadow-overlay p-5 sm:p-8">
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-control bg-brand-soft text-brand-ink flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-ink">تسجيل شركة جديدة</h1>
              <p className="text-xs text-ink-muted">تجربة مجانية شهرين بكل المزايا · الخطوة {step} من 2</p>
            </div>
          </div>
          {step === 1 && (
            <Button variant="ghost" size="sm" icon={ArrowRight} onClick={onBackToLogin}>
              العودة للدخول
            </Button>
          )}
        </div>

        {step === 1 ? (
          <form onSubmit={handleRegisterSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {textField('اسم الشركة (عربي)', companyName, setCompanyName, {
                required: true,
                placeholder: 'مثال: مصنع النور للأعمال المعدنية',
              })}
              {textField('اسم الشركة (إنجليزي — اختياري)', companyNameEn, setCompanyNameEn, {
                ltr: true,
                placeholder: 'Al-Noor Steel Co.',
              })}
            </div>

            <Field
              label="نوع النشاط"
              required
              hint="يحدد مسميات حقول المنتجات في التسعير والمطبوعات. اختر «مقاولات» إن كنت تنفّذ مشاريع، فيكون أمر العمل المفتوح ضمن باقة البداية."
            >
              {({ id, describedBy }) => (
                <Select
                  id={id}
                  aria-describedby={describedBy}
                  value={industry}
                  onChange={(e) =>
                    setIndustry(isIndustryKey(e.target.value) ? e.target.value : DEFAULT_REGISTRATION_INDUSTRY)
                  }
                >
                  {INDUSTRY_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {INDUSTRY_PROFILES[key].labelAr}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {textField('اسم المدير الأول', adminDisplayName, setAdminDisplayName, {
                required: true,
                placeholder: 'الاسم الكامل',
              })}
              {textField('المسمى الوظيفي', adminJobTitle, setAdminJobTitle)}
            </div>

            <Field label="رقم الهاتف" required hint="10 أرقام تبدأ بـ 09. نتواصل معك عليه، ويظهر في مطبوعاتك ويمكنك تغييره لاحقاً.">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  required
                  autoComplete="tel-national"
                  placeholder="0912345678"
                  // Letters never reach the field; spaces and dashes of a pasted number are dropped.
                  value={phone}
                  onChange={(e) => setPhone(cleanPhone(e.target.value).replace(/\D/g, '').slice(0, 10))}
                />
              )}
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {textField('اسم الدخول', adminUsername, setAdminUsername, {
                required: true,
                ltr: true,
                placeholder: 'admin_user',
                autoComplete: 'username',
              })}
              {textField('كلمة المرور (8+)', adminPassword, setAdminPassword, {
                required: true,
                type: 'password',
                minLength: 8,
                autoComplete: 'new-password',
              })}
              {textField('تأكيد كلمة المرور', confirmPassword, setConfirmPassword, {
                required: true,
                type: 'password',
                minLength: 8,
                autoComplete: 'new-password',
              })}
            </div>

            <p className="text-xs text-ink-muted">
              يتم توليد معرّف فريد لشركتك تلقائياً عند الإنشاء لتسجيل الدخول لاحقاً باسم المستخدم وكلمة المرور مباشرة.
            </p>

            {errorBox}

            <p className="text-xs text-ink-muted">
              بإنشاء الشركة فأنت توافق على{' '}
              <a href="?page=terms" target="_blank" rel="noreferrer" className="font-bold text-brand-ink hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">
                شروط الاستخدام
              </a>
              {' و'}
              <a href="?page=privacy" target="_blank" rel="noreferrer" className="font-bold text-brand-ink hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary">
                سياسة الخصوصية
              </a>
              .
            </p>

            <Button type="submit" size="lg" fullWidth icon={Sparkles} loading={isSubmitting}>
              {isSubmitting ? 'جاري إنشاء المنشأة...' : 'إنشاء الشركة وبدء الفترة التجريبية'}
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <div role="status" className="rounded-card bg-success-soft p-3 text-xs text-success-ink space-y-2">
              <p className="font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>تم إنشاء المنشأة وبدء الفترة التجريبية (شهران بكل المزايا) بنجاح!</span>
              </p>
              {registeredSession && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-card px-3 py-2">
                  <p>
                    <span className="text-ink-muted">معرّف المنشأة: </span>
                    <bdi className="font-mono font-bold text-ink">{registeredSession.tenant.slug}</bdi>
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={copiedLink ? Check : Copy}
                    onClick={() => void handleCopyTenantUrl()}
                  >
                    {copiedLink ? 'تم النسخ' : 'نسخ رابط شركتك'}
                  </Button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {textField('العملة الافتراضية', currency, setCurrency)}
              {textField('العنوان', address, setAddress, { placeholder: 'المدينة - ليبيا' })}
              {textField('أرقام الهاتف', phones, setPhones, { ltr: true, placeholder: '091xxxxxxx' })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {assetPicker('logo', 'شعار الشركة', logoUrl)}
              {assetPicker('stamp', 'الختم الرسمي', stampUrl)}
            </div>

            {errorBox}

            <div className="flex items-center gap-2 pt-1">
              <Button
                size="lg"
                icon={ArrowLeft}
                className="flex-1"
                loading={isSubmitting}
                disabled={isSubmitting || uploadingAsset !== null}
                onClick={() => void handleFinishOnboarding(false)}
              >
                حفظ الإعدادات والدخول للنظام
              </Button>
              <Button
                size="lg"
                variant="secondary"
                disabled={isSubmitting || uploadingAsset !== null}
                onClick={() => void handleFinishOnboarding(true)}
              >
                تخطي الآن
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
