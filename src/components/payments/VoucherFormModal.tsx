import React, { useMemo, useState } from 'react';
import { X, Save, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { usePrint } from '../../context/PrintContext';
import { useCustomers } from '../../context/CustomersContext';
import { useSuppliers } from '../../context/SuppliersContext';
import { useInvoices } from '../../context/InvoicesContext';
import { usePurchases } from '../../context/PurchasesContext';
import { useSubscription } from '../../context/SubscriptionContext';
import { formatCurrency } from '../../utils/formatters';
import {
  EXPENSE_CATEGORIES_AR,
  INCOME_CATEGORIES_AR,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS_AR,
  RECEIVABLE_INVOICE_TYPE,
  remainingAmount,
  roundMoney,
  type PaymentDirection,
  type PaymentMethod,
  type VoucherPartyType,
} from '../../config/payments';
import { createPayment, notifyPaymentTablesChanged } from '../../api/paymentsApi';
import { printPaymentReceipt } from './printPaymentReceipt';

export interface VoucherFormModalProps {
  initialDirection?: PaymentDirection;
  onClose: () => void;
  onSaved?: () => void;
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Issues a receipt (قبض) or payment (صرف) voucher from the treasury page: to a customer or supplier
 * (optionally settling one of their open invoices) or a general voucher for expenses and other income.
 */
export const VoucherFormModal: React.FC<VoucherFormModalProps> = ({ initialDirection = 'in', onClose, onSaved }) => {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const { setPrintData } = usePrint();
  const { customers } = useCustomers();
  const { suppliers } = useSuppliers();
  const { invoices } = useInvoices();
  const { purchaseInvoices } = usePurchases();
  const { hasFeature, isLoading: subLoading } = useSubscription();
  const canPrint = hasPermission('payments', 'print');
  const salesAllowed = subLoading || hasFeature('invoices');
  const purchasesAllowed = subLoading || hasFeature('purchases');

  const [direction, setDirection] = useState<PaymentDirection>(initialDirection);
  const partyOptionAllowed = direction === 'in' ? salesAllowed : purchasesAllowed;
  const [partyType, setPartyType] = useState<VoucherPartyType>(partyOptionAllowed ? (initialDirection === 'in' ? 'customer' : 'supplier') : 'other');
  const [partyId, setPartyId] = useState('');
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

  const switchDirection = (next: PaymentDirection) => {
    setDirection(next);
    const allowed = next === 'in' ? salesAllowed : purchasesAllowed;
    setPartyType(allowed ? (next === 'in' ? 'customer' : 'supplier') : 'other');
    setPartyId('');
    setDocumentId('');
    setCategory('');
  };

  const parties = partyType === 'customer' ? customers : partyType === 'supplier' ? suppliers : [];
  const selectedParty = parties.find((p) => String(p.id) === partyId);

  /** Open (not fully paid) invoices of the selected party, oldest first. */
  const openDocuments = useMemo(() => {
    if (!selectedParty) return [];
    const matches = (id?: string, name?: string) => (id ? id === selectedParty.id : name === selectedParty.name);
    if (partyType === 'customer') {
      return (invoices || [])
        .filter((inv) => inv.type === RECEIVABLE_INVOICE_TYPE && matches(inv.customerId, inv.customerName))
        .map((inv) => ({ id: inv.id, label: inv.id, date: inv.date, remaining: remainingAmount(inv.netTotal, inv.paidAmount) }))
        .filter((d) => d.remaining > 0)
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    }
    return (purchaseInvoices || [])
      .filter((inv) => inv.status !== 'draft' && (inv.items?.length ?? 0) > 0 && matches(inv.supplierId, inv.supplierName))
      .map((inv) => ({
        id: inv.id,
        label: inv.invoiceNumber ? `${inv.invoiceNumber} (${inv.id})` : inv.id,
        date: inv.date,
        remaining: remainingAmount(inv.netTotal, inv.paidAmount),
      }))
      .filter((d) => d.remaining > 0)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }, [selectedParty, partyType, invoices, purchaseInvoices]);

  const selectedDoc = openDocuments.find((d) => d.id === documentId);

  const submit = async () => {
    const value = roundMoney(Number(amount));
    if (!(value > 0)) return toast.warning('أدخل مبلغاً صحيحاً أكبر من صفر');
    if (partyType !== 'other' && !partyId) return toast.warning(partyType === 'customer' ? 'اختر العميل' : 'اختر المورد');
    if (partyType === 'other' && !partyName.trim()) return toast.warning(direction === 'in' ? 'أدخل اسم الدافع' : 'أدخل اسم المستفيد');
    if (partyType === 'other' && !category.trim()) return toast.warning('اختر بند السند');
    if (selectedDoc && value > selectedDoc.remaining + 0.0005) {
      return toast.warning(`المبلغ يتجاوز المتبقي على الفاتورة (${formatCurrency(selectedDoc.remaining)})`);
    }
    setSaving(true);
    const res = await createPayment({
      partyType,
      direction: partyType === 'other' ? direction : undefined,
      category: category.trim() || null,
      partyName: partyType === 'other' ? partyName.trim() : null,
      partyId: partyType === 'other' ? null : partyId,
      invoiceId: partyType === 'customer' && documentId ? documentId : null,
      purchaseInvoiceId: partyType === 'supplier' && documentId ? documentId : null,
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
                    partyType !== 'other' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300'
                  }`}
                >
                  {isIn ? 'عميل' : 'مورد'}
                </button>
              )}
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

          {partyType !== 'other' ? (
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
                <datalist id={`voucher-categories-${direction}`}>
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
          )}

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
