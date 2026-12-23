import React, { useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Save } from 'lucide-react';
import { createAdminPlan, updateAdminPlan, type AdminPlanBody, type AdminPlanView } from '../../../api/superAdminApi';
import { Button } from '../../../components/ui/Button';
import { Field, Input } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { BILLING_CYCLE_LABELS_AR, BILLING_CYCLE_MONTHS, BILLING_CYCLES, type BillingCycle } from '../../../config/billingCycles';
import { FEATURE_LABELS_AR, type FeatureKey } from '../../../config/featureMap';
import {
  EDITABLE_PLAN_FEATURES,
  isDeviceModuleOrphaned,
  mergePlanFeatures,
  PLAN_CODE_PATTERN,
  planChangeWarnings,
} from '../../../config/planEditing';
import { TRIAL_PLAN_CODE } from '../../../config/planMarketing';
import { formatStorageMb } from '../../Billing/formatStorage';

interface PlanEditorModalProps {
  /** The plan to edit, or the one a new plan starts from (copy); null starts a blank plan. */
  plan: AdminPlanView | null;
  /** `create` makes a new plan (blank or a copy of `plan`); `edit` changes `plan` itself. */
  mode: 'edit' | 'create';
  onClose: () => void;
  onSaved: (planName: string) => Promise<void>;
}

const BLANK_PLAN: AdminPlanView = {
  code: '',
  nameAr: '',
  nameEn: '',
  priceMonthly: 0,
  priceQuarterly: 0,
  priceSemiannual: 0,
  priceYearly: 0,
  currency: 'د.ل',
  maxUsers: 3,
  maxDevices: 0,
  maxEmployees: 0,
  maxStorageMb: 1024,
  features: ['core', 'customers', 'suppliers'],
  sortOrder: 0,
  descriptionAr: '',
  badgeAr: '',
  isPublic: true,
  isActive: true,
  billingCycles: ['monthly', 'yearly'],
  setupFee: 0,
  setupFeeWaivedCycles: [],
  updatedAt: '',
  usage: { tenantsCount: 0, pendingReceiptsCount: 0, peakUsers: 0, peakEmployees: 0, peakDevices: 0, peakStorageMb: 0 },
};

const PRICE_FIELDS = [
  ['priceMonthly', 'monthly'],
  ['priceQuarterly', 'quarterly'],
  ['priceSemiannual', 'semiannual'],
  ['priceYearly', 'yearly'],
] as const satisfies ReadonlyArray<readonly [keyof AdminPlanView, BillingCycle]>;

const LIMIT_FIELDS = [
  { key: 'maxUsers', label: 'المستخدمون', min: 1, module: null },
  { key: 'maxEmployees', label: 'الموظفون', min: 0, module: 'attendance' },
  { key: 'maxDevices', label: 'أجهزة البصمة', min: 0, module: 'zkteco' },
  { key: 'maxStorageMb', label: 'التخزين (ميجابايت)', min: 1, module: null },
] as const;

type PriceKey = (typeof PRICE_FIELDS)[number][0];
type LimitKey = (typeof LIMIT_FIELDS)[number]['key'];

const toText = (n: number | null) => (n === null ? '' : String(n));
const toLimit = (text: string) => (text.trim() === '' ? null : Number(text));

/** Ref for messages that appear below the fold of the scrolling form. */
const revealOnMount = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest' });

/** How a longer cycle compares with paying monthly, so a mistyped price stands out. */
function cycleHint(monthly: number, price: number, cycle: BillingCycle): string | undefined {
  const full = monthly * BILLING_CYCLE_MONTHS[cycle];
  if (cycle === 'monthly' || full <= 0 || price <= 0) return undefined;
  const percent = Math.round(((full - price) / full) * 100);
  if (percent > 0) return `أوفر من الشهري بنسبة ${percent}%`;
  return percent < 0 ? `أغلى من الشهري بنسبة ${-percent}%` : 'مساوٍ للشهري';
}

