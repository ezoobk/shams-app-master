import React, { useState } from 'react';
import { BadgePercent } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import type { CheckoutBreakdown } from '../../config/planPricing';
import { Landmark, Ticket, AlertCircle, CheckCircle2, CreditCard, Wallet } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card, CardHeader } from '../../components/ui/Card';
import type { BankAccountInfo, BillingCycle, PaymentProviderDescriptor } from '../../api/subscriptionApi';
import { BankTransferSection } from './BankTransferSection';
import { VoucherRedeemSection } from './VoucherRedeemSection';

interface PaymentMethodsPanelProps {
  selectedPlanCode: string;
  selectedPlanNameAr: string;
  billingCycle: BillingCycle;
  expectedAmount: number;
  /** How the amount is made up (company price, setup fee, discount). */
  breakdown: CheckoutBreakdown;
  currency: string;
  bankAccounts: BankAccountInfo[];
  providers: PaymentProviderDescriptor[];
  appliedDiscountCode: string | null;
  discountBusy: boolean;
  discountError: string;
  onApplyDiscount: (code: string) => void;
  onClearDiscount: () => void;
  onActivatedOrSubmitted: () => Promise<void>;
}

const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });

export const PaymentMethodsPanel: React.FC<PaymentMethodsPanelProps> = ({
  selectedPlanCode,
  selectedPlanNameAr,
  billingCycle,
  expectedAmount,
  breakdown,
  currency,
  bankAccounts,
  providers,
  appliedDiscountCode,
  discountBusy,
  discountError,
  onApplyDiscount,
  onClearDiscount,
  onActivatedOrSubmitted,
}) => {
  const [codeText, setCodeText] = useState('');
  const [activeMethod, setActiveMethod] = useState<'bank_transfer' | 'voucher'>('bank_transfer');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSuccess = async (message: string) => {
    setFeedback({ type: 'success', text: message });
    await onActivatedOrSubmitted();
  };

  const handleError = (message: string) => {
    setFeedback({ type: 'error', text: message });
  };

  const comingSoonProviders = providers.filter((p) => p.isOnlineGateway);

  const methods = [
    { id: 'bank_transfer' as const, label: 'التحويل المصرفي', icon: Landmark },
    { id: 'voucher' as const, label: 'كود قسيمة (تفعيل فوري)', icon: Ticket },
  ];

  return (
    <Card>
      <CardHeader
        title="وسائل الدفع والتفعيل المعتمدة في ليبيا"
        icon={Wallet}
        description={
          <>
            الباقة المختارة للترقية/التجديد: <span className="font-semibold text-ink">{selectedPlanNameAr}</span> —
            القيمة المتوقعة:{' '}
            <span className="font-semibold text-brand-ink whitespace-nowrap">
              <span className="tabular-nums">{expectedAmount}</span> {currency}
            </span>
          </>
        }
        actions={
          <div
            className="flex flex-wrap rounded-control bg-surface-muted p-0.5 gap-0.5 w-full sm:w-auto"
            role="group"
            aria-label="طريقة الدفع"
          >
            {methods.map(({ id, label, icon: Icon }) => {
              const active = activeMethod === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setActiveMethod(id);
                    setFeedback(null);
                  }}
                  className={`h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-control text-xs font-semibold whitespace-nowrap transition-colors flex-1 sm:flex-initial cursor-pointer ${
                    active ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>
        }
      />

      <div className="space-y-5">
        <div className="rounded-control bg-surface-muted p-3 space-y-2 text-xs">
          <dl className="space-y-1">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">{breakdown.hasCustomPrice ? 'سعرك الخاص للدورة' : 'سعر الدورة'}</dt>
              <dd className="font-semibold text-ink tabular-nums inline-flex items-baseline gap-2">
                {breakdown.hasCustomPrice && breakdown.planAmount !== breakdown.listAmount && (
                  <s className="text-ink-muted font-normal">
                    <bdi>{fmt(breakdown.planAmount)}</bdi>
                  </s>
                )}
                <span>
                  <bdi>{fmt(breakdown.listAmount)}</bdi> {currency}
                </span>
              </dd>
            </div>
            {breakdown.setupFeeAmount > 0 && (
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">رسوم الإعداد (مرة واحدة)</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {fmt(breakdown.setupFeeAmount)} {currency}
                </dd>
              </div>
            )}
            {breakdown.discountAmount > 0 && (
              <div className="flex justify-between gap-3 text-success-ink">
                <dt>خصم ({appliedDiscountCode})</dt>
                <dd className="font-semibold tabular-nums">
                  − {fmt(breakdown.discountAmount)} {currency}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t border-border-subtle pt-1 text-sm">
              <dt className="font-bold text-ink">المطلوب</dt>
              <dd className="font-bold text-brand-ink tabular-nums">
                {fmt(breakdown.total)} {currency}
              </dd>
            </div>
          </dl>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (codeText.trim()) onApplyDiscount(codeText.trim());
            }}
          >
            <BadgePercent className="w-4 h-4 text-ink-muted" aria-hidden="true" />
            {appliedDiscountCode ? (
              <>
                <span className="text-ink">
                  كود الخصم: <bdi dir="ltr" className="font-semibold">{appliedDiscountCode}</bdi>
                </span>
                <Button type="button" size="sm" variant="ghost" onClick={onClearDiscount}>
                  إزالة
                </Button>
              </>
            ) : (
              <>
                <Input
                  aria-label="كود الخصم"
                  placeholder="كود خصم (اختياري)"
                  dir="ltr"
                  className="max-w-48 h-9"
                  value={codeText}
                  onChange={(e) => setCodeText(e.target.value.toUpperCase())}
                  maxLength={32}
                />
                <Button type="submit" size="sm" variant="secondary" loading={discountBusy} disabled={!codeText.trim()}>
                  تطبيق
                </Button>
              </>
            )}
            {discountError && (
              <span role="alert" className="text-danger-ink w-full">
                {discountError}
              </span>
            )}
          </form>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2.5 rounded-control px-4 py-3 text-xs font-semibold ${
              feedback.type === 'success' ? 'bg-success-soft text-success-ink' : 'bg-danger-soft text-danger-ink'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {activeMethod === 'bank_transfer' ? (
          <BankTransferSection
            selectedPlanCode={selectedPlanCode}
            billingCycle={billingCycle}
            expectedAmount={expectedAmount}
            discountCode={appliedDiscountCode}
            currency={currency}
            bankAccounts={bankAccounts}
            onSuccess={handleSuccess}
            onError={handleError}
          />
        ) : (
          <VoucherRedeemSection onSuccess={handleSuccess} onError={handleError} />
        )}

        {comingSoonProviders.length > 0 && (
          <div className="pt-4 border-t border-border-subtle">
            <div className="text-xs font-semibold text-ink-muted mb-2.5 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
              بوابات الدفع الإلكتروني الليبية (جاهزة للتوصيل قريباً):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {comingSoonProviders.map((gw) => (
                <div
                  key={gw.id}
                  className="rounded-control border border-border-subtle bg-surface-muted px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink">{gw.nameAr}</div>
                    <div className="text-[11px] text-ink-muted" dir="ltr">
                      {gw.nameEn}
                    </div>
                  </div>
                  <Badge tone="neutral">{gw.statusLabelAr}</Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};
