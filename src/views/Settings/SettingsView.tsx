import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Settings,
  Clock,
  Database,
  Printer,
  Loader2,
  Bell,
  FileText,
  Building2,
  FolderOpen,
  Hash,
  Image as ImageIcon,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { SubTabNav } from '../../components/ui/SubTabNav';
import { BackupManagerSection } from './BackupManagerSection';
import { NotificationSettingsPanel } from './NotificationSettingsPanel';
import { LocalPrintBridgeCard } from './LocalPrintBridgeCard';
import { TwoFactorAuthCard } from './TwoFactorAuthCard';
import { AppearanceSettingsCard } from './AppearanceSettingsCard';
import { IndustryProfileCard } from './IndustryProfileCard';
import { PublicProfileCard } from './PublicProfileCard';
import { PrintLayoutSettingsSection } from './PrintLayout/PrintLayoutSettingsSection';
import { useSubscription } from '../../context/SubscriptionContext';
import { uploadStorageFile, resolveStorageAssetUrl } from '../../api/storageApi';
import { useI18n } from '../../context/I18nContext';
import { useToast } from '../../context/ToastContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Field, Input, MultilineInput, Select, Textarea } from '../../components/ui/Field';
import { buttonClasses } from '../../components/ui/uiClasses';
import { SettingBlock, ToggleBlock } from './SettingsParts';

const PRINT_SCALE_OPTIONS = [
  { scale: 80, desc: 'مدمج جداً (14-16 بند)' },
  { scale: 85, desc: 'مدمج (12-14 بند)' },
  { scale: 90, desc: 'مضغوط (موصى به - 10-12 بند)', recommended: true },
  { scale: 95, desc: 'شبه عادي (8-10 بنود)' },
  { scale: 100, desc: 'عادي (للمستندات القصيرة)' },
];

const COUNTER_FIELDS = [
  { key: 'sn', label: 'الرقم التسلسلي (SN)' },
  { key: 'ref', label: 'فاتورة صادر (Ref)' },
  { key: 'pinv', label: 'فاتورة مشتريات (PINV)' },
  { key: 'wo', label: 'أمر عمل (WO)' },
] as const;

const PathValue: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-control border border-border-subtle bg-surface-card px-3 py-2 text-sm text-ink-muted break-all" dir="auto">
    {children}
  </div>
);

