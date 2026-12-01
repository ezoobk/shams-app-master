import React, { useState } from 'react';
import { Landmark, Ticket, AlertCircle, CheckCircle2, CreditCard } from 'lucide-react';
import type { BankAccountInfo, BillingCycle, PaymentProviderDescriptor } from '../../api/subscriptionApi';
import { BankTransferSection } from './BankTransferSection';
import { VoucherRedeemSection } from './VoucherRedeemSection';

interface PaymentMethodsPanelProps {
  selectedPlanCode: string;
  selectedPlanNameAr: string;
  billingCycle: BillingCycle;
  expectedAmount: number;
  currency: string;
  bankAccounts: BankAccountInfo[];
  providers: PaymentProviderDescriptor[];
  onActivatedOrSubmitted: () => Promise<void>;
}

export const PaymentMethodsPanel: React.FC<PaymentMethodsPanelProps> = ({
  selectedPlanCode,
  selectedPlanNameAr,
  billingCycle,
  expectedAmount,
  currency,
  bankAccounts,
  providers,
  onActivatedOrSubmitted,
}) => {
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

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-slate-800">وسائل الدفع والتفعيل المعتمدة في ليبيا</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            الباقة المختارة للترقية/التجديد: <span className="font-bold text-slate-800">{selectedPlanNameAr}</span> — القيمة المتوقعة:{' '}
            <span className="font-bold text-blue-700">
              {expectedAmount} {currency}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setActiveMethod('bank_transfer');
              setFeedback(null);
            }}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex-1 sm:flex-initial cursor-pointer ${
              activeMethod === 'bank_transfer' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Landmark className="w-4 h-4 shrink-0" />
            التحويل المصرفي
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveMethod('voucher');
              setFeedback(null);
            }}
            className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex-1 sm:flex-initial cursor-pointer ${
              activeMethod === 'voucher' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Ticket className="w-4 h-4 shrink-0" />
            كود قسيمة (تفعيل فوري)
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {activeMethod === 'bank_transfer' ? (
        <BankTransferSection
          selectedPlanCode={selectedPlanCode}
          billingCycle={billingCycle}
          expectedAmount={expectedAmount}
          currency={currency}
          bankAccounts={bankAccounts}
          onSuccess={handleSuccess}
          onError={handleError}
        />
      ) : (
        <VoucherRedeemSection onSuccess={handleSuccess} onError={handleError} />
      )}

      {comingSoonProviders.length > 0 && (
        <div className="pt-2 border-t border-slate-100">
          <div className="text-xs font-bold text-slate-500 mb-2.5 flex items-center gap-1.5">
            <CreditCard className="w-3.5 h-3.5" />
            بوابات الدفع الإلكتروني الليبية (جاهزة للتوصيل قريباً):
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {comingSoonProviders.map((gw) => (
              <div
                key={gw.id}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 flex items-center justify-between gap-2 opacity-80"
              >
                <div>
                  <div className="text-xs font-black text-slate-700">{gw.nameAr}</div>
                  <div className="text-[10px] text-slate-500">{gw.nameEn}</div>
                </div>
                <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full whitespace-nowrap">
                  {gw.statusLabelAr}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
