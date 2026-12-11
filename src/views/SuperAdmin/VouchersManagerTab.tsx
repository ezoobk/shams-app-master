import React, { useState } from 'react';
import { Ticket, Copy, Check, AlertTriangle, PlusCircle } from 'lucide-react';
import {
  generateAdminVouchers,
  type AdminPlanView,
  type IssuedVoucherResult,
  type VoucherRecordView,
} from '../../api/superAdminApi';
import type { BillingCycle } from '../../api/subscriptionApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import { VouchersCardsGrid } from './components/VouchersCardsGrid';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Field, Input, Select } from '../../components/ui/Field';

interface VouchersManagerTabProps {
  vouchers: VoucherRecordView[];
  plans: AdminPlanView[];
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const VouchersManagerTab: React.FC<VouchersManagerTabProps> = ({
  vouchers,
  plans,
  viewMode,
  onViewModeChange,
  onRefresh,
  onNotify,
}) => {
  const [planCode, setPlanCode] = useState<'starter' | 'pro' | 'enterprise'>('pro');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [durationDays, setDurationDays] = useState('30');
  const [count, setCount] = useState('1');
  const [submitting, setSubmitting] = useState(false);

  const [freshVouchers, setFreshVouchers] = useState<IssuedVoucherResult[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(label);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي إلى الحافظة.', true);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const parsedDays = Number.parseInt(durationDays, 10);
    const parsedCount = Number.parseInt(count, 10);
    const res = await generateAdminVouchers({
      planCode,
      billingCycle,
      durationDays: Number.isFinite(parsedDays) && parsedDays > 0 ? parsedDays : undefined,
      count: Number.isFinite(parsedCount) && parsedCount > 0 ? Math.min(parsedCount, 20) : 1,
    });
    setSubmitting(false);

    if (!res.success || !res.data) {
      onNotify(res.error || 'تعذر توليد أكواد القسائم.', true);
      return;
    }
    setFreshVouchers(res.data);
    onNotify(`تم توليد ${res.data.length} قسيمة مشفرة بنجاح.`);
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <Card as="section">
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-bold text-ink text-base">
              <Ticket className="w-5 h-5 text-brand-ink shrink-0" aria-hidden="true" />
              توليد أكواد قسائم التفعيل المشفرة
            </h2>
            <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Field label="الباقة">
              {({ id }) => (
                <Select
                  id={id}
                  value={planCode}
                  onChange={(e) => setPlanCode(e.target.value as 'starter' | 'pro' | 'enterprise')}
                >
                  {plans.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.nameAr}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="الدورة">
              {({ id }) => (
                <Select id={id} value={billingCycle} onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}>
                  <option value="monthly">شهري</option>
                  <option value="quarterly">ربع سنوي</option>
                  <option value="semiannual">نصف سنوي</option>
                  <option value="yearly">سنوي</option>
                </Select>
              )}
            </Field>
            <Field label="الأيام">
              {({ id }) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  max={3650}
                  dir="ltr"
                  className="font-mono text-end"
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                />
              )}
            </Field>
            <Field label="العدد (1-20)">
              {({ id }) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  max={20}
                  dir="ltr"
                  className="font-mono text-end"
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                />
              )}
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" icon={PlusCircle} loading={submitting}>
              {submitting ? 'جارٍ التوليد...' : 'توليد قسائم جديدة'}
            </Button>
          </div>
        </form>
      </Card>

      {freshVouchers.length > 0 && (
        <section role="status" className="bg-warning-soft rounded-card p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-warning-ink font-bold text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              تنبيه أمني: تظهر الأكواد الكاملة الآن لمرة واحدة فقط ولن يمكن استرجاعها لاحقاً (يُحفظ الهاش فقط).
            </p>
            <Button
              size="sm"
              icon={copiedCode === 'ALL' ? Check : Copy}
              onClick={() => void handleCopy(freshVouchers.map((v) => v.code).join('\n'), 'ALL')}
            >
              {copiedCode === 'ALL' ? 'تم النسخ' : 'نسخ الكل'}
            </Button>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {freshVouchers.map((v) => (
              <li
                key={v.id}
                className="bg-surface-card rounded-control px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-mono font-bold text-ink text-xs sm:text-sm tracking-wider break-all" dir="ltr">
                    {v.code}
                  </p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    <span className="uppercase">{v.planCode}</span> • {v.durationDays} يوماً
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={copiedCode === v.id ? Check : Copy}
                  className="shrink-0"
                  onClick={() => void handleCopy(v.code, v.id)}
                >
                  {copiedCode === v.id ? 'تم' : 'نسخ'}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {viewMode === 'table' ? (
        <Card flush>
          {vouchers.length === 0 ? (
            <p className="p-8 text-center text-ink-muted text-sm">لا توجد قسائم مسجلة حتى الآن.</p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full text-start text-sm min-w-[44rem]">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-muted text-xs text-ink-muted">
                    <th className="py-3 px-4 text-start">البادئة المميزة</th>
                    <th className="py-3 px-3 text-start">الباقة والمدة</th>
                    <th className="py-3 px-3 text-start">الحالة</th>
                    <th className="py-3 px-3 text-start">الشركة المستفيدة</th>
                    <th className="py-3 px-4 text-start">تاريخ الإنشاء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {vouchers.map((v) => (
                    <tr key={v.id} className="hover:bg-surface-muted/50">
                      <td className="py-3 px-4 font-mono font-bold text-ink">
                        <bdi>{v.codePrefix}••••</bdi>
                      </td>
                      <td className="py-3 px-3 text-ink tabular-nums">
                        <span className="font-bold uppercase">{v.planCode}</span> ({v.durationDays} يوم)
                      </td>
                      <td className="py-3 px-3">
                        {v.isRedeemed ? <Badge>مستخدمة</Badge> : <Badge tone="success">متاحة للتفعيل</Badge>}
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted">
                        {v.redeemedTenantName ? `${v.redeemedTenantName} (${v.redeemedTenantSlug})` : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-ink-muted tabular-nums">
                        {new Date(v.createdAt).toLocaleDateString('ar-LY')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <VouchersCardsGrid vouchers={vouchers} />
      )}
    </div>
  );
};
