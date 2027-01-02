import React, { useState } from 'react';
import { Copy, Check, MessageCircle, Upload } from 'lucide-react';
import {
  submitBankTransferReceipt,
  uploadReceiptFile,
  type BankAccountInfo,
  type BillingCycle,
} from '../../api/subscriptionApi';
import { Button } from '../../components/ui/Button';
import { buttonClasses } from '../../components/ui/uiClasses';
import { Field, Input, MultilineInput, Select } from '../../components/ui/Field';
import { SupportContact } from '../../components/ui/SupportContact';
import { BILLING_CYCLE_LABELS_AR } from '../../config/billingCycles';
import { manualPaymentWhatsappUrl } from '../../config/platformBilling';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { processAttachmentFile, validateAttachmentFile } from '../../utils/imageCompression';

interface BankTransferSectionProps {
  selectedPlanCode: string;
  billingCycle: BillingCycle;
  expectedAmount: number;
  /** Applied discount code, sent with the receipt so the server records the same price. */
  discountCode?: string | null;
  currency: string;
  bankAccounts: BankAccountInfo[];
  /** Digits of the platform's WhatsApp for manual payment, or ''. */
  whatsapp: string;
  planName: string;
  onSuccess: (message: string) => Promise<void>;
  onError: (message: string) => void;
}