export const SettingsView = () => {
  const { t } = useI18n();
  const toast = useToast();
  const [activeSubTab, setActiveSubTab] = useState<'general' | 'printLayout' | 'backups' | 'notifications'>('general');
  const { appSettings, setAppSettings, idCounters: localCounters, setIdCounters: setLocalCounters } = useSettings();
  const { hasPermission, sessionTimeoutHours, setSessionTimeoutHours } = useAuth();
  const { isReadOnly } = useSubscription();
  const canManage = hasPermission('settings', 'manage');

  const handleCounterChange = (key: string, val: number) => {
    const newCounters = { ...localCounters, [key]: val };
    setLocalCounters(newCounters);
  };

  const [autoStart, setAutoStart] = useState(false);
  const [runInBackground, setRunInBackground] = useState(false);
  const [dbPath] = useState('الخادم السحابي الموحد');

  const handleChangeDbPath = () => {
    toast.info('يتم إدارة مسار قاعدة البيانات مباشرة عبر الخادم السحابي المركزي.');
  };

  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoUploadError, setLogoUploadError] = useState('');

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingLogo(true);
    setLogoUploadError('');
    try {
      const res = await uploadStorageFile(file, 'logos', { imagesOnly: true });
      if (!res.success || !res.data) {
        const msg = res.error || 'فشل رفع شعار الشركة.';
        setLogoUploadError(msg);
        toast.error(msg);
        return;
      }
      setAppSettings({ ...appSettings, logoBase64: res.data.url });
    } finally {
      setIsUploadingLogo(false);
      e.target.value = '';
    }
  };

  return (
    <PageContainer className="pb-20">
      <SubTabNav
        tabs={[
          { id: 'general', label: t('settings.tabGeneral'), icon: Settings },
          { id: 'printLayout', label: t('settings.tabPrintLayout'), icon: FileText },
          { id: 'notifications', label: t('settings.tabNotifications'), icon: Bell },
          { id: 'backups', label: t('settings.tabSecurityBackups'), icon: Database },
        ]}
        activeTab={activeSubTab}
        onChange={(tTab) => setActiveSubTab(tTab as 'general' | 'printLayout' | 'backups' | 'notifications')}
      />

      {activeSubTab === 'backups' ? (
        <>
          <TwoFactorAuthCard />
          <BackupManagerSection />
        </>
      ) : activeSubTab === 'notifications' ? (
        <NotificationSettingsPanel />
      ) : activeSubTab === 'printLayout' ? (
        <PrintLayoutSettingsSection />
      ) : (
        <>
          <PageHeader title={t('settings.generalHeading')} icon={Settings} />

          <Card data-guide="set-company">
            <CardHeader title="بيانات الشركة" description="تظهر في ترويسة المطبوعات والفواتير." icon={Building2} />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="اسم الشركة (عربي)">
                {({ id }) => (
                  <Textarea
                    id={id}
                    disabled={!canManage}
                    rows={2}
                    className="leading-snug whitespace-pre-wrap"
                    value={appSettings.companyNameAr}
                    onChange={(e) => setAppSettings({ ...appSettings, companyNameAr: e.target.value })}
                    placeholder={'مثال: مؤسسة النور للألمنيوم\nوالأعمال المعدنية'}
                  />
                )}
              </Field>
              <Field label="اسم الشركة (إنجليزي)">
                {({ id }) => (
                  <Textarea
                    id={id}
                    disabled={!canManage}
                    rows={2}
                    dir="ltr"
                    className="leading-snug whitespace-pre-wrap text-left"
                    value={appSettings.companyNameEn}
                    onChange={(e) => setAppSettings({ ...appSettings, companyNameEn: e.target.value })}
                    placeholder={'Example: Al-Noor Co.\nFor Aluminum Works'}
                  />
                )}
              </Field>
              <Field label="العنوان">
                {({ id }) => (
                  <MultilineInput
                    id={id}
                    disabled={!canManage}
                    value={appSettings.address}
                    onChange={(e) => setAppSettings({ ...appSettings, address: e.target.value })}
                    placeholder="مثال: الزاوية - ليبيا"
                  />
                )}
              </Field>
              <Field label="السجل التجاري / الضريبي">
                {({ id }) => (
                  <Input
                    id={id}
                    disabled={!canManage}
                    type="text"
                    value={appSettings.cr}
                    onChange={(e) => setAppSettings({ ...appSettings, cr: e.target.value })}
                    placeholder="مثال: السجل التجاري: 20181"
                  />
                )}
              </Field>
              <Field label="أرقام الهواتف">
                {({ id }) => (
                  <Input
                    id={id}
                    disabled={!canManage}
                    type="text"
                    dir="ltr"
                    className="text-left"
                    value={appSettings.phones}
                    onChange={(e) => setAppSettings({ ...appSettings, phones: e.target.value })}
                    placeholder="091XXXXXXX - 092XXXXXXX"
                  />
                )}
              </Field>
              <Field label="البريد الإلكتروني">
                {({ id }) => (
                  <Input
                    id={id}
                    disabled={!canManage}
                    type="text"
                    dir="ltr"
                    className="text-left"
                    value={appSettings.email}
                    onChange={(e) => setAppSettings({ ...appSettings, email: e.target.value })}
                    placeholder="Email: info@company.com"
                  />
                )}
              </Field>
              <Field label="الموقع الإلكتروني">
                {({ id }) => (
                  <Input
                    id={id}
                    disabled={!canManage}
                    type="text"
                    dir="ltr"
                    className="text-left"
                    value={appSettings.website}
                    onChange={(e) => setAppSettings({ ...appSettings, website: e.target.value })}
                    placeholder="Web: company.com"
                  />
                )}
              </Field>

              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">شعار الشركة (Logo)</span>
                <div className="flex flex-wrap items-center gap-3 rounded-control border border-border-subtle bg-surface-muted p-3">
                  <div className="w-24 h-16 shrink-0 rounded-control bg-surface-card border border-border-subtle flex items-center justify-center overflow-hidden">
                    {appSettings.logoBase64 ? (
                      <img
                        src={resolveStorageAssetUrl(appSettings.logoBase64)}
                        crossOrigin="anonymous"
                        alt="معاينة الشعار"
                        className="max-h-14 w-auto object-contain"
                      />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-ink-muted" aria-hidden="true" />
                    )}
                  </div>
                  <div className="flex flex-col items-start gap-2 min-w-0">
                    <label
                      className={buttonClasses({
                        variant: 'secondary',
                        size: 'sm',
                        className: `focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary ${
                          !canManage || isUploadingLogo ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                        }`,
                      })}
                    >
                      {isUploadingLogo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {isUploadingLogo ? 'جاري رفع الشعار...' : appSettings.logoBase64 ? 'تغيير الشعار' : 'رفع شعار'}
                      <input
                        disabled={!canManage || isUploadingLogo}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="sr-only"
                      />
                    </label>
                    {appSettings.logoBase64 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Trash2}
                        disabled={!canManage}
                        onClick={() => setAppSettings({ ...appSettings, logoBase64: null })}
                        className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                      >
                        إزالة الشعار المخصص واستعادة الافتراضي
                      </Button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-ink-muted">PNG أو JPG أو WEBP.</p>
                {logoUploadError && (
                  <p className="text-xs text-danger-ink" role="alert">
                    {logoUploadError}
                  </p>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="تنسيق المطبوعات والخطوط"
              description="يتحكم في مقياس طباعة الفواتير وأوامر النقل والتصنيع ليناسب عدد البنود على صفحة واحدة. الوضع الموصى به (90%) يضمن ظهور حتى 10-12 بنداً مع صندوق الاعتماد والتوقيع والختم في صفحة واحدة دون انقسام."
              icon={Printer}
            />
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5" role="group" aria-label="مقياس المطبوعات">
                {PRINT_SCALE_OPTIONS.map((item) => {
                  const active = (appSettings.printScale || 90) === item.scale;
                  return (
                    <button
                      key={item.scale}
                      type="button"
                      disabled={!canManage}
                      aria-pressed={active}
                      onClick={() => setAppSettings({ ...appSettings, printScale: item.scale })}
                      className={`p-3 rounded-control border text-center transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                        active
                          ? 'border-brand-primary bg-brand-soft text-brand-ink ring-2 ring-brand-soft-strong'
                          : 'border-border-subtle bg-surface-card text-ink hover:border-border-strong'
                      }`}
                    >
                      <span className="text-base font-bold tabular-nums inline-flex items-center gap-1">
                        {item.scale}%
                        {item.recommended && <Star className="w-3.5 h-3.5 fill-current" aria-label="موصى به" />}
                      </span>
                      <span className="text-[11px] text-ink-muted">{item.desc}</span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-border-subtle flex items-center gap-4">
                <label htmlFor="print-scale-range" className="text-xs font-semibold text-ink-muted shrink-0">
                  ضبط المقياس يدوياً:
                </label>
                <input
                  id="print-scale-range"
                  type="range"
                  min="75"
                  max="105"
                  step="1"
                  disabled={!canManage}
                  value={appSettings.printScale || 90}
                  onChange={(e) => setAppSettings({ ...appSettings, printScale: parseInt(e.target.value) || 90 })}
                  className="w-full h-2 cursor-pointer accent-brand-primary disabled:cursor-not-allowed"
                />
                <span className="text-sm font-bold text-brand-ink tabular-nums w-14 text-center">
                  {appSettings.printScale || 90}%
                </span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="إعدادات النظام" icon={SlidersHorizontal} />
            <div className="space-y-4">
              <div data-guide="set-counters">
              <SettingBlock
                title="العدادات والأرقام التسلسلية"
                description="يمكنك تعديل نقطة البداية للأرقام التسلسلية (الرقم المدخل سيكون هو الرقم القادم)."
                icon={Hash}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  {COUNTER_FIELDS.map(({ key, label }) => (
                    <Field key={key} label={label}>
                      {({ id }) => (
                        <Input
                          id={id}
                          disabled={!canManage}
                          type="number"
                          className="font-mono font-bold text-base tabular-nums"
                          value={localCounters?.[key] || 1}
                          onChange={(e) => handleCounterChange(key, parseInt(e.target.value) || 1)}
                        />
                      )}
                    </Field>
                  ))}
                </div>
              </SettingBlock>
              </div>

              <ToggleBlock
                disabled={!canManage}
                checked={autoStart}
                onChange={setAutoStart}
                title="تشغيل التطبيق تلقائياً عند بدء تشغيل ويندوز (Auto-start)"
                description="سيتم فتح النظام مباشرة عند تشغيل الكمبيوتر لتوفير الوقت."
              />

              <ToggleBlock
                disabled={!canManage}
                checked={runInBackground}
                onChange={setRunInBackground}
                title="الاستمرار في التشغيل في الخلفية عند الإغلاق (Minimize to Tray on Close)"
                badge={<Badge tone="success">موصى به للجهاز الرئيسي</Badge>}
                description="عند إغلاق النافذة، تستمر المنظومة وخادم الشبكة في العمل بالخلفية بشريط المهام (بجانب الساعة) حتى لا ينقطع اتصال الأجهزة الأخرى بالشبكة."
              />

              <SettingBlock
                title="مهلة الجلسة عند عدم النشاط"
                icon={Clock}
                badge={<Badge tone="info">أمان المستخدم</Badge>}
                description="يتم تسجيل خروج المستخدم تلقائياً عند ترك النظام دون نشاط أو حركة (حتى وإن تم إغلاق البرنامج وإعادة فتحه لاحقاً)."
                action={
                  <Select
                    aria-label="مهلة الجلسة"
                    disabled={!canManage}
                    value={sessionTimeoutHours}
                    onChange={(e) => setSessionTimeoutHours(Number(e.target.value))}
                    className="sm:w-64"
                  >
                    <option value={1}>1 ساعة</option>
                    <option value={2}>ساعتان (2h)</option>
                    <option value={3}>3 ساعات (الافتراضي - موصى به)</option>
                    <option value={4}>4 ساعات</option>
                    <option value={6}>6 ساعات</option>
                    <option value={8}>8 ساعات (يوم عمل كامل)</option>
                  </Select>
                }
              />

              <SettingBlock
                title="قاعدة البيانات المشتركة على الشبكة"
                icon={Database}
                description="قم باختيار مجلد مشترك على الشبكة لربط عدة أجهزة معاً لتعمل على نفس النظام."
                action={
                  <Button variant="secondary" size="sm" icon={FolderOpen} disabled={!canManage} onClick={handleChangeDbPath}>
                    تغيير مسار قاعدة البيانات
                  </Button>
                }
              >
                <PathValue>{dbPath}</PathValue>
              </SettingBlock>

              <SettingBlock
                title="مسار حفظ سجل الصادر"
                icon={FolderOpen}
                description="قم باختيار المجلد الذي سيتم حفظ الفواتير فيه بصيغة PDF تلقائياً عند اعتمادها."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={FolderOpen}
                    disabled={!canManage}
                    onClick={() => {
                      toast.info(
                        'حفظ سجل الصادر التلقائي محلياً غير مدعوم في متصفح الويب. يمكنك تنزيل ومشاركة الفواتير مباشرة كـ PDF.'
                      );
                    }}
                  >
                    تغيير المسار
                  </Button>
                }
              >
                <PathValue>{appSettings.outboundLogPath || 'لم يتم التحديد'}</PathValue>
              </SettingBlock>

              {canManage && <LocalPrintBridgeCard />}
            </div>
          </Card>

          <AppearanceSettingsCard
            brandAccent={appSettings.brandAccent}
            onChangeBrandAccent={(accent) => setAppSettings({ ...appSettings, brandAccent: accent })}
            canManageBrand={canManage}
            isReadOnly={isReadOnly}
          />
          <IndustryProfileCard canManage={canManage && !isReadOnly} />
          <PublicProfileCard canManage={canManage && !isReadOnly} />
        </>
      )}
    </PageContainer>
  );
};
