import React, { useState } from 'react';
import { Sparkles, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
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
    <form onSubmit={(e) => void handleSubmit(e)} className="rounded-control bg-surface-muted p-4 sm:p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-control bg-success-soft text-success-ink flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-ink">تفعيل فوري باستخدام كود القسيمة</h3>
          <p className="text-xs text-ink-muted mt-0.5">
            أدخل كود القسيمة المستلم لتفعيل الباقة وتمديد صلاحية الاشتراك مباشرة دون انتظار المراجعة.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <Input
          type="text"
          value={voucherCode}
          onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
          placeholder="مثال: SHMS-XXXX-XXXX-XXXX"
          aria-label="كود القسيمة"
          dir="ltr"
          className="flex-1 font-mono font-semibold text-center tracking-widest placeholder:font-sans placeholder:font-normal placeholder:tracking-normal"
          required
        />
        <Button type="submit" icon={CheckCircle2} loading={isRedeeming} disabled={isRedeeming}>
          {isRedeeming ? 'جارٍ التفعيل...' : 'تفعيل القسيمة الآن'}
        </Button>
      </div>
    </form>
  );
};
