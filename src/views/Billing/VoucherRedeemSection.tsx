import React, { useState } from 'react';
import { Sparkles, CheckCircle2, Loader2 } from 'lucide-react';
import { redeemVoucherCode } from '../../api/subscriptionApi';

interface VoucherRedeemSectionProps {
  onSuccess: (message: string) => Promise<void>;
  onError: (message: string) => void;
}

export const VoucherRedeemSection: React.FC<VoucherRedeemSectionProps> = ({ onSuccess, onError }) => {
  const [voucherCode, setVoucherCode] = useState('');
  const [isRedeeming, setIsRedeeming] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voucherCode.trim()) {
      onError('يرجى إدخال كود قسيمة التفعيل أولاً.');
      return;
    }

    setIsRedeeming(true);
    try {
      const res = await redeemVoucherCode(voucherCode.trim());
      if (!res.success || !res.data) {
        onError(res.error || 'تعذر تفعيل كود القسيمة.');
        return;
      }

      setVoucherCode('');
      await onSuccess(
        `تم تفعيل باقة (${res.data.planCode.toUpperCase()}) لمدة ${res.data.periodDays} يوماً وإصدار الفاتورة الرسمية (${res.data.invoiceNumber}) بنجاح!`
      );
    } finally {
      setIsRedeeming(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div>
          <h4 className="text-sm font-black text-emerald-950">تفعيل فوري باستخدام كود القسيمة</h4>
          <p className="text-xs text-emerald-800 mt-0.5">
            أدخل كود القسيمة المستلم لتفعيل الباقة وتمديد صلاحية الاشتراك مباشرة دون انتظار المراجعة.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={voucherCode}
          onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
          placeholder="مثال: SHMS-XXXX-XXXX-XXXX"
          dir="ltr"
          className="flex-1 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-mono font-bold text-center tracking-widest focus:ring-2 focus:ring-emerald-500 outline-none"
          required
        />
        <button
          type="submit"
          disabled={isRedeeming}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold px-6 py-2.5 text-sm transition-colors shadow-sm"
        >
          {isRedeeming ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          {isRedeeming ? 'جارٍ التفعيل...' : 'تفعيل القسيمة الآن'}
        </button>
      </div>
    </form>
  );
};
