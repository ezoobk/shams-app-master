import React, { useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Save } from 'lucide-react';
import { updateAdminPlan, type AdminPlanView } from '../../../api/superAdminApi';
import { Button } from '../../../components/ui/Button';
import { Field, Input } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { BILLING_CYCLE_LABELS_AR, BILLING_CYCLE_MONTHS, type BillingCycle } from '../../../config/billingCycles';
import { FEATURE_LABELS_AR, type FeatureKey } from '../../../config/featureMap';
import {
  EDITABLE_PLAN_FEATURES,
  isDeviceModuleOrphaned,
  mergePlanFeatures,
  planChangeWarnings,
} from '../../../config/planEditing';
import { TRIAL_PLAN_CODE } from '../../../config/planMarketing';
import { formatStorageMb } from '../../Billing/formatStorage';

interface PlanEditorModalProps {
  plan: AdminPlanView;
  onClose: () => void;
  onSaved: (planName: string) => Promise<void>;
}

const PRICE_FIELDS = [
  ['priceMonthly', 'monthly'],
  ['priceQuarterly', 'quarterly'],
  ['priceSemiannual', 'semiannual'],
  ['priceYearly', 'yearly'],
] as const satisfies ReadonlyArray<readonly [keyof AdminPlanView, BillingCycle]>;

const LIMIT_FIELDS = [
  { key: 'maxUsers', label: 'المستخدمون', min: 1, module: null },
  { key: 'maxEmployees', label: 'الموظفون', min: 0, module: 'hr' },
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
export const PlanEditorModal: React.FC<PlanEditorModalProps> = ({ plan, onClose, onSaved }) => {
  const [nameAr, setNameAr] = useState(plan.nameAr);
  const [nameEn, setNameEn] = useState(plan.nameEn);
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
  const warnings = planChangeWarnings(
    plan,
    { ...nextLimits, features: mergePlanFeatures(plan.features, features) },
    plan.usage
  );
  const pricesChanged = PRICE_FIELDS.some(([key]) => Number(prices[key]) !== plan[key]);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDeviceModuleOrphaned(features)) {
      setError('ربط أجهزة البصمة يحتاج وحدة الموارد البشرية في الباقة نفسها.');
      return;
    }
    setError('');
    if (warnings.length > 0 && !awaitingConfirm) {
      setAcknowledged(warningsKey);
      warningsRef.current?.scrollIntoView({ block: 'nearest' });
      return;
    }
    setSaving(true);
    const res = await updateAdminPlan(plan.code, {
      nameAr: nameAr.trim(),
      nameEn: nameEn.trim(),
      priceMonthly: Number(prices.priceMonthly),
      priceQuarterly: Number(prices.priceQuarterly),
      priceSemiannual: Number(prices.priceSemiannual),
      priceYearly: Number(prices.priceYearly),
      ...nextLimits,
      features,
      updatedAt: plan.updatedAt,
      reason: reason.trim() || undefined,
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
      title={`تعديل: ${plan.nameAr}`}
      description={plan.code === TRIAL_PLAN_CODE ? 'التجربة المجانية للشركات الجديدة تعمل على هذه الباقة.' : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="plan-editor-form" icon={Save} loading={saving}>
            {awaitingConfirm ? 'تأكيد الحفظ' : 'حفظ الباقة'}
          </Button>
        </>
      }
    >
      <form id="plan-editor-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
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

        <fieldset>
          <legend className="font-bold text-ink text-sm mb-2">الأسعار ({plan.currency})</legend>
          <div className="grid grid-cols-2 gap-3">
            {PRICE_FIELDS.map(([key, cycle]) => (
              <Field
                key={key}
                label={BILLING_CYCLE_LABELS_AR[cycle]}
                required
                hint={cycleHint(Number(prices.priceMonthly), Number(prices[key]), cycle)}
              >
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    type="number"
                    inputMode="decimal"
                    dir="ltr"
                    min={1}
                    max={1000000}
                    step="0.001"
                    className="text-end tabular-nums"
                    value={prices[key]}
                    onChange={(e) => setPrices((prev) => ({ ...prev, [key]: e.target.value }))}
                    required
                  />
                )}
              </Field>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-bold text-ink text-sm">الحدود</legend>
          <p className="text-xs text-ink-muted mb-2">اترك الحقل فارغاً ليكون غير محدود.</p>
          <div className="grid grid-cols-2 gap-3">
            {LIMIT_FIELDS.map(({ key, label, min, module }) => {
              const value = nextLimits[key];
              const hint =
                module && !features.includes(module)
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

        <Field label="سبب التعديل (اختياري)" hint="يُسجّل في سجل التدقيق مع القيم القديمة والجديدة.">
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
