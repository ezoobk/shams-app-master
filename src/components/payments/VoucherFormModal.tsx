import React, { useEffect, useMemo, useState } from 'react';
import { Save, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Field, Input, Select } from '../ui/Field';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { usePrint } from '../../context/PrintContext';
import { useCustomers } from '../../context/CustomersContext';
import { useSuppliers } from '../../context/SuppliersContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { formatCurrency } from '../../utils/formatters';
import {
  EXPENSE_CATEGORIES_AR,
  GENERAL_ACCOUNT_KIND_LABELS_AR,
  INCOME_CATEGORIES_AR,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS_AR,
  planOldestFirst,
  roundMoney,
  type PaymentDirection,
  type PaymentMethod,
  type VoucherPartyType,
} from '../../config/payments';
import {
  createPayment,
  listGeneralAccounts,
  notifyPaymentTablesChanged,
  type GeneralAccount,
} from '../../api/paymentsApi';
import { printPaymentReceipt } from './printPaymentReceipt';
import { useOpenDocuments } from './useOpenDocuments';

export interface VoucherFormModalProps {
  initialDirection?: PaymentDirection;
  /** Pre-selects the party (voucher issued from a statement or the General Accounts page). */
  initialParty?: { type: 'customer' | 'supplier' | 'account'; id: string };
  onClose: () => void;
  onSaved?: () => void;
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Issues a receipt (قبض) or payment (صرف) voucher from the treasury page: to a customer or supplier
 * (optionally settling one of their open invoices) or a general voucher for expenses and other income.
 */
export const VoucherFormModal: React.FC<VoucherFormModalProps> = ({
  initialDirection = 'in',
  initialParty,
  onClose,
  onSaved,
}) => {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const { setPrintData } = usePrint();
  const { customers } = useCustomers();
  const { suppliers } = useSuppliers();
  const { hasFeature, isLoading: subLoading } = useSubscription();
  const canPrint = hasPermission('payments', 'print');
  const salesAllowed = subLoading || hasFeature('invoices');
  const purchasesAllowed = subLoading || hasFeature('purchases');

  const [direction, setDirection] = useState<PaymentDirection>(initialDirection);
  const partyOptionAllowed = direction === 'in' ? salesAllowed : purchasesAllowed;
  const [partyType, setPartyType] = useState<VoucherPartyType>(
    initialParty?.type ?? (partyOptionAllowed ? (initialDirection === 'in' ? 'customer' : 'supplier') : 'other'),
  );
  const [partyId, setPartyId] = useState(initialParty?.id ?? '');
  /** No invoice chosen: spread the amount over open invoices oldest first (excess stays as credit). */
  const [autoAllocate, setAutoAllocate] = useState(true);
  const [accounts, setAccounts] = useState<GeneralAccount[]>([]);
  const [partyName, setPartyName] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [printAfterSave, setPrintAfterSave] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    void listGeneralAccounts().then((res) => {
      if (alive && res.success && res.data) setAccounts(res.data);
    });
    return () => {
      alive = false;
    };
  }, []);

  const switchDirection = (next: PaymentDirection) => {
    setDirection(next);
    // A general account takes vouchers in both directions, so keep it selected.
    if (partyType === 'account') {
      setCategory('');
      return;
    }
    const allowed = next === 'in' ? salesAllowed : purchasesAllowed;
    setPartyType(allowed ? (next === 'in' ? 'customer' : 'supplier') : 'other');
    setPartyId('');
    setDocumentId('');
    setCategory('');
  };

  const parties: Array<{ id: string | number; name: string }> =
    partyType === 'customer'
      ? customers
      : partyType === 'supplier'
        ? suppliers
        : partyType === 'account'
          ? accounts
          : [];
  const selectedParty = parties.find((p) => String(p.id) === partyId);

  /** Open (not fully paid) invoices of the selected party, oldest first. */
  const openDocuments = useOpenDocuments(partyType, selectedParty);
  const selectedDoc = openDocuments.find((d) => d.id === documentId);
  const canSpread = (partyType === 'customer' || partyType === 'supplier') && Boolean(selectedParty) && !documentId;
  const spreadPlan = useMemo(
    () => (canSpread && autoAllocate ? planOldestFirst(openDocuments, Number(amount) || 0) : null),
    [canSpread, autoAllocate, openDocuments, amount],
  );

  const submit = async () => {
    const value = roundMoney(Number(amount));
    if (!(value > 0)) return toast.warning('أدخل مبلغاً صحيحاً أكبر من صفر');
    if (partyType !== 'other' && !partyId) {
      return toast.warning(
        partyType === 'customer' ? 'اختر العميل' : partyType === 'supplier' ? 'اختر المورد' : 'اختر الحساب',
      );
    }
    if (partyType === 'other' && !partyName.trim())
      return toast.warning(direction === 'in' ? 'أدخل اسم الدافع' : 'أدخل اسم المستفيد');
    if (partyType === 'other' && !category.trim()) return toast.warning('اختر بند السند');
    if (selectedDoc && value > selectedDoc.remaining + 0.0005) {
      return toast.warning(`المبلغ يتجاوز المتبقي على الفاتورة (${formatCurrency(selectedDoc.remaining)})`);
    }
    setSaving(true);
    const res = await createPayment({
      partyType,
      direction: partyType === 'other' || partyType === 'account' ? direction : undefined,
      category: category.trim() || null,
      partyName: partyType === 'other' ? partyName.trim() : null,
      partyId: partyType === 'other' ? null : partyId,
      invoiceId: partyType === 'customer' && documentId ? documentId : null,
      purchaseInvoiceId: partyType === 'supplier' && documentId ? documentId : null,
      autoAllocate: canSpread && autoAllocate && openDocuments.length > 0,
      amount: value,
      method,
      date,
      reference: reference.trim() || null,
      notes: notes.trim() || null,
    });
    setSaving(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'تعذر حفظ السند');
      return;
    }
    toast.success(`تم إصدار ${direction === 'in' ? 'سند القبض' : 'سند الصرف'} ${res.data.id}`);
    notifyPaymentTablesChanged(partyType);
    onSaved?.();
    if (printAfterSave && canPrint) {
      await printPaymentReceipt(res.data, setPrintData);
      return;
    }
    onClose();
  };

  const categories = direction === 'in' ? INCOME_CATEGORIES_AR : EXPENSE_CATEGORIES_AR;
  const isIn = direction === 'in';
  const pickParty = (type: VoucherPartyType) => {
    setPartyType(type);
    setPartyId('');
    setDocumentId('');
  };
  const chip = (active: boolean) =>
    `px-4 min-h-10 rounded-control text-sm font-medium border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
      active
        ? 'bg-brand-primary text-white border-brand-primary'
        : 'bg-surface-card text-ink border-border-subtle hover:bg-surface-muted'
    }`;
  const directionButton = (active: boolean, tone: 'success' | 'danger') =>
    `min-h-11 rounded-control font-bold flex items-center justify-center gap-2 border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
      active
        ? tone === 'success'
          ? 'border-success-ink bg-success-soft text-success-ink'
          : 'border-danger-ink bg-danger-soft text-danger-ink'
        : 'border-border-subtle text-ink-muted hover:bg-surface-muted'
    }`;
  const categoryInput = (label: string) => (
    <Field label={label}>
      {({ id }) => (
        <Input
          id={id}
          type="text"
          list={`voucher-categories-${direction}`}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          maxLength={80}
          placeholder="اختر أو اكتب بنداً"
        />
      )}
    </Field>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      closeOnBackdrop={false}
      title="إصدار سند جديد"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          {canPrint ? (
            <label className="flex items-center gap-2 text-sm text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={printAfterSave}
                onChange={(e) => setPrintAfterSave(e.target.checked)}
                className="w-4 h-4 accent-brand-primary"
              />
              طباعة السند بعد الحفظ
            </label>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>
              إلغاء
            </Button>
            <Button variant={isIn ? 'primary' : 'danger'} icon={Save} loading={saving} onClick={() => void submit()}>
              {saving ? 'جارٍ الحفظ…' : 'حفظ السند'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div role="group" aria-label="نوع السند" className="grid grid-cols-2 gap-2">
          <button
            type="button"
            aria-pressed={isIn}
            onClick={() => switchDirection('in')}
            className={directionButton(isIn, 'success')}
          >
            <ArrowDownCircle className="w-5 h-5" aria-hidden="true" /> سند قبض (استلام)
          </button>
          <button
            type="button"
            aria-pressed={!isIn}
            onClick={() => switchDirection('out')}
            className={directionButton(!isIn, 'danger')}
          >
            <ArrowUpCircle className="w-5 h-5" aria-hidden="true" /> سند صرف (دفع)
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <span id="voucher-party-label" className="text-sm font-medium text-ink">
            الجهة
          </span>
          <div role="group" aria-labelledby="voucher-party-label" className="flex flex-wrap gap-2">
            {partyOptionAllowed && (
              <button
                type="button"
                aria-pressed={partyType === 'customer' || partyType === 'supplier'}
                onClick={() => pickParty(isIn ? 'customer' : 'supplier')}
                className={chip(partyType === 'customer' || partyType === 'supplier')}
              >
                {isIn ? 'عميل' : 'مورد'}
              </button>
            )}
            <button
              type="button"
              aria-pressed={partyType === 'account'}
              onClick={() => pickParty('account')}
              className={chip(partyType === 'account')}
            >
              حساب عام
            </button>
            <button
              type="button"
              aria-pressed={partyType === 'other'}
              onClick={() => pickParty('other')}
              className={chip(partyType === 'other')}
            >
              {isIn ? 'إيراد آخر' : 'مصروف / جهة أخرى'}
            </button>
          </div>
        </div>

        {partyType === 'account' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field
              label="الحساب العام"
              hint={
                accounts.length === 0 ? 'لا توجد حسابات عامة بعد. أضفها من صفحة الحسابات ← الحسابات العامة.' : undefined
              }
            >
              {({ id, describedBy }) => (
                <Select
                  id={id}
                  aria-describedby={describedBy}
                  value={partyId}
                  onChange={(e) => setPartyId(e.target.value)}
                >
                  <option value="">— اختر —</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({GENERAL_ACCOUNT_KIND_LABELS_AR[a.kind]})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {categoryInput('البند (اختياري)')}
          </div>
        ) : partyType !== 'other' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={partyType === 'customer' ? 'العميل' : 'المورد'}>
              {({ id }) => (
                <Select
                  id={id}
                  value={partyId}
                  onChange={(e) => {
                    setPartyId(e.target.value);
                    setDocumentId('');
                  }}
                >
                  <option value="">— اختر —</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="عن فاتورة (اختياري)">
              {({ id }) => (
                <Select
                  id={id}
                  value={documentId}
                  onChange={(e) => {
                    setDocumentId(e.target.value);
                    const doc = openDocuments.find((d) => d.id === e.target.value);
                    if (doc) setAmount(String(doc.remaining));
                  }}
                  disabled={!selectedParty}
                >
                  <option value="">دفعة على الحساب</option>
                  {openDocuments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label} — متبقٍ {formatCurrency(d.remaining)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={isIn ? 'اسم الدافع' : 'اسم المستفيد'}>
              {({ id }) => (
                <Input
                  id={id}
                  type="text"
                  maxLength={200}
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                />
              )}
            </Field>
            {categoryInput('البند')}
          </div>
        )}

        {canSpread && (
          <div className="bg-surface-muted rounded-control p-3 space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-ink cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoAllocate}
                onChange={(e) => setAutoAllocate(e.target.checked)}
                className="w-4 h-4 accent-brand-primary"
              />
              توزيع المبلغ على الفواتير المفتوحة (الأقدم أولاً)
            </label>
            {!autoAllocate ? (
              <p className="text-xs text-ink-muted">
                يُسجَّل المبلغ دفعةً على الحساب دون تغيير حالة أي فاتورة، الآن أو لاحقاً.
              </p>
            ) : openDocuments.length === 0 ? (
              <p className="text-xs text-ink-muted">
                لا توجد فواتير مفتوحة؛ سيُحفظ المبلغ رصيداً على الحساب ويُستخدم تلقائياً لسداد الفواتير القادمة.
              </p>
            ) : spreadPlan && spreadPlan.shares.length > 0 ? (
              <ul className="text-xs space-y-1">
                {spreadPlan.shares.map((sh) => (
                  <li key={sh.id} className="flex flex-wrap items-center justify-between gap-2">
                    <bdi className="font-mono text-ink-muted">{sh.label}</bdi>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums font-bold">{formatCurrency(sh.share)}</span>
                      <Badge tone={sh.settles ? 'success' : 'warning'}>
                        {sh.settles ? 'تُسدَّد بالكامل' : `يتبقى ${formatCurrency(roundMoney(sh.remaining - sh.share))}`}
                      </Badge>
                    </span>
                  </li>
                ))}
                {spreadPlan.credit > 0 && (
                  <li className="flex items-center justify-between gap-2 pt-1 border-t border-border-subtle text-brand-ink font-bold">
                    <span>
                      {partyType === 'customer' ? 'يُحفظ رصيداً دائناً للعميل' : 'يُحفظ دفعةً مقدمة للمورد'}
                      <span className="block text-xs font-normal text-ink-muted">
                        يُستخدم تلقائياً لسداد الفواتير القادمة
                      </span>
                    </span>
                    <span className="tabular-nums">{formatCurrency(spreadPlan.credit)}</span>
                  </li>
                )}
              </ul>
            ) : (
              <p className="text-xs text-ink-muted">
                {openDocuments.length} فاتورة مفتوحة بإجمالي{' '}
                {formatCurrency(roundMoney(openDocuments.reduce((sum, d) => sum + d.remaining, 0)))}. أدخل المبلغ
                لمعاينة التوزيع.
              </p>
            )}
          </div>
        )}

        <datalist id={`voucher-categories-${direction}`}>
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="المبلغ">
            {({ id }) => (
              <Input
                id={id}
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
              <Input id={id} type="text" maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
            )}
          </Field>
        </div>
      </div>
    </Modal>
  );
};