/** Edits a plan's names, prices, limits and modules; shows what current subscribers will notice. */
export const PlanEditorModal: React.FC<PlanEditorModalProps> = ({ plan: source, mode, onClose, onSaved }) => {
  const plan = source ?? BLANK_PLAN;
  const creating = mode === 'create';
  const [code, setCode] = useState(creating && source ? `${source.code}-2`.slice(0, 32) : '');
  const [nameAr, setNameAr] = useState(creating && source ? `${plan.nameAr} (نسخة)` : plan.nameAr);
  const [nameEn, setNameEn] = useState(creating && source ? `${plan.nameEn} copy` : plan.nameEn);
  const [descriptionAr, setDescriptionAr] = useState(plan.descriptionAr);
  const [badgeAr, setBadgeAr] = useState(plan.badgeAr);
  const [isPublic, setIsPublic] = useState(creating ? false : plan.isPublic);
  const [sortOrder, setSortOrder] = useState(String(plan.sortOrder));
  const [cycles, setCycles] = useState<BillingCycle[]>(plan.billingCycles);
  const [setupFee, setSetupFee] = useState(String(plan.setupFee));
  const [waivedCycles, setWaivedCycles] = useState<BillingCycle[]>(plan.setupFeeWaivedCycles);
  const [keepFeatures, setKeepFeatures] = useState(true);
  const [keepPrices, setKeepPrices] = useState(true);
  const [prices, setPrices] = useState<Record<PriceKey, string>>({
    priceMonthly: String(plan.priceMonthly),
    priceQuarterly: String(plan.priceQuarterly),
    priceSemiannual: String(plan.priceSemiannual),
    priceYearly: String(plan.priceYearly),
  });
  const [limits, setLimits] = useState<Record<LimitKey, string>>({
    maxUsers: toText(plan.maxUsers),
    maxEmployees: toText(plan.maxEmployees),
    maxDevices: toText(plan.maxDevices),
    maxStorageMb: toText(plan.maxStorageMb),
  });
  const [features, setFeatures] = useState<FeatureKey[]>(() =>
    EDITABLE_PLAN_FEATURES.filter((f) => plan.features.includes(f))
  );
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const nextLimits = {
    maxUsers: toLimit(limits.maxUsers),
    maxEmployees: toLimit(limits.maxEmployees),
    maxDevices: toLimit(limits.maxDevices),
    maxStorageMb: toLimit(limits.maxStorageMb),
  };
  const subscribers = creating ? 0 : plan.usage.tenantsCount;
  const removedFeatures = creating ? [] : EDITABLE_PLAN_FEATURES.filter((f) => plan.features.includes(f) && !features.includes(f));
  const warnings = creating
    ? []
    : planChangeWarnings(
        plan,
        { ...nextLimits, features: mergePlanFeatures(plan.features, features) },
        plan.usage
      ).filter((w) => !(keepFeatures && removedFeatures.length > 0 && w.startsWith('ستُقفل لدى المشتركين')));
  const pricesChanged = !creating && PRICE_FIELDS.some(([key]) => Number(prices[key]) !== plan[key]);
  if (pricesChanged && plan.usage.pendingReceiptsCount > 0) {
    warnings.push(
      `توجد إيصالات بانتظار المراجعة لهذه الباقة (${plan.usage.pendingReceiptsCount}). راجعها أولاً، لأن فاتورتها تُحسب بالسعر الجديد.`
    );
  }

  // Saving with warnings takes a second click, after the warnings have been brought into view.
  const warningsKey = warnings.join('\n');
  const [acknowledged, setAcknowledged] = useState('');
  const warningsRef = useRef<HTMLDivElement>(null);
  const awaitingConfirm = warnings.length > 0 && acknowledged === warningsKey;

  const toggleFeature = (key: FeatureKey, on: boolean) =>
    setFeatures((prev) => (on ? [...prev, key] : prev.filter((f) => f !== key)));
  const toggleIn = (list: BillingCycle[], cycle: BillingCycle, on: boolean) =>
    on ? BILLING_CYCLES.filter((c) => c === cycle || list.includes(c)) : list.filter((c) => c !== cycle);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDeviceModuleOrphaned(features)) {
      setError('ربط أجهزة البصمة يحتاج الحضور أو الموارد البشرية في الباقة نفسها.');
      return;
    }
    if (creating && !PLAN_CODE_PATTERN.test(code.trim())) {
      setError('رمز الباقة: حروف لاتينية صغيرة وأرقام و - أو _، يبدأ بحرف (2 إلى 32).');
      return;
    }
    if (cycles.length === 0) {
      setError('اختر دورة دفع واحدة على الأقل.');
      return;
    }
    const missingPrice = PRICE_FIELDS.find(([key, cycle]) => cycles.includes(cycle) && !(Number(prices[key]) > 0));
    if (missingPrice) {
      setError(`أدخل سعر الدورة «${BILLING_CYCLE_LABELS_AR[missingPrice[1]]}».`);
      return;
    }
    setError('');
    if (warnings.length > 0 && !awaitingConfirm) {
      setAcknowledged(warningsKey);
      warningsRef.current?.scrollIntoView({ block: 'nearest' });
      return;
    }
    setSaving(true);
    const body: AdminPlanBody = {
      nameAr: nameAr.trim(),
      nameEn: nameEn.trim(),
      priceMonthly: Number(prices.priceMonthly) || 0,
      priceQuarterly: Number(prices.priceQuarterly) || 0,
      priceSemiannual: Number(prices.priceSemiannual) || 0,
      priceYearly: Number(prices.priceYearly) || 0,
      ...nextLimits,
      features,
      descriptionAr: descriptionAr.trim(),
      badgeAr: badgeAr.trim(),
      isPublic,
      billingCycles: cycles,
      setupFee: Number(setupFee) || 0,
      setupFeeWaivedCycles: waivedCycles,
      sortOrder: Math.max(0, Math.trunc(Number(sortOrder) || 0)),
      reason: reason.trim() || undefined,
    };
    const res = creating
      ? await createAdminPlan({ ...body, code: code.trim() })
      : await updateAdminPlan(plan.code, {
          ...body,
          updatedAt: plan.updatedAt,
          keepFeaturesForSubscribers: keepFeatures,
          keepPricesForSubscribers: keepPrices,
        });
    if (!res.success) {
      setSaving(false);
      setError(res.error || 'تعذر حفظ الباقة.');
      return;
    }
    await onSaved(nameAr.trim());
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      closeOnBackdrop={false}
      size="lg"
      title={creating ? (source ? `نسخ: ${source.nameAr}` : 'باقة جديدة') : `تعديل: ${plan.nameAr}`}
      description={
        creating
          ? 'تُنشأ الباقة مخفية عن صفحات الأسعار حتى تفعّل «ظاهرة للعملاء».'
          : plan.code === TRIAL_PLAN_CODE
            ? 'التجربة المجانية للشركات الجديدة تعمل على هذه الباقة.'
            : undefined
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="plan-editor-form" icon={Save} loading={saving}>
            {awaitingConfirm ? 'تأكيد الحفظ' : creating ? 'إنشاء الباقة' : 'حفظ الباقة'}
          </Button>
        </>
      }
    >
      <form id="plan-editor-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        {creating && (
          <Field label="رمز الباقة" required hint="بالإنجليزية الصغيرة، مثل workshop أو pro-2. لا يتغيّر بعد الإنشاء.">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                dir="ltr"
                value={code}
                onChange={(e) => setCode(e.target.value.toLowerCase())}
                maxLength={32}
                required
              />
            )}
          </Field>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="الاسم بالعربية" required>
            {({ id }) => (
              <Input id={id} value={nameAr} onChange={(e) => setNameAr(e.target.value)} minLength={2} maxLength={80} required />
            )}
          </Field>
          <Field label="الاسم بالإنجليزية" required>
            {({ id }) => (
              <Input
                id={id}
                dir="ltr"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                minLength={2}
                maxLength={80}
                required
              />
            )}
          </Field>
        </div>

        <Field label="وصف قصير يظهر للعملاء (اختياري)">
          {({ id }) => (
            <Input id={id} value={descriptionAr} onChange={(e) => setDescriptionAr(e.target.value)} maxLength={300} />
          )}
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="شارة (اختياري)" hint="مثل: الأكثر طلباً">
            {({ id, describedBy }) => (
              <Input id={id} aria-describedby={describedBy} value={badgeAr} onChange={(e) => setBadgeAr(e.target.value)} maxLength={40} />
            )}
          </Field>
          <Field label="ترتيب العرض" hint="الأصغر يظهر أولاً">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={0}
                max={1000}
                className="text-end tabular-nums"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              />
            )}
          </Field>
          <label className="flex items-center gap-2 self-end rounded-control border border-border-subtle px-3 min-h-11 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="w-4 h-4 accent-brand-primary"
            />
            ظاهرة للعملاء
          </label>
        </div>

        <fieldset>
          <legend className="font-bold text-ink text-sm">دورات الدفع والأسعار ({plan.currency})</legend>
          <p className="text-xs text-ink-muted mb-2">فعّل الدورات التي تُباع بها الباقة؛ الدورة غير المفعّلة لا تظهر للعملاء.</p>
          <div className="grid grid-cols-2 gap-3">
            {PRICE_FIELDS.map(([key, cycle]) => (
              <div key={key} className="space-y-1">
                <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cycles.includes(cycle)}
                    onChange={(e) => setCycles((prev) => toggleIn(prev, cycle, e.target.checked))}
                    className="w-4 h-4 accent-brand-primary"
                  />
                  {BILLING_CYCLE_LABELS_AR[cycle]}
                </label>
              <Field
                label={`سعر ${BILLING_CYCLE_LABELS_AR[cycle]}`}
                hint={cycles.includes(cycle) ? cycleHint(Number(prices.priceMonthly), Number(prices[key]), cycle) : 'غير معروضة للعملاء'}
              >
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    type="number"
                    inputMode="decimal"
                    dir="ltr"
                    min={0}
                    max={1000000}
                    step="0.001"
                    className="text-end tabular-nums"
                    value={prices[key]}
                    disabled={!cycles.includes(cycle)}
                    onChange={(e) => setPrices((prev) => ({ ...prev, [key]: e.target.value }))}
                    required={cycles.includes(cycle)}
                  />
                )}
              </Field>
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-bold text-ink text-sm">رسوم الإعداد</legend>
          <p className="text-xs text-ink-muted mb-2">
            تُدفع مرة واحدة مع أول دفعة للشركة الجديدة. الشركات المشتركة قبل إضافتها لا تُطالب بها.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="المبلغ" hint="0 = بلا رسوم">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  type="number"
                  inputMode="decimal"
                  dir="ltr"
                  min={0}
                  max={1000000}
                  step="0.001"
                  className="text-end tabular-nums"
                  value={setupFee}
                  onChange={(e) => setSetupFee(e.target.value)}
                />
              )}
            </Field>
            <div>
              <p className="text-sm font-medium text-ink mb-1">تُلغى عند الدفع</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {cycles.map((cycle) => (
                  <label key={cycle} className="flex items-center gap-2 text-sm text-ink cursor-pointer min-h-9">
                    <input
                      type="checkbox"
                      checked={waivedCycles.includes(cycle)}
                      disabled={!(Number(setupFee) > 0)}
                      onChange={(e) => setWaivedCycles((prev) => toggleIn(prev, cycle, e.target.checked))}
                      className="w-4 h-4 accent-brand-primary"
                    />
                    {BILLING_CYCLE_LABELS_AR[cycle]}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-bold text-ink text-sm">الحدود</legend>
          <p className="text-xs text-ink-muted mb-2">اترك الحقل فارغاً ليكون غير محدود.</p>
          <div className="grid grid-cols-2 gap-3">
            {LIMIT_FIELDS.map(({ key, label, min, module }) => {
              const value = nextLimits[key];
              const hint =
                module && !features.includes(module) && !(module === 'attendance' && features.includes('hr'))
                  ? 'الوحدة غير مشمولة في الباقة'
                  : value === null
                    ? 'غير محدود'
                    : key === 'maxStorageMb' && value >= 1024
                      ? formatStorageMb(value)
                      : undefined;
              return (
                <Field key={key} label={label} hint={hint}>
                  {({ id, describedBy }) => (
                    <Input
                      id={id}
                      aria-describedby={describedBy}
                      type="number"
                      inputMode="numeric"
                      dir="ltr"
                      min={min}
                      max={100000000}
                      step={1}
                      placeholder="∞"
                      className="text-end tabular-nums"
                      value={limits[key]}
                      onChange={(e) => setLimits((prev) => ({ ...prev, [key]: e.target.value }))}
                    />
                  )}
                </Field>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-bold text-ink text-sm mb-2">الوحدات المشمولة</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {EDITABLE_PLAN_FEATURES.map((key) => (
              <label
                key={key}
                className="flex items-center gap-2 rounded-control border border-border-subtle px-3 min-h-11 text-sm text-ink cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={features.includes(key)}
                  onChange={(e) => toggleFeature(key, e.target.checked)}
                  className="w-4 h-4 accent-brand-primary"
                />
                {FEATURE_LABELS_AR[key]}
              </label>
            ))}
          </div>
        </fieldset>

        {subscribers > 0 && (removedFeatures.length > 0 || pricesChanged) && (
          <fieldset className="rounded-control border border-border-subtle p-3 space-y-2">
            <legend className="font-bold text-ink text-sm px-1">المشتركون الحاليون ({subscribers})</legend>
            {removedFeatures.length > 0 && (
              <label className="flex items-start gap-2 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepFeatures}
                  onChange={(e) => setKeepFeatures(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-brand-primary"
                />
                <span>
                  يحتفظون بالوحدات المُزالة كإضافة خاصة لكل شركة:{' '}
                  {removedFeatures.map((f) => FEATURE_LABELS_AR[f]).join('، ')}
                </span>
              </label>
            )}
            {pricesChanged && (
              <label className="flex items-start gap-2 text-sm text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepPrices}
                  onChange={(e) => setKeepPrices(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-brand-primary"
                />
                <span>يحتفظون بسعرهم الحالي كسعر خاص (يمكن تعديله لاحقاً من صفحة الشركة).</span>
              </label>
            )}
          </fieldset>
        )}

        <Field label={creating ? 'ملاحظة (اختياري)' : 'سبب التعديل (اختياري)'} hint="يُسجّل في سجل التدقيق مع القيم القديمة والجديدة.">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
            />
          )}
        </Field>

        {warnings.length > 0 && (
          <div ref={warningsRef} role="status" className="rounded-control bg-warning-soft text-warning-ink p-3 text-xs">
            <p className="flex items-center gap-2 font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              قبل الحفظ، انتبه:
            </p>
            <ul className="mt-1 space-y-1 list-disc ps-5">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        {error && (
          <p
            ref={revealOnMount}
            role="alert"
            className="flex items-center gap-2 rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
};
