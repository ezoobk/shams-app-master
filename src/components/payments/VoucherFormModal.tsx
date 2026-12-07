import React, { useEffect, useMemo, useState } from 'react';
import { X, Save, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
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
import { createPayment, listGeneralAccounts, notifyPaymentTablesChanged, type GeneralAccount } from '../../api/paymentsApi';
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
export const VoucherFormModal: React.FC<VoucherFormModalProps> = ({ initialDirection = 'in', initialParty, onClose, onSaved }) => {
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
    initialParty?.type ?? (partyOptionAllowed ? (initialDirection === 'in' ? 'customer' : 'supplier') : 'other')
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
    partyType === 'customer' ? customers : partyType === 'supplier' ? suppliers : partyType === 'account' ? accounts : [];
  const selectedParty = parties.find((p) => String(p.id) === partyId);

  /** Open (not fully paid) invoices of the selected party, oldest first. */
  const openDocuments = useOpenDocuments(partyType, selectedParty);
  const selectedDoc = openDocuments.find((d) => d.id === documentId);
  const canSpread = (partyType === 'customer' || partyType === 'supplier') && Boolean(selectedParty) && !documentId;
  const spreadPlan = useMemo(
    () => (canSpread && autoAllocate ? planOldestFirst(openDocuments, Number(amount) || 0) : null),
    [canSpread, autoAllocate, openDocuments, amount]
  );

  const submit = async () => {
    const value = roundMoney(Number(amount));
    if (!(value > 0)) return toast.warning('أدخل مبلغاً صحيحاً أكبر من صفر');
    if (partyType !== 'other' && !partyId) {
      return toast.warning(partyType === 'customer' ? 'اختر العميل' : partyType === 'supplier' ? 'اختر المورد' : 'اختر الحساب');
    }
    if (partyType === 'other' && !partyName.trim()) return toast.warning(direction === 'in' ? 'أدخل اسم الدافع' : 'أدخل اسم المستفيد');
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

  const inputClass = 'w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-start';
  const categories = direction === 'in' ? INCOME_CATEGORIES_AR : EXPENSE_CATEGORIES_AR;
  const isIn = direction === 'in';

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4" dir="rtl">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[92dvh] overflow-y-auto flex flex-col">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 shrink-0">
          <h3 className="font-bold text-slate-800 text-lg">إصدار سند جديد</h3>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => switchDirection('in')}
              className={`min-h-[44px] rounded-lg font-bold flex items-center justify-center gap-2 border-2 transition-colors ${
                isIn ? 'border-emerald-600 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              <ArrowDownCircle className="w-5 h-5" /> سند قبض (استلام)
            </button>
            <button
              type="button"
              onClick={() => switchDirection('out')}
              className={`min-h-[44px] rounded-lg font-bold flex items-center justify-center gap-2 border-2 transition-colors ${
                !isIn ? 'border-red-600 bg-red-50 text-red-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              <ArrowUpCircle className="w-5 h-5" /> سند صرف (دفع)
            </button>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">الجهة</label>
            <div className="flex flex-wrap gap-2">
              {partyOptionAllowed && (
                <button
                  type="button"
                  onClick={() => { setPartyType(isIn ? 'customer' : 'supplier'); setPartyId(''); setDocumentId(''); }}
                  className={`px-4 min-h-[38px] rounded-lg text-sm font-bold border ${
                    partyType === 'customer' || partyType === 'supplier' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300'
                  }`}
                >
                  {isIn ? 'عميل' : 'مورد'}
                </button>
              )}
              <button
                type="button"
                onClick={() => { setPartyType('account'); setPartyId(''); setDocumentId(''); }}
                className={`px-4 min-h-[38px] rounded-lg text-sm font-bold border ${
                  partyType === 'account' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                حساب عام
              </button>
              <button
                type="button"
                onClick={() => { setPartyType('other'); setPartyId(''); setDocumentId(''); }}
                className={`px-4 min-h-[38px] rounded-lg text-sm font-bold border ${
                  partyType === 'other' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                {isIn ? 'إيراد آخر' : 'مصروف / جهة أخرى'}
              </button>
            </div>
          </div>

          {partyType === 'account' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">الحساب العام</label>
                <select value={partyId} onChange={(e) => setPartyId(e.target.value)} className={inputClass}>
                  <option value="">— اختر —</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({GENERAL_ACCOUNT_KIND_LABELS_AR[a.kind]})
                    </option>
                  ))}
                </select>
                {accounts.length === 0 && (
                  <p className="text-xs text-slate-500 mt-1">لا توجد حسابات عامة بعد. أضفها من صفحة الحسابات ← الحسابات العامة.</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">البند (اختياري)</label>
                <input
                  type="text"
                  list={`voucher-categories-${direction}`}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={inputClass}
                  maxLength={80}
                  placeholder="اختر أو اكتب بنداً"
                />
              </div>
            </div>
          ) : partyType !== 'other' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">{partyType === 'customer' ? 'العميل' : 'المورد'}</label>
                <select value={partyId} onChange={(e) => { setPartyId(e.target.value); setDocumentId(''); }} className={inputClass}>
                  <option value="">— اختر —</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">عن فاتورة (اختياري)</label>
                <select
                  value={documentId}
                  onChange={(e) => {
                    setDocumentId(e.target.value);
                    const doc = openDocuments.find((d) => d.id === e.target.value);
                    if (doc) setAmount(String(doc.remaining));
                  }}
                  className={inputClass}
                  disabled={!selectedParty}
                >
                  <option value="">دفعة على الحساب</option>
                  {openDocuments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label} — متبقٍ {formatCurrency(d.remaining)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">{isIn ? 'اسم الدافع' : 'اسم المستفيد'}</label>
                <input type="text" value={partyName} onChange={(e) => setPartyName(e.target.value)} className={inputClass} maxLength={200} />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">البند</label>
                <input
                  type="text"
                  list={`voucher-categories-${direction}`}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={inputClass}
                  maxLength={80}
                  placeholder="اختر أو اكتب بنداً"
                />
              </div>
            </div>
          )}

          {canSpread && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer select-none">
                <input type="checkbox" checked={autoAllocate} onChange={(e) => setAutoAllocate(e.target.checked)} className="w-4 h-4" />
                توزيع المبلغ على الفواتير المفتوحة (الأقدم أولاً)
              </label>
              {!autoAllocate ? (
                <p className="text-xs text-slate-500">يُسجَّل المبلغ دفعةً على الحساب دون تغيير حالة أي فاتورة، الآن أو لاحقاً.</p>
              ) : openDocuments.length === 0 ? (
                <p className="text-xs text-slate-500">لا توجد فواتير مفتوحة؛ سيُحفظ المبلغ رصيداً على الحساب ويُستخدم تلقائياً لسداد الفواتير القادمة.</p>
              ) : spreadPlan && spreadPlan.shares.length > 0 ? (
                <div className="text-xs space-y-1">
                  {spreadPlan.shares.map((sh) => (
                    <div key={sh.id} className="flex items-center justify-between gap-2">
                      <span className="font-mono text-slate-600">{sh.label}</span>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums font-bold" dir="ltr">{formatCurrency(sh.share)}</span>
                        <span className={`px-1.5 rounded font-bold ${sh.settles ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                          {sh.settles ? 'تُسدَّد بالكامل' : `يتبقى ${formatCurrency(roundMoney(sh.remaining - sh.share))}`}
                        </span>
                      </span>
                    </div>
                  ))}
                  {spreadPlan.credit > 0 && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 text-indigo-700 font-bold">
                      <span>
                        {partyType === 'customer' ? 'يُحفظ رصيداً دائناً للعميل' : 'يُحفظ دفعةً مقدمة للمورد'}
                        <span className="block text-[11px] font-normal text-slate-500">يُستخدم تلقائياً لسداد الفواتير القادمة</span>
                      </span>
                      <span className="tabular-nums" dir="ltr">{formatCurrency(spreadPlan.credit)}</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  {openDocuments.length} فاتورة مفتوحة بإجمالي {formatCurrency(roundMoney(openDocuments.reduce((s, d) => s + d.remaining, 0)))}. أدخل المبلغ لمعاينة التوزيع.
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
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {canPrint ? (
            <label className="flex items-center gap-2 text-sm font-bold text-slate-600 cursor-pointer select-none">
              <input type="checkbox" checked={printAfterSave} onChange={(e) => setPrintAfterSave(e.target.checked)} className="w-4 h-4" />
              طباعة السند بعد الحفظ
            </label>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 min-h-[40px] rounded-lg font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-100">
              إلغاء
            </button>
            <button
              onClick={() => void submit()}
              disabled={saving}
              className={`px-6 py-2 min-h-[40px] rounded-lg font-bold text-white shadow flex items-center gap-2 disabled:opacity-60 ${
                isIn ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              <Save className="w-4 h-4" /> {saving ? 'جارٍ الحفظ…' : 'حفظ السند'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