export const BankTransferSection: React.FC<BankTransferSectionProps> = ({
  selectedPlanCode,
  billingCycle,
  expectedAmount,
  discountCode,
  currency,
  bankAccounts,
  whatsapp,
  planName,
  onSuccess,
  onError,
}) => {
  const toast = useToast();
  const { tenantProfile } = useAuth();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bankName, setBankName] = useState<string>(bankAccounts[0]?.bankName ?? '');
  const [bankReference, setBankReference] = useState('');
  const [amount, setAmount] = useState<string>(String(expectedAmount || 150));
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    setAmount(String(expectedAmount || 150));
  }, [expectedAmount]);

  React.useEffect(() => {
    if (bankAccounts.length > 0 && !bankAccounts.some((b) => b.bankName === bankName)) {
      setBankName(bankAccounts[0].bankName);
    }
  }, [bankAccounts, bankName]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptFile) {
      onError('يرجى إرفاق صورة إشعار التحويل المصرفي أو ملف PDF.');
      return;
    }
    if (!bankReference.trim()) {
      onError('يرجى إدخال رقم المرجع المصرفي للحوالة.');
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      onError('قيمة المبلغ المحوّل غير صالحة.');
      return;
    }

    setIsSubmitting(true);
    try {
      let processedReceipt: File;
      try {
        processedReceipt = await processAttachmentFile(receiptFile);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'ملف الإيصال غير صالح أو يتجاوز الحد المسموح.';
        onError(msg);
        toast.error(msg);
        return;
      }

      const uploadRes = await uploadReceiptFile(processedReceipt);
      if (!uploadRes.success || !uploadRes.data) {
        const msg = uploadRes.error || 'فشل رفع صورة إشعار التحويل.';
        onError(msg);
        toast.error(msg);
        return;
      }

      const submitRes = await submitBankTransferReceipt({
        planCode: selectedPlanCode,
        billingCycle,
        bankName,
        bankReference: bankReference.trim(),
        amount: numericAmount,
        receiptStorageKey: uploadRes.data.storageKey,
        notes: notes.trim() || undefined,
        discountCode: discountCode || undefined,
      });
      if (!submitRes.success) {
        onError(submitRes.error || 'تعذر تسجيل إشعار الدفع.');
        return;
      }

      setBankReference('');
      setNotes('');
      setReceiptFile(null);
      await onSuccess(
        'تم استلام إشعار التحويل المصرفي بنجاح وحالته الآن «بانتظار المراجعة» وسيتم التفعيل فور الاعتماد.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const whatsappUrl = manualPaymentWhatsappUrl(whatsapp, {
    companyName: tenantProfile?.name,
    planName,
    cycleLabel: BILLING_CYCLE_LABELS_AR[billingCycle],
    amount: expectedAmount,
    currency,
  });
  const whatsappLink = whatsappUrl && (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noreferrer"
      className={buttonClasses({ variant: bankAccounts.length > 0 ? 'secondary' : 'primary', size: 'md' })}
    >
      <MessageCircle className="w-4 h-4" aria-hidden="true" />
      تواصل عبر واتساب للدفع
    </a>
  );

  if (bankAccounts.length === 0) {
    return (
      <div className="rounded-control border border-border-subtle bg-surface-muted p-4 space-y-3">
        <p className="text-sm font-bold text-ink">الدفع بالتواصل مع إدارة المنصة</p>
        <p className="text-xs text-ink-muted leading-relaxed">
          {whatsappLink
            ? 'راسلنا على واتساب لترتيب الدفع. الرسالة جاهزة وفيها الباقة والمبلغ، وبعد الدفع تُفعّل الإدارة اشتراكك أو ترسل لك كود تفعيل.'
            : 'بعد الدفع تُفعّل الإدارة اشتراكك أو ترسل لك كود تفعيل تدخله في «كود قسيمة».'}
        </p>
        {whatsappLink || <SupportContact />}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <section className="space-y-3" aria-labelledby="bank-accounts-title">
        <h3 id="bank-accounts-title" className="text-sm font-bold text-ink">
          1. الحسابات المصرفية المعتمدة للتحويل
        </h3>
        {bankAccounts.map((acc) => (
          <div key={acc.id} className="rounded-control border border-border-subtle bg-surface-muted p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-ink">{acc.bankName}</span>
              <span className="text-[11px] font-semibold text-ink-muted">{acc.branch}</span>
            </div>
            <div className="text-xs text-ink-muted">باسم: {acc.accountName}</div>
            {acc.accountNumber && (
              <div className="flex items-center justify-between gap-2 bg-surface-card rounded-control border border-border-subtle ps-3 pe-1 py-1 text-xs">
                <span className="font-mono font-semibold text-ink break-all" dir="ltr">
                  {acc.accountNumber}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={copiedId === acc.id ? Check : Copy}
                  onClick={() => void handleCopy(acc.id, acc.accountNumber)}
                  className="text-brand-ink"
                >
                  {copiedId === acc.id ? 'تم النسخ' : 'نسخ'}
                </Button>
              </div>
            )}
            {acc.iban && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                <span className="font-mono break-all" dir="ltr">
                  IBAN: {acc.iban}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={copiedId === `${acc.id}_iban` ? Check : Copy}
                  onClick={() => void handleCopy(`${acc.id}_iban`, acc.iban)}
                  className="text-brand-ink"
                >
                  {copiedId === `${acc.id}_iban` ? 'تم' : 'نسخ الآيبان'}
                </Button>
              </div>
            )}
            {acc.notes && <p className="text-xs text-ink-muted">{acc.notes}</p>}
          </div>
        ))}
        {whatsappLink}
      </section>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" aria-labelledby="bank-receipt-title">
        <h3 id="bank-receipt-title" className="text-sm font-bold text-ink">
          2. رفع صورة إشعار التحويل وتوثيق العملية
        </h3>

        <Field label="المصرف المحوّل إليه">
          {({ id }) => (
            <Select id={id} value={bankName} onChange={(e) => setBankName(e.target.value)}>
              {bankAccounts.map((acc) => (
                <option key={acc.id} value={acc.bankName}>
                  {acc.bankName}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="رقم المرجع / العملية" required>
            {({ id }) => (
              <Input
                id={id}
                type="text"
                value={bankReference}
                onChange={(e) => setBankReference(e.target.value)}
                placeholder="مثال: TRX-892410"
                required
              />
            )}
          </Field>
          <Field label={`المبلغ المحوّل (${currency})`} required>
            {({ id }) => (
              <Input
                id={id}
                type="number"
                min="1"
                step="0.001"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="font-mono tabular-nums"
                required
              />
            )}
          </Field>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-ink">
            صورة إشعار التحويل
            <span className="text-danger-ink ms-0.5" aria-hidden="true">
              *
            </span>
          </span>
          <label
            className={`flex items-center justify-center gap-2 rounded-control border-2 border-dashed px-4 py-4 text-xs font-semibold transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary ${
              receiptFile
                ? 'border-brand-primary bg-brand-soft text-brand-ink'
                : 'border-border-strong bg-surface-muted text-ink hover:border-brand-primary'
            } ${isSubmitting ? 'opacity-60 cursor-wait pointer-events-none' : 'cursor-pointer'}`}
          >
            <Upload className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-all">
              {receiptFile ? `${receiptFile.name} (${Math.ceil(receiptFile.size / 1024)} KB)` : 'اضغط لاختيار ملف الإشعار'}
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              disabled={isSubmitting}
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null;
                if (!picked) {
                  setReceiptFile(null);
                  return;
                }
                const check = validateAttachmentFile(picked, { allowLargeImageForCompression: true });
                if (!check.valid) {
                  const errMsg = check.error || 'صيغة أو حجم ملف الإيصال غير مدعوم.';
                  onError(errMsg);
                  toast.error(errMsg);
                  setReceiptFile(null);
                  e.target.value = '';
                  return;
                }
                setReceiptFile(picked);
              }}
            />
          </label>
          <p className="text-xs text-ink-muted">PNG أو JPG أو WEBP أو PDF، حتى 10MB.</p>
        </div>

        <Field label="ملاحظات إضافية (اختياري)">
          {({ id }) => (
            <MultilineInput
              id={id}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="اسم المحوّل أو أي تفاصيل إضافية..."
            />
          )}
        </Field>

        <Button type="submit" icon={Upload} loading={isSubmitting} disabled={isSubmitting} fullWidth>
          {isSubmitting ? 'جارٍ رفع الإشعار وتسجيل الطلب...' : 'إرسال إشعار الدفع للمراجعة'}
        </Button>
      </form>
    </div>
  );
};
