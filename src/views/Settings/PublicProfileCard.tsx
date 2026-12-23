import React, { useEffect, useState } from 'react';
import { ExternalLink, Globe2, Save } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Field, Input, Textarea } from '../../components/ui/Field';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { INDUSTRY_PROFILES, resolveIndustryKey } from '../../config/industryProfiles';
import {
  EMPTY_PUBLIC_PROFILE,
  PUBLIC_PROFILE_LIMITS,
  type PublicProfileInput,
} from '../../config/publicProfile';
import { fetchOwnPublicProfile, saveOwnPublicProfile } from '../../api/publicProfileApi';

type TextKey = Exclude<keyof PublicProfileInput, 'isListed' | 'showLogo'>;

const FIELDS: Array<{ key: TextKey; label: string; hint?: string; dir?: 'ltr'; type?: string; multiline?: boolean }> = [
  { key: 'displayName', label: 'اسم الشركة كما يظهر' },
  { key: 'tagline', label: 'عبارة مختصرة', hint: 'مثال: نجارة وديكور منذ 1998' },
  { key: 'about', label: 'نبذة عن الشركة', multiline: true },
  { key: 'industry', label: 'النشاط' },
  { key: 'city', label: 'المدينة' },
  { key: 'phone', label: 'الهاتف', dir: 'ltr' },
  { key: 'whatsapp', label: 'واتساب', dir: 'ltr' },
  { key: 'email', label: 'البريد الإلكتروني', dir: 'ltr', type: 'email' },
  { key: 'website', label: 'الموقع الإلكتروني', dir: 'ltr', hint: 'مثال: example.ly' },
];

/**
 * The company's optional card on the public «عملاؤنا» page: hidden until switched on, and only the
 * fields filled in here are shown. The first time, it is prefilled from the company settings.
 */
export const PublicProfileCard: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const { hasFeature, isLoading: subLoading } = useSubscription();
  // Listing is a plan module; without it the card stays readable but cannot be switched on.
  const showcaseInPlan = subLoading || hasFeature('showcase');
  const { appSettings } = useSettings();
  const toast = useToast();
  const [profile, setProfile] = useState<PublicProfileInput | null>(null);
  const [saved, setSaved] = useState<PublicProfileInput | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    void fetchOwnPublicProfile().then((res) => {
      if (!alive) return;
      if (!res.success) {
        setError(res.error || 'تعذر تحميل الملف العام.');
        return;
      }
      const initial: PublicProfileInput = res.data ?? {
        ...EMPTY_PUBLIC_PROFILE,
        displayName: appSettings.companyNameAr || appSettings.companyNameEn || '',
        industry: INDUSTRY_PROFILES[resolveIndustryKey(appSettings.industry)]?.labelAr ?? '',
        phone: (appSettings.phones || '').split(/[،,\n]/)[0]?.trim() ?? '',
        email: appSettings.email || '',
        website: appSettings.website || '',
      };
      setProfile(initial);
      setSaved(res.data ?? null);
    });
    return () => {
      alive = false;
    };
    // Prefill once from the settings as they were when the card opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = <K extends keyof PublicProfileInput>(key: K, value: PublicProfileInput[K]) =>
    setProfile((p) => (p ? { ...p, [key]: value } : p));
  const dirty = Boolean(profile) && JSON.stringify(profile) !== JSON.stringify(saved);
  const readOnly = !canManage;

  const save = async () => {
    if (!profile) return;
    setSaving(true);
    setError('');
    const res = await saveOwnPublicProfile(profile);
    setSaving(false);
    if (!res.success || !res.data) {
      setError(res.error || 'تعذر الحفظ.');
      return;
    }
    setProfile(res.data);
    setSaved(res.data);
    toast.success(res.data.isListed ? 'حُفظ الملف، وشركتك ظاهرة الآن في صفحة «عملاؤنا».' : 'حُفظ الملف، وشركتك غير ظاهرة للزوار.');
  };

  return (
    <Card>
      <CardHeader
        title="الظهور في صفحة «عملاؤنا»"
        description="بطاقة دعائية لشركتك في الموقع التعريفي للمنصة. لا تظهر إلا إذا فعّلتها، ولا يُعرض إلا ما تكتبه هنا."
        icon={Globe2}
        actions={
          saved?.isListed ? <Badge tone="success">ظاهرة للزوار</Badge> : <Badge tone="neutral">مخفية</Badge>
        }
      />
      {!profile ? (
        <p className="text-sm text-ink-muted" role={error ? 'alert' : 'status'}>
          {error || 'جارٍ التحميل…'}
        </p>
      ) : (
        <div className="space-y-4">
          <label className="flex items-start gap-3 rounded-control border border-border-subtle bg-surface-muted p-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4"
              checked={profile.isListed && showcaseInPlan}
              disabled={readOnly || !showcaseInPlan}
              onChange={(e) => set('isListed', e.target.checked)}
            />
            <span>
              <span className="block font-bold text-ink">إظهار شركتي في صفحة «عملاؤنا»</span>
              <span className="block text-xs text-ink-muted">
                {showcaseInPlan
                  ? 'يراها أي زائر للموقع. يمكنك إخفاؤها في أي وقت بإزالة هذه العلامة والحفظ.'
                  : 'الظهور في «عملاؤنا» غير مشمول في باقتك الحالية. راجع صفحة الاشتراك لمعرفة الباقات التي تشمله.'}
              </span>
            </span>
          </label>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {FIELDS.map((f) => (
              <div key={f.key} className={f.multiline ? 'md:col-span-2' : ''}>
                <Field label={f.label} hint={f.hint}>
                  {(ids) =>
                    f.multiline ? (
                      <Textarea
                        id={ids.id}
                        aria-describedby={ids.describedBy}
                        rows={3}
                        maxLength={PUBLIC_PROFILE_LIMITS[f.key]}
                        value={profile[f.key]}
                        disabled={readOnly}
                        onChange={(e) => set(f.key, e.target.value)}
                      />
                    ) : (
                      <Input
                        id={ids.id}
                        aria-describedby={ids.describedBy}
                        type={f.type ?? 'text'}
                        dir={f.dir}
                        maxLength={PUBLIC_PROFILE_LIMITS[f.key]}
                        value={profile[f.key]}
                        disabled={readOnly}
                        onChange={(e) => set(f.key, e.target.value)}
                      />
                    )
                  }
                </Field>
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={profile.showLogo}
              disabled={readOnly}
              onChange={(e) => set('showLogo', e.target.checked)}
            />
            إظهار شعار الشركة (من الإعدادات العامة)
          </label>

          {error && (
            <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <Button icon={Save} loading={saving} disabled={!dirty} onClick={() => void save()}>
                حفظ الملف العام
              </Button>
            )}
            <a
              href="?page=customers"
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-ink hover:underline"
            >
              <ExternalLink className="h-4 w-4" aria-hidden />
              فتح صفحة «عملاؤنا»
            </a>
          </div>
        </div>
      )}
    </Card>
  );
};
