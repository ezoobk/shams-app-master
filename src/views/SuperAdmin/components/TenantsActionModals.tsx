import React from 'react';
import { Ban, Save } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../../components/ui/Field';
import type { AdminPlanView, AdminTenantSummary } from '../../../api/superAdminApi';
import type { BillingCycle } from '../../../api/subscriptionApi';

interface TenantsActionModalsProps {
  freezeTarget: AdminTenantSummary | null;
  freezeReason: string;
  onFreezeReasonChange: (val: string) => void;
  onCloseFreeze: () => void;
  onConfirmFreeze: (e: React.FormEvent) => void;
  planTarget: AdminTenantSummary | null;
  plans: AdminPlanView[];
  nextPlan: 'starter' | 'pro' | 'enterprise';
  onNextPlanChange: (val: 'starter' | 'pro' | 'enterprise') => void;
  nextCycle: BillingCycle;
  onNextCycleChange: (val: BillingCycle) => void;
  openEnded: boolean;
  onOpenEndedChange: (val: boolean) => void;
  customDays: string;
  onCustomDaysChange: (val: string) => void;
  planReason: string;
  onPlanReasonChange: (val: string) => void;
  onClosePlan: () => void;
  onSavePlan: (e: React.FormEvent) => void;
  busyId: string | null;
}

/** Tenant freeze and plan upgrade modals on the shared Modal (Escape and focus handled there). */
export const TenantsActionModals: React.FC<TenantsActionModalsProps> = ({
  freezeTarget,
  freezeReason,
  onFreezeReasonChange,
  onCloseFreeze,
  onConfirmFreeze,
  planTarget,
  plans,
  nextPlan,
  onNextPlanChange,
  nextCycle,
  onNextCycleChange,
  openEnded,
  onOpenEndedChange,
  customDays,
  onCustomDaysChange,
  planReason,
  onPlanReasonChange,
  onClosePlan,
  onSavePlan,
  busyId,
}) => {
  return (
    <>
      <Modal
        isOpen={Boolean(freezeTarget)}
        onClose={onCloseFreeze}
        size="sm"
        title={freezeTarget ? `تجميد شركة: ${freezeTarget.name}` : 'تجميد شركة'}
        description="سيُمنع موظفو الشركة من الدخول والتعديل وتُسجل العملية في سجل تدقيق المنصة."
        footer={
          <>
            <Button variant="secondary" onClick={onCloseFreeze}>
              إلغاء
            </Button>
            <Button
              type="submit"
              form="tenant-freeze-form"
              variant="danger"
              icon={Ban}
              loading={freezeTarget ? busyId === freezeTarget.id : false}
            >
              تأكيد التجميد
            </Button>
          </>
        }
      >
        <form id="tenant-freeze-form" onSubmit={onConfirmFreeze}>
          <Field label="سبب التجميد" required>
            {({ id }) => (
              <Textarea
                id={id}
                data-autofocus
                required
                minLength={3}
                rows={3}
                value={freezeReason}
                onChange={(e) => onFreezeReasonChange(e.target.value)}
                placeholder="اكتب سبب التجميد بوضوح..."
              />
            )}
          </Field>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(planTarget)}
        onClose={onClosePlan}
        size="md"
        title={planTarget ? `ترقية / تعديل باقة: ${planTarget.name}` : 'تعديل الباقة'}
        footer={
          <>
            <Button variant="secondary" onClick={onClosePlan}>
              إلغاء
            </Button>
            <Button
              type="submit"
              form="tenant-plan-form"
              icon={Save}
              loading={planTarget ? busyId === planTarget.id : false}
            >
              حفظ التغييرات
            </Button>
          </>
        }
      >
        <form id="tenant-plan-form" onSubmit={onSavePlan} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="الباقة المستهدفة">
              {({ id }) => (
                <Select
                  id={id}
                  value={nextPlan}
                  onChange={(e) => onNextPlanChange(e.target.value as 'starter' | 'pro' | 'enterprise')}
                >
                  {plans.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.nameAr} ({p.maxUsers === null ? 'مستخدمون بلا حد' : `المستخدمون: ${p.maxUsers}`})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="دورة الفوترة">
              {({ id }) => (
                <Select id={id} value={nextCycle} onChange={(e) => onNextCycleChange(e.target.value as BillingCycle)}>
                  <option value="monthly">شهري</option>
                  <option value="quarterly">ربع سنوي</option>
                  <option value="semiannual">نصف سنوي</option>
                  <option value="yearly">سنوي</option>
                </Select>
              )}
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer select-none">
            <input
              type="checkbox"
              checked={openEnded}
              onChange={(e) => onOpenEndedChange(e.target.checked)}
              className="w-4 h-4 accent-brand-primary"
            />
            اشتراك مفتوح المدة (بدون تاريخ انتهاء)
          </label>
          {!openEnded && (
            <Field label="مدة التفعيل (بالأيام)">
              {({ id }) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  max={3650}
                  dir="ltr"
                  className="font-mono text-end"
                  value={customDays}
                  onChange={(e) => onCustomDaysChange(e.target.value)}
                />
              )}
            </Field>
          )}
          <Field label="ملاحظة إدارية (اختياري)">
            {({ id }) => (
              <Input
                id={id}
                type="text"
                value={planReason}
                onChange={(e) => onPlanReasonChange(e.target.value)}
                placeholder="ملاحظة إدارية لتعديل الباقة"
              />
            )}
          </Field>
        </form>
      </Modal>
    </>
  );
};
