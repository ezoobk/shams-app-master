import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  Search,
  Printer,
  Trash2,
  Download,
  RefreshCw,
  Grid,
  List,
  Scale,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { usePrint } from '../../context/PrintContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { formatCurrency } from '../../utils/formatters';
import {
  DIRECTION_LABELS_AR,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS_AR,
  VOUCHER_PARTY_LABELS_AR,
  roundMoney,
  type PaymentDirection,
  type VoucherPartyType,
} from '../../config/payments';
import { deletePayment, listPayments, notifyPaymentTablesChanged, type PaymentView } from '../../api/paymentsApi';
import { VoucherFormModal, printPaymentReceipt } from '../../components/payments';

const monthStart = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const today = () => new Date().toISOString().slice(0, 10);

const purposeOf = (p: PaymentView) => {
  if (p.invoiceId || p.purchaseInvoiceId) {
    return `سداد ${p.purchaseInvoiceId ? 'فاتورة مشتريات' : 'فاتورة'} ${p.invoiceId || p.purchaseInvoiceId}`;
  }
  const spread = p.allocations ?? [];
  if (spread.length > 0) {
    const ids = spread.map((a) => a.invoiceId || a.purchaseInvoiceId).join('، ');
    const left = roundMoney(p.amount - spread.reduce((sum, a) => sum + a.amount, 0));
    return `سداد ${ids}${left > 0 ? ` + ${formatCurrency(left)} على الحساب` : ''}`;
  }
  return p.category || (p.partyType === 'other' ? '—' : 'دفعة على الحساب');
};

