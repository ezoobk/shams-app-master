import React, { useState } from 'react';
import { AlertCircle, Save } from 'lucide-react';
import { setAdminTenantPricing, type AdminPlanView, type AdminTenantSummary } from '../../../api/superAdminApi';
import { Button } from '../../../components/ui/Button';
import { Field, Input, MultilineInput } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { BILLING_CYCLE_LABELS_AR, BILLING_CYCLES, priceForCycle, type BillingCycle } from '../../../config/billingCycles';
import { planBillingCycles } from '../../../config/planPricing';

interface TenantPricingModalProps {
  tenant: AdminTenantSummary;
  /** The company's current plan; null when it is not in the list. */
  plan: AdminPlanView | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const formatPrice = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });

/**
 * The company's own price per cycle (founding customers, special deals). It stays until removed, even
 * when the plan's prices change, and does not follow the company to another plan.
 */
export const TenantPricingModal: React.FC<TenantPricingModalProps> = ({ tenant, plan, onClose, onSaved }) => {
  const cycles: BillingCycle[] = plan ? planBillingCycles(plan) : [...BILLING_CYCLES];
  const [values, setValues] = useState<Record<BillingCycle, string>>(() => {
    const out = {} as Record<BillingCycle, string>;
    for (const c of BILLING_CYCLES) {
      const v = tenant.customPrices?.[c];
      out[c] = v === undefined ? '' : String(v);
    }
    return out;
  });
  const [note, setNote] = useState(tenant.customPriceNote ?? '');
  const [setupFeePaid, setSetupFeePaid] = useState(tenant.setupFeePaid ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const customPrices: Partial<Record<BillingCycle, number>> = {};
    for (const c of BILLING_CYCLES) {
      const text = values[c].trim();
      if (text === '') continue;
      const n = Number(text);
      if (!Number.isFinite(n) || n < 0) {
        setError(`سعر «${BILLING_CYCLE_LABELS_AR[c]}» غير صالح.`);
        return;
      }
      customPrices[c] = n;
    }
    setError('');
    setSaving(true);
    const res = await setAdminTenantPricing(tenant.id, {
      customPrices,
      note: note.trim(),
      setupFeePaid: plan && plan.setupFee > 0 ? setupFeePaid : undefined,
    });
    setSaving(false);
    if (!res.success) {
      setError(res.error || 'تعذر حفظ السعر.');
      return;
    }
    await onSaved();
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      closeOnBackdrop={false}
      title={`سعر خاص: ${tenant.name}`}
      description={`على باقة «${tenant.planNameAr}». اترك الحقل فارغاً ليُستخدم سعر الباقة.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="tenant-pricing-form" icon={Save} loading={saving}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="tenant-pricing-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {cycles.map((c) => (
            <Field
              key={c}
              label={BILLING_CYCLE_LABELS_AR[c]}
              hint={plan ? `سعر الباقة: ${formatPrice(priceForCycle(plan, c))} ${plan.currency}` : undefined}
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
                  placeholder={plan ? formatPrice(priceForCycle(plan, c)) : ''}
                  className="text-end tabular-nums"
                  value={values[c]}
                  onChange={(e) => setValues((prev) => ({ ...prev, [c]: e.target.value }))}
                />
              )}
            </Field>
          ))}
        </div>
        <Field label="السبب" hint="مثل: عميل مؤسس، عرض خاص. يظهر في سجل التدقيق.">
          {({ id, describedBy }) => (
            <MultilineInput id={id} aria-describedby={describedBy} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          )}
        </Field>
        {plan && plan.setupFee > 0 && (
          <label className="flex items-center gap-2 text-sm text-ink cursor-pointer min-h-11">
            <input
              type="checkbox"
              checked={setupFeePaid}
              onChange={(e) => setSetupFeePaid(e.target.checked)}
              className="w-4 h-4 accent-brand-primary"
            />
            رسوم الإعداد ({formatPrice(plan.setupFee)} {plan.currency}) مسدّدة أو معفاة لهذه الشركة
          </label>
        )}
        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
};
