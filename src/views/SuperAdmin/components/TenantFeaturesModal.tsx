import React, { useState } from 'react';
import { Save } from 'lucide-react';
import type { AdminTenantSummary, TenantFeaturesPayload } from '../../../api/superAdminApi';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Field, MultilineInput, Select } from '../../../components/ui/Field';
import {
  applyFeatureOverrides,
  FEATURE_LABELS_AR,
  SELLABLE_FEATURES,
  withActivityFeatures,
  type FeatureKey,
} from '../../../config/featureMap';
import { INDUSTRY_KEYS, INDUSTRY_PROFILES, isIndustryKey } from '../../../config/industryProfiles';

type OverrideMode = 'plan' | 'add' | 'remove';

export interface TenantFeaturesModalProps {
  tenant: AdminTenantSummary;
  busy: boolean;
  onClose: () => void;
  onSave: (payload: TenantFeaturesPayload) => void;
}

function initialModes(tenant: AdminTenantSummary): Record<FeatureKey, OverrideMode> {
  const modes = {} as Record<FeatureKey, OverrideMode>;
  for (const key of SELLABLE_FEATURES) {
    modes[key] = tenant.featureOverrides?.add?.includes(key)
      ? 'add'
      : tenant.featureOverrides?.remove?.includes(key)
        ? 'remove'
        : 'plan';
  }
  return modes;
}

/**
 * Super-admin editor for a tenant's per-module overrides: enable a module the plan lacks (sold
 * separately) or switch off a module the plan includes. Overrides survive plan changes.
 */
export const TenantFeaturesModal: React.FC<TenantFeaturesModalProps> = ({ tenant, busy, onClose, onSave }) => {
  const [modes, setModes] = useState<Record<FeatureKey, OverrideMode>>(() => initialModes(tenant));
  const [reason, setReason] = useState('');
  const [industry, setIndustry] = useState(tenant.industry ?? '');
  // What the plan opens for this activity, before the company's own changes.
  const planFeatures = withActivityFeatures(tenant.planFeatures ?? [], industry);

  const add = SELLABLE_FEATURES.filter((k) => modes[k] === 'add' && !planFeatures.includes(k));
  const remove = SELLABLE_FEATURES.filter((k) => modes[k] === 'remove' && planFeatures.includes(k));
  const effective = applyFeatureOverrides(planFeatures, { add, remove }, industry);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({ add, remove, ...(isIndustryKey(industry) ? { industry } : {}), reason: reason.trim() || undefined });
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={`النشاط والوحدات: ${tenant.name}`}
      description={
        <>
          الباقة الحالية <span className="font-bold uppercase">{tenant.planCode}</span>. التعديلات هنا تبقى سارية حتى
          عند تغيير الباقة.
        </>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="tenant-features-form" icon={Save} loading={busy}>
            حفظ
          </Button>
        </>
      }
    >
      <form id="tenant-features-form" onSubmit={handleSubmit} className="space-y-4" data-testid="tenant-features-modal">
        <Field label="نوع النشاط" hint="بعض الباقات تفتح أمر العمل المفتوح لشركات المقاولات فقط.">
          {({ id, describedBy }) => (
            <Select id={id} aria-describedby={describedBy} value={industry} onChange={(e) => setIndustry(e.target.value)}>
              {!isIndustryKey(tenant.industry) && <option value="">غير محدد</option>}
              {INDUSTRY_KEYS.map((key) => (
                <option key={key} value={key}>
                  {INDUSTRY_PROFILES[key].labelAr}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <ul className="divide-y divide-border-subtle border border-border-subtle rounded-control">
          {SELLABLE_FEATURES.map((key) => {
            const inPlan = planFeatures.includes(key);
            const on = effective.includes(key);
            return (
              <li key={key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">{FEATURE_LABELS_AR[key]}</p>
                  <p className="text-xs text-ink-muted">
                    {inPlan ? 'ضمن الباقة' : 'خارج الباقة'} ·{' '}
                    <span className={on ? 'text-success-ink font-bold' : 'text-ink-muted font-bold'}>
                      {on ? 'مفعّلة' : 'غير مفعّلة'}
                    </span>
                  </p>
                </div>
                <Select
                  value={modes[key]}
                  aria-label={FEATURE_LABELS_AR[key]}
                  onChange={(e) => setModes((prev) => ({ ...prev, [key]: e.target.value as OverrideMode }))}
                  className="sm:w-52"
                >
                  <option value="plan">حسب الباقة</option>
                  {inPlan ? (
                    <option value="remove">إيقاف لهذه الشركة</option>
                  ) : (
                    <option value="add">تفعيل إضافي (خارج الباقة)</option>
                  )}
                </Select>
              </li>
            );
          })}
        </ul>
        <Field label="سبب التعديل (اختياري)" hint="يُسجّل في سجل التدقيق.">
          {({ id, describedBy }) => (
            <MultilineInput
              id={id}
              aria-describedby={describedBy}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
};