/** Treasury: every receipt and payment voucher, with filters, totals, printing and new vouchers. */
export const PaymentsView: React.FC = () => {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { setPrintData } = usePrint();
  const canCreate = hasPermission('payments', 'create');
  const canDelete = hasPermission('payments', 'delete');
  const canPrint = hasPermission('payments', 'print');
  const [viewMode, setViewMode] = useResponsiveViewMode('payments_viewMode', 'table');

  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const [direction, setDirection] = useState<'' | PaymentDirection>('');
  const [partyType, setPartyType] = useState<'' | VoucherPartyType>('');
  const [method, setMethod] = useState('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<PaymentView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formDirection, setFormDirection] = useState<PaymentDirection | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await listPayments({
      from: from || undefined,
      to: to || undefined,
      direction: direction || undefined,
      partyType: partyType || undefined,
    });
    setLoading(false);
    if (!res.success) {
      setError(res.error || 'تعذر تحميل السندات');
      return;
    }
    setRows(res.data ?? []);
  }, [from, to, direction, partyType]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onChange = () => void load();
    window.addEventListener('shams-payments-change', onChange);
    return () => window.removeEventListener('shams-payments-change', onChange);
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((p) => {
      if (method && p.method !== method) return false;
      if (!term) return true;
      return [p.id, p.partyName, p.reference, p.category, p.notes, p.invoiceId, p.purchaseInvoiceId, p.createdBy]
        .some((v) => String(v || '').toLowerCase().includes(term));
    });
  }, [rows, search, method]);

  const totals = useMemo(() => {
    let inSum = 0;
    let outSum = 0;
    for (const p of filtered) {
      if (p.direction === 'in') inSum += p.amount;
      else outSum += p.amount;
    }
    return { inSum: roundMoney(inSum), outSum: roundMoney(outSum), net: roundMoney(inSum - outSum) };
  }, [filtered]);

  const remove = async (p: PaymentView) => {
    const ok = await confirm({
      title: 'حذف السند',
      message: `حذف ${DIRECTION_LABELS_AR[p.direction]} ${p.id} بمبلغ ${formatCurrency(p.amount)}؟${
        p.invoiceId || p.purchaseInvoiceId ? ' سيعود المبلغ إلى رصيد الفاتورة.' : ''
      }`,
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    const res = await deletePayment(p.id);
    if (!res.success) {
      toast.error(res.error || 'تعذر حذف السند');
      return;
    }
    toast.success('تم حذف السند');
    notifyPaymentTablesChanged(p.partyType);
  };

  const exportExcel = () => {
    const headers = ['الرقم', 'التاريخ', 'النوع', 'الجهة', 'الاسم', 'البيان', 'طريقة الدفع', 'المرجع', 'قبض', 'صرف', 'بواسطة', 'ملاحظات'];
    const data = filtered.map((p) => [
      p.id,
      p.date,
      DIRECTION_LABELS_AR[p.direction],
      VOUCHER_PARTY_LABELS_AR[p.partyType],
      p.partyName,
      purposeOf(p),
      PAYMENT_METHOD_LABELS_AR[p.method] ?? p.method,
      p.reference || '',
      p.direction === 'in' ? p.amount : '',
      p.direction === 'out' ? p.amount : '',
      p.createdBy || '',
      p.notes || '',
    ]);
    const ws = XLSX.utils.aoa_to_sheet([
      headers,
      ...data,
      ['', '', '', '', '', 'الإجمالي', '', '', totals.inSum, totals.outSum, '', ''],
    ]);
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, 'السندات');
    XLSX.writeFile(wb, `سندات_الخزينة_${from || 'all'}_${to || today()}.xlsx`);
  };

  const inputClass = 'p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm bg-white';
  const amountClass = (p: PaymentView) => (p.direction === 'in' ? 'text-emerald-700' : 'text-red-600');

  const actions = (p: PaymentView, large = false) => (
    <div className="flex gap-1 justify-center">
      {canPrint && (
        <button
          onClick={() => void printPaymentReceipt(p, setPrintData)}
          className={`text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 rounded flex items-center justify-center ${large ? 'min-h-[38px] min-w-[38px]' : 'p-2'}`}
          title="طباعة السند"
        >
          <Printer className="w-4 h-4" />
        </button>
      )}
      {canDelete && (
        <button
          onClick={() => void remove(p)}
          className={`text-red-500 hover:text-red-600 bg-red-50 hover:bg-red-100 rounded flex items-center justify-center ${large ? 'min-h-[38px] min-w-[38px]' : 'p-2'}`}
          title="حذف السند"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  return (
    <PageContainer>
      <PageHeader
        title="الخزينة والسندات"
        icon={Wallet}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCreate && (
              <>
                <button
                  onClick={() => setFormDirection('in')}
                  className="min-h-[40px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center gap-1.5"
                >
                  <ArrowDownCircle className="w-4 h-4" /> سند قبض
                </button>
                <button
                  onClick={() => setFormDirection('out')}
                  className="min-h-[40px] px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center gap-1.5"
                >
                  <ArrowUpCircle className="w-4 h-4" /> سند صرف
                </button>
              </>
            )}
            <div className="flex bg-slate-200 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md ${viewMode === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500'}`}
                title="عرض كجدول"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md ${viewMode === 'cards' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500'}`}
                title="عرض كبطاقات"
              >
                <Grid className="w-4 h-4" />
              </button>
            </div>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="text-xs font-bold text-emerald-700 flex items-center gap-1.5"><ArrowDownCircle className="w-4 h-4" /> إجمالي المقبوضات</div>
          <div className="text-xl font-black text-emerald-800 tabular-nums mt-1" dir="ltr">{formatCurrency(totals.inSum)}</div>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-xl p-4">
          <div className="text-xs font-bold text-red-700 flex items-center gap-1.5"><ArrowUpCircle className="w-4 h-4" /> إجمالي المدفوعات</div>
          <div className="text-xl font-black text-red-700 tabular-nums mt-1" dir="ltr">{formatCurrency(totals.outSum)}</div>
        </div>
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4">
          <div className="text-xs font-bold text-indigo-700 flex items-center gap-1.5"><Scale className="w-4 h-4" /> صافي الحركة</div>
          <div className={`text-xl font-black tabular-nums mt-1 ${totals.net >= 0 ? 'text-indigo-800' : 'text-red-700'}`} dir="ltr">
            {formatCurrency(totals.net)}
          </div>
        </div>
      </div>

      <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200 shadow-sm mb-4 flex flex-wrap items-end gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالرقم أو الاسم أو المرجع أو البند…"
            className={`${inputClass} w-full ps-9`}
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-500 mb-1">من</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-500 mb-1">إلى</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
        </div>
        <select value={direction} onChange={(e) => setDirection(e.target.value as '' | PaymentDirection)} className={inputClass} aria-label="نوع السند">
          <option value="">كل السندات</option>
          <option value="in">سندات القبض</option>
          <option value="out">سندات الصرف</option>
        </select>
        <select value={partyType} onChange={(e) => setPartyType(e.target.value as '' | VoucherPartyType)} className={inputClass} aria-label="الجهة">
          <option value="">كل الجهات</option>
          <option value="customer">العملاء</option>
          <option value="supplier">الموردون</option>
          <option value="account">الحسابات العامة</option>
          <option value="other">مصروفات وإيرادات أخرى</option>
        </select>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass} aria-label="طريقة الدفع">
          <option value="">كل طرق الدفع</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>{PAYMENT_METHOD_LABELS_AR[m]}</option>
          ))}
        </select>
        <button onClick={() => void load()} className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center gap-1.5" title="تحديث">
          <RefreshCw className="w-4 h-4" />
        </button>
        <button onClick={exportExcel} disabled={filtered.length === 0} className="min-h-[38px] px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-sm flex items-center gap-1.5 disabled:opacity-50">
          <Download className="w-4 h-4" /> Excel
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-slate-400">جارٍ التحميل…</div>
        ) : error ? (
          <div className="p-10 text-center text-red-600 font-bold">{error}</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-slate-400">لا توجد سندات مطابقة في هذه الفترة.</div>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm min-w-[860px]">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-3">الرقم</th>
                  <th className="p-3 text-center">التاريخ</th>
                  <th className="p-3 text-center">النوع</th>
                  <th className="p-3">الجهة</th>
                  <th className="p-3">البيان</th>
                  <th className="p-3 text-center">طريقة الدفع</th>
                  <th className="p-3 text-center">المبلغ</th>
                  <th className="p-3 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold text-slate-700 whitespace-nowrap">{p.id}</td>
                    <td className="p-3 text-center text-slate-500 whitespace-nowrap">{new Date(p.date).toLocaleDateString('ar-LY')}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${p.direction === 'in' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                        {DIRECTION_LABELS_AR[p.direction]}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-slate-800">{p.partyName}</div>
                      <div className="text-[11px] text-slate-400">{VOUCHER_PARTY_LABELS_AR[p.partyType]}</div>
                    </td>
                    <td className="p-3 text-slate-600">
                      {purposeOf(p)}
                      {p.reference && <div className="text-[11px] text-slate-400 font-mono">{p.reference}</div>}
                    </td>
                    <td className="p-3 text-center text-slate-600">{PAYMENT_METHOD_LABELS_AR[p.method] ?? p.method}</td>
                    <td className={`p-3 text-center font-black tabular-nums ${amountClass(p)}`} dir="ltr">
                      {p.direction === 'out' ? '-' : '+'}{formatCurrency(p.amount)}
                    </td>
                    <td className="p-3">{actions(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 bg-slate-50/50">
            {filtered.map((p) => (
              <div key={p.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-2">
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-slate-600">{p.id}</div>
                    <div className="text-xs text-slate-400">{new Date(p.date).toLocaleDateString('ar-LY')}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${p.direction === 'in' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                    {DIRECTION_LABELS_AR[p.direction]}
                  </span>
                </div>
                <div className="font-bold text-slate-800 break-words">{p.partyName}</div>
                <div className="text-xs text-slate-500">{purposeOf(p)} · {PAYMENT_METHOD_LABELS_AR[p.method] ?? p.method}</div>
                <div className="flex justify-between items-center pt-2 border-t border-slate-100">
                  <span className={`text-lg font-black tabular-nums ${amountClass(p)}`} dir="ltr">
                    {p.direction === 'out' ? '-' : '+'}{formatCurrency(p.amount)}
                  </span>
                  {actions(p, true)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {formDirection && (
        <VoucherFormModal initialDirection={formDirection} onClose={() => setFormDirection(null)} onSaved={() => void load()} />
      )}
    </PageContainer>
  );
};
