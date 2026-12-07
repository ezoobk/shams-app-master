import React, { useCallback, useEffect, useState } from 'react';
import { X, Save, Trash2, Printer, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { usePrint } from '../../context/PrintContext';
import { formatCurrency } from '../../utils/formatters';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS_AR,
  remainingAmount,
  roundMoney,
  type PartyType,
  type PaymentMethod,
} from '../../config/payments';
import {
  createPayment,
  deletePayment,
  listPayments,
  notifyPaymentTablesChanged,
  type PaymentView,
} from '../../api/paymentsApi';
import { PaymentStatusBadge } from './PaymentStatusBadge';
import { printPaymentReceipt } from './printPaymentReceipt';

export interface PayableDocument {
  id: string;
  partyName: string;
  netTotal: number;
  paidAmount?: number;
  /** Supplier's own invoice number (purchases), shown next to our reference. */
  externalNumber?: string;
}

export interface RecordPaymentModalProps {
  partyType: PartyType;
  document: PayableDocument;
  onClose: () => void;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Records receipts against a sales invoice or payments against a purchase invoice, and lists/deletes them. */
export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({ partyType, document: doc, onClose }) => {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { setPrintData } = usePrint();
  const canCreate = hasPermission('payments', 'create');
  const canDelete = hasPermission('payments', 'delete');
  const canPrint = hasPermission('payments', 'print');

  const [payments, setPayments] = useState<PaymentView[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [paid, setPaid] = useState(roundMoney(doc.paidAmount ?? 0));
  const remaining = remainingAmount(doc.netTotal, paid);

  const [amount, setAmount] = useState<string>(String(remaining || ''));
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [printAfterSave, setPrintAfterSave] = useState(true);

  const filter = partyType === 'customer' ? { invoiceId: doc.id } : { purchaseInvoiceId: doc.id };

  const reload = useCallback(async () => {
    setLoading(true);
    const res = await listPayments(partyType === 'customer' ? { invoiceId: doc.id } : { purchaseInvoiceId: doc.id });
    setLoading(false);
    if (!res.success) {
      toast.error(res.error || 'تعذر تحميل الدفعات');
      return;
    }
    const list = res.data ?? [];
    setPayments(list);
    setPaid(roundMoney(list.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)));
  }, [doc.id, partyType, toast]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const printVoucher = (payment: PaymentView) => {
    void printPaymentReceipt(payment, setPrintData);
  };

  const submit = async () => {
    const value = roundMoney(Number(amount));
    if (!(value > 0)) {
      toast.warning('أدخل مبلغاً صحيحاً أكبر من صفر');
      return;
    }
    if (value > remaining + 0.0005) {
      toast.warning(`المبلغ يتجاوز المتبقي (${formatCurrency(remaining)})`);
      return;
    }
    setSaving(true);
    const res = await createPayment({
      partyType,
      ...filter,
      amount: value,
      method,
      date,
      reference: reference.trim() || null,
      notes: notes.trim() || null,
    });
    setSaving(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'تعذر تسجيل الدفعة');
      return;
    }
    toast.success(`تم تسجيل الدفعة ${res.data.id}`);
    notifyPaymentTablesChanged(partyType);
    if (printAfterSave && canPrint) {
      // The print preview replaces the screen, so this modal closes with it.
      await printPaymentReceipt(res.data, setPrintData);
      return;
    }
    const newRemaining = remainingAmount(doc.netTotal, paid + value);
    setAmount(newRemaining ? String(newRemaining) : '');
    setReference('');
    setNotes('');
    await reload();
  };

  const remove = async (payment: PaymentView) => {
    const ok = await confirm({
      title: 'حذف الدفعة',
      message: `حذف الدفعة ${payment.id} بمبلغ ${formatCurrency(payment.amount)}؟ سيعود المبلغ إلى رصيد الفاتورة.`,
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    const res = await deletePayment(payment.id);
    if (!res.success) {
      toast.error(res.error || 'تعذر حذف الدفعة');
      return;
    }
    toast.success('تم حذف الدفعة');
    notifyPaymentTablesChanged(partyType);
    await reload();
  };

  const inputClass = 'w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-start';

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4" dir="rtl">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[92dvh] overflow-y-auto flex flex-col">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 shrink-0">
          <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-600" />
            {partyType === 'customer' ? 'تحصيل دفعة على فاتورة' : 'سداد دفعة لمورد'}
          </h3>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 col-span-2 sm:col-span-1">
              <div className="text-[11px] font-bold text-slate-400">{partyType === 'customer' ? 'العميل' : 'المورد'}</div>
              <div className="font-bold text-slate-800 text-sm break-words">{doc.partyName}</div>
              <div className="text-[11px] font-mono text-slate-500 break-all">{doc.externalNumber || doc.id}</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
              <div className="text-[11px] font-bold text-slate-400">الصافي</div>
              <div className="font-bold text-slate-800 tabular-nums" dir="ltr">{formatCurrency(doc.netTotal)}</div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2">
              <div className="text-[11px] font-bold text-emerald-600">المدفوع</div>
              <div className="font-bold text-emerald-700 tabular-nums" dir="ltr">{formatCurrency(paid)}</div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-lg p-2">
              <div className="text-[11px] font-bold text-red-500">المتبقي</div>
              <div className="font-bold text-red-700 tabular-nums" dir="ltr">{formatCurrency(remaining)}</div>
              <PaymentStatusBadge netTotal={doc.netTotal} paidAmount={paid} className="mt-1" />
            </div>
          </div>

          {canCreate && remaining > 0 && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">المبلغ</label>
                  <input type="number" min={0} step="0.001" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} font-mono`} dir="ltr" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">طريقة الدفع</label>
                  <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={inputClass}>
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>{PAYMENT_METHOD_LABELS_AR[m]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">التاريخ</label>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">المرجع / رقم الصك</label>
                  <input type="text" value={reference} onChange={(e) => setReference(e.target.value)} className={inputClass} maxLength={120} />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1">ملاحظات</label>
                  <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} maxLength={500} />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                {canPrint ? (
                  <label className="flex items-center gap-2 text-sm font-bold text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={printAfterSave}
                      onChange={(e) => setPrintAfterSave(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    طباعة إيصال الاستلام بعد الحفظ
                  </label>
                ) : (
                  <span />
                )}
                <button
                  onClick={() => void submit()}
                  disabled={saving}
                  className="px-6 py-2 min-h-[40px] rounded-lg font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 shadow flex items-center gap-2"
                >
                  <Save className="w-4 h-4" /> {saving ? 'جارٍ الحفظ…' : 'تسجيل الدفعة'}
                </button>
              </div>
            </div>
          )}

          <div>
            <h4 className="font-bold text-slate-700 mb-2 text-sm">الدفعات المسجلة</h4>
            {loading ? (
              <div className="text-center text-slate-400 text-sm p-4">جارٍ التحميل…</div>
            ) : payments.length === 0 ? (
              <div className="text-center text-slate-400 text-sm p-4 bg-slate-50 rounded-lg">لا توجد دفعات مسجلة على هذه الفاتورة.</div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {payments.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                    <div className="flex-1 min-w-[10rem]">
                      <div className="font-mono font-bold text-slate-700">{p.id}</div>
                      <div className="text-xs text-slate-500">
                        {new Date(p.date).toLocaleDateString('ar-LY')} · {PAYMENT_METHOD_LABELS_AR[p.method] ?? p.method}
                        {p.reference ? ` · ${p.reference}` : ''}
                      </div>
                    </div>
                    <div className="font-bold text-emerald-700 tabular-nums" dir="ltr">{formatCurrency(p.amount)}</div>
                    <div className="flex gap-1">
                      {canPrint && (
                        <button onClick={() => printVoucher(p)} className="p-2 rounded bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-600" title="طباعة السند">
                          <Printer className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => void remove(p)} className="p-2 rounded bg-red-50 hover:bg-red-100 text-red-500" title="حذف الدفعة">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
