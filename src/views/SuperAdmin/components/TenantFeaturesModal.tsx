import React, { useState } from 'react';
import type { AdminTenantSummary } from '../../../api/superAdminApi';
import {
  applyFeatureOverrides,
  FEATURE_LABELS_AR,
  SELLABLE_FEATURES,
  type FeatureKey,
} from '../../../config/featureMap';

type OverrideMode = 'plan' | 'add' | 'remove';

export interface TenantFeaturesModalProps {
  tenant: AdminTenantSummary;
  busy: boolean;
  onClose: () => void;
  onSave: (payload: { add: FeatureKey[]; remove: FeatureKey[]; reason?: string }) => void;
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
  const planFeatures = tenant.planFeatures ?? [];

  const add = SELLABLE_FEATURES.filter((k) => modes[k] === 'add' && !planFeatures.includes(k));
  const remove = SELLABLE_FEATURES.filter((k) => modes[k] === 'remove' && planFeatures.includes(k));
  const effective = applyFeatureOverrides(planFeatures, { add, remove });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({ add, remove, reason: reason.trim() || undefined });
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl"
        data-testid="tenant-features-modal"
      >
        <div>
          <h3 className="text-lg font-black text-slate-800">الوحدات المفعّلة: {tenant.name}</h3>
          <p className="text-xs text-slate-500 mt-1">
            الباقة الحالية <span className="font-bold uppercase">{tenant.planCode}</span>. التعديلات هنا تبقى
            سارية حتى عند تغيير الباقة.
          </p>
        </div>
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {SELLABLE_FEATURES.map((key) => {
            const inPlan = planFeatures.includes(key);
            const on = effective.includes(key);
            return (
              <li key={key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-800">{FEATURE_LABELS_AR[key]}</div>
                  <div className="text-[11px] text-slate-500">
                    {inPlan ? 'ضمن الباقة' : 'خارج الباقة'} ·{' '}
                    <span className={on ? 'text-emerald-700 font-bold' : 'text-slate-400 font-bold'}>
                      {on ? 'مفعّلة' : 'غير مفعّلة'}
                    </span>
                  </div>
                </div>
                <select
                  value={modes[key]}
                  aria-label={FEATURE_LABELS_AR[key]}
                  onChange={(e) => setModes((prev) => ({ ...prev, [key]: e.target.value as OverrideMode }))}
                  className="min-h-[36px] border border-slate-300 rounded-xl px-2 py-1.5 text-xs bg-white sm:w-44"
                >
                  <option value="plan">حسب الباقة</option>
                  {inPlan ? (
                    <option value="remove">إيقاف لهذه الشركة</option>
                  ) : (
                    <option value="add">تفعيل إضافي (خارج الباقة)</option>
                  )}
                </select>
              </li>
            );
          })}
        </ul>
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="سبب التعديل (يُسجّل في سجل التدقيق - اختياري)"
          className="w-full min-h-[38px] border border-slate-300 rounded-xl p-2.5 text-sm"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[38px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            حفظ الوحدات
          </button>
        </div>
      </form>
    </div>
  );
};
