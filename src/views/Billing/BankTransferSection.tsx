import React, { useState } from 'react';
import { Copy, Check, Upload, Loader2 } from 'lucide-react';
import {
  submitBankTransferReceipt,
  uploadReceiptFile,
  type BankAccountInfo,
  type BillingCycle,
} from '../../api/subscriptionApi';
import { useToast } from '../../context/ToastContext';
import { processAttachmentFile, validateAttachmentFile } from '../../utils/imageCompression';

interface BankTransferSectionProps {
  selectedPlanCode: string;
  billingCycle: BillingCycle;
  expectedAmount: number;
  currency: string;
  bankAccounts: BankAccountInfo[];
  onSuccess: (message: string) => Promise<void>;
  onError: (message: string) => void;
}

export const BankTransferSection: React.FC<BankTransferSectionProps> = ({
  selectedPlanCode,
  billingCycle,
  expectedAmount,
  currency,
  bankAccounts,
  onSuccess,
  onError,
}) => {
  const toast = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bankName, setBankName] = useState<string>(bankAccounts[0]?.bankName || 'مصرف الجمهورية');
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="space-y-3">
        <div className="text-xs font-black text-slate-700">1. الحسابات المصرفية المعتمدة للتحويل:</div>
        {bankAccounts.map((acc) => (
          <div key={acc.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-black text-sm text-slate-800">{acc.bankName}</span>
              <span className="text-[11px] font-bold text-slate-500">{acc.branch}</span>
            </div>
            <div className="text-xs text-slate-600">باسم: {acc.accountName}</div>
            <div className="flex items-center justify-between gap-2 bg-white rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
              <span className="font-mono font-bold text-slate-800 break-all">{acc.accountNumber}</span>
              <button
                type="button"
                onClick={() => void handleCopy(acc.id, acc.accountNumber)}
                className="min-h-[32px] inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 shrink-0 cursor-pointer"
              >
                {copiedId === acc.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === acc.id ? 'تم النسخ' : 'نسخ'}
              </button>
            </div>
            {acc.iban && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="font-mono break-all">IBAN: {acc.iban}</span>
                <button
                  type="button"
                  onClick={() => void handleCopy(`${acc.id}_iban`, acc.iban)}
                  className="text-blue-600 font-bold hover:underline shrink-0 cursor-pointer"
                >
                  {copiedId === `${acc.id}_iban` ? 'تم' : 'نسخ الآيبان'}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        <div className="text-xs font-black text-slate-700">2. رفع صورة إشعار التحويل وتوثيق العملية:</div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">المصرف المحوّل إليه</label>
          <select
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-500 outline-none"
          >
            {bankAccounts.map((acc) => (
              <option key={acc.id} value={acc.bankName}>
                {acc.bankName}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">رقم المرجع / العملية *</label>
            <input
              type="text"
              value={bankReference}
              onChange={(e) => setBankReference(e.target.value)}
              placeholder="مثال: TRX-892410"
              className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ المحوّل ({currency})</label>
            <input
              type="number"
              min="1"
              step="0.001"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:ring-2 focus:ring-blue-500 outline-none"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            صورة إشعار التحويل (PNG/JPG/WEBP/PDF حتى 10MB) *
          </label>
          <label className={`flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-400 bg-slate-50 px-4 py-4 text-xs font-bold text-slate-700 transition-colors ${isSubmitting ? 'opacity-60 cursor-wait pointer-events-none' : 'cursor-pointer'}`}>
            <Upload className="w-4 h-4 text-blue-600" />
            <span>
              {receiptFile ? `${receiptFile.name} (${Math.ceil(receiptFile.size / 1024)} KB)` : 'اضغط لاختيار ملف الإشعار'}
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              disabled={isSubmitting}
              className="hidden"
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
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات إضافية (اختياري)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="اسم المحوّل أو أي تفاصيل إضافية..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-2.5 px-4 text-sm transition-colors shadow-sm"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {isSubmitting ? 'جارٍ رفع الإشعار وتسجيل الطلب...' : 'إرسال إشعار الدفع للمراجعة'}
        </button>
      </form>
    </div>
  );
};
