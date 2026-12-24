import React, { useCallback, useEffect, useState } from 'react';
import { Save, Trash2, Printer, Wallet } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button, IconButton } from '../ui/Button';
import { Field, Input, MultilineInput, Select } from '../ui/Field';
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
import { localDateISO } from '../../utils/localDate';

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

const today = () => localDateISO();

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

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          {partyType === 'customer' ? 'تحصيل دفعة على فاتورة' : 'سداد دفعة لمورد'}
        </span>
      }
    >
      <div className="space-y-5">
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="bg-surface-muted rounded-control p-2.5 col-span-2 sm:col-span-1">
            <dt className="text-xs text-ink-muted">{partyType === 'customer' ? 'العميل' : 'المورد'}</dt>
            <dd className="font-bold text-ink text-sm break-words">{doc.partyName}</dd>
            <dd className="text-xs font-mono text-ink-muted break-all">
              <bdi>{doc.externalNumber || doc.id}</bdi>
            </dd>
          </div>
          <div className="bg-surface-muted rounded-control p-2.5">
            <dt className="text-xs text-ink-muted">الصافي</dt>
            <dd className="font-bold text-ink tabular-nums">{formatCurrency(doc.netTotal)}</dd>
          </div>
          <div className="bg-success-soft rounded-control p-2.5">
            <dt className="text-xs text-success-ink">المدفوع</dt>
            <dd className="font-bold text-success-ink tabular-nums">{formatCurrency(paid)}</dd>
          </div>
          <div className={`rounded-control p-2.5 ${remaining > 0 ? 'bg-danger-soft' : 'bg-surface-muted'}`}>
            <dt className={`text-xs ${remaining > 0 ? 'text-danger-ink' : 'text-ink-muted'}`}>المتبقي</dt>
            <dd className={`font-bold tabular-nums ${remaining > 0 ? 'text-danger-ink' : 'text-ink'}`}>
              {formatCurrency(remaining)}
            </dd>
            <dd className="mt-1">
              <PaymentStatusBadge netTotal={doc.netTotal} paidAmount={paid} />
            </dd>
          </div>
        </dl>

        {canCreate && remaining > 0 && (
          <form
            className="border border-border-subtle rounded-card p-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="المبلغ">
                {({ id }) => (
                  <Input
                    id={id}
                    data-autofocus
                    type="number"
                    min={0}
                    step="0.001"
                    dir="ltr"
                    className="font-mono text-end"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                )}
              </Field>
              <Field label="طريقة الدفع">
                {({ id }) => (
                  <Select id={id} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_LABELS_AR[m]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="التاريخ">
                {({ id }) => <Input id={id} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="المرجع / رقم الصك">
                {({ id }) => (
                  <Input
                    id={id}
                    type="text"
                    maxLength={120}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                )}
              </Field>
              <Field label="ملاحظات">
                {({ id }) => (
                  <MultilineInput id={id} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
                )}
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {canPrint ? (
                <label className="flex items-center gap-2 text-sm text-ink cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={printAfterSave}
                    onChange={(e) => setPrintAfterSave(e.target.checked)}
                    className="w-4 h-4 accent-brand-primary"
                  />
                  طباعة إيصال الاستلام بعد الحفظ
                </label>
              ) : (
                <span />
              )}
              <Button type="submit" icon={Save} loading={saving}>
                {saving ? 'جارٍ الحفظ…' : 'تسجيل الدفعة'}
              </Button>
            </div>
          </form>
        )}

        <section className="space-y-2">
          <h3 className="font-bold text-ink text-sm">الدفعات المسجلة</h3>
          {loading ? (
            <p role="status" className="text-center text-ink-muted text-sm p-4">
              جارٍ التحميل…
            </p>
          ) : payments.length === 0 ? (
            <p className="text-center text-ink-muted text-sm p-4 bg-surface-muted rounded-control">
              لا توجد دفعات مسجلة على هذه الفاتورة.
            </p>
          ) : (
            <ul className="divide-y divide-border-subtle border border-border-subtle rounded-control">
              {payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                  <div className="flex-1 min-w-[10rem]">
                    <p className="font-mono font-bold text-ink">
                      <bdi>{p.id}</bdi>
                    </p>
                    <p className="text-xs text-ink-muted">
                      {new Date(p.date).toLocaleDateString('ar-LY')} · {PAYMENT_METHOD_LABELS_AR[p.method] ?? p.method}
                      {p.reference ? ` · ${p.reference}` : ''}
                    </p>
                  </div>
                  <p className="font-bold text-success-ink tabular-nums">{formatCurrency(p.amount)}</p>
                  <div className="flex gap-1">
                    {canPrint && (
                      <IconButton
                        icon={Printer}
                        label={`طباعة سند ${p.id}`}
                        title="طباعة السند"
                        variant="ghost"
                        onClick={() => printVoucher(p)}
                      />
                    )}
                    {canDelete && (
                      <IconButton
                        icon={Trash2}
                        label={`حذف الدفعة ${p.id}`}
                        title="حذف الدفعة"
                        variant="ghost"
                        className="text-danger-ink"
                        onClick={() => void remove(p)}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
};
