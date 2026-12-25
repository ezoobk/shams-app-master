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
import { Button, IconButton } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card, StatCard } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input, Select } from '../../components/ui/Field';
import { RefText } from '../../components/ui/RefText';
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
import { localDateISO } from '../../utils/localDate';

const monthStart = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const today = () => localDateISO();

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

/** Same text as purposeOf, with each document number kept in its own left-to-right run. */
const PurposeText: React.FC<{ p: PaymentView }> = ({ p }) => {
  const single = p.invoiceId || p.purchaseInvoiceId;
  if (single) {
    return (
      <>
        سداد {p.purchaseInvoiceId ? 'فاتورة مشتريات' : 'فاتورة'} <RefText value={single} className="text-xs font-medium block w-fit" />
      </>
    );
  }
  const spread = p.allocations ?? [];
  if (spread.length > 0) {
    const left = roundMoney(p.amount - spread.reduce((sum, a) => sum + a.amount, 0));
    return (
      <>
        سداد{' '}
        {spread.map((a, i) => (
          <React.Fragment key={`${a.invoiceId || a.purchaseInvoiceId}-${i}`}>
            <RefText value={String(a.invoiceId || a.purchaseInvoiceId)} className="text-xs font-medium block w-fit" />
          </React.Fragment>
        ))}
        {left > 0 && (
          <>
            {' + '}
            <span dir="ltr">{formatCurrency(left)}</span> على الحساب
          </>
        )}
      </>
    );
  }
  return <>{purposeOf(p)}</>;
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

  const amountClass = (p: PaymentView) => (p.direction === 'in' ? 'text-success-ink' : 'text-danger-ink');
  const directionBadge = (p: PaymentView, className = '') => (
    <Badge tone={p.direction === 'in' ? 'success' : 'danger'} className={`whitespace-nowrap ${className}`}>
      {DIRECTION_LABELS_AR[p.direction]}
    </Badge>
  );

  const actions = (p: PaymentView) => (
    <div className="flex gap-1 justify-center">
      {canPrint && <IconButton icon={Printer} size="sm" label={`طباعة السند ${p.id}`} onClick={() => void printPaymentReceipt(p, setPrintData)} />}
      {canDelete && (
        <IconButton
          icon={Trash2}
          size="sm"
          label={`حذف السند ${p.id}`}
          onClick={() => void remove(p)}
          className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
        />
      )}
    </div>
  );

  return (
    <PageContainer>
      <PageHeader
        title="الخزينة والسندات"
        subtitle="سندات القبض والصرف لكل الجهات، مع الطباعة والتصدير"
        icon={Wallet}
        actions={
          <>
            <div role="group" aria-label="طريقة العرض" className="flex p-0.5 rounded-control bg-surface-muted">
              {([
                { mode: 'table', icon: List, label: 'عرض كجدول' },
                { mode: 'cards', icon: Grid, label: 'عرض كبطاقات' },
              ] as const).map(({ mode, icon: Icon, label }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  aria-pressed={viewMode === mode}
                  aria-label={label}
                  title={label}
                  className={`h-9 w-9 flex items-center justify-center rounded-control transition-colors ${
                    viewMode === mode ? 'bg-surface-card shadow-card text-brand-primary' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </button>
              ))}
            </div>
            {canCreate && (
              <div data-guide="pay-new" className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" icon={ArrowUpCircle} onClick={() => setFormDirection('out')} className="[&>svg]:text-danger-ink">
                  سند صرف
                </Button>
                <Button icon={ArrowDownCircle} onClick={() => setFormDirection('in')}>
                  سند قبض
                </Button>
              </div>
            )}
          </>
        }
      />

      <div data-guide="pay-stats" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard label="إجمالي المقبوضات" icon={ArrowDownCircle} value={<span dir="ltr" className="text-success-ink">{formatCurrency(totals.inSum)}</span>} />
        <StatCard label="إجمالي المدفوعات" icon={ArrowUpCircle} value={<span dir="ltr" className="text-danger-ink">{formatCurrency(totals.outSum)}</span>} />
        <StatCard
          label="صافي الحركة"
          icon={Scale}
          value={<span dir="ltr" className={totals.net < 0 ? 'text-danger-ink' : ''}>{formatCurrency(totals.net)}</span>}
          note={`${filtered.length} سند في الفترة المحددة`}
        />
      </div>

      <Card data-guide="pay-filters" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" aria-hidden="true" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالرقم أو الاسم أو المرجع أو البند…"
              aria-label="بحث في السندات"
              className="ps-9"
            />
          </div>
          <IconButton icon={RefreshCw} variant="secondary" label="تحديث" loading={loading} onClick={() => void load()} />
          <Button variant="secondary" icon={Download} onClick={exportExcel} disabled={filtered.length === 0}>
            Excel
          </Button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 xl:grid-cols-5 gap-3">
          <Field label="من">
            {({ id }) => <Input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}
          </Field>
          <Field label="إلى">
            {({ id }) => <Input id={id} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}
          </Field>
          <Field label="نوع السند">
            {({ id }) => (
              <Select id={id} value={direction} onChange={(e) => setDirection(e.target.value as '' | PaymentDirection)}>
                <option value="">كل السندات</option>
                <option value="in">سندات القبض</option>
                <option value="out">سندات الصرف</option>
              </Select>
            )}
          </Field>
          <Field label="الجهة">
            {({ id }) => (
              <Select id={id} value={partyType} onChange={(e) => setPartyType(e.target.value as '' | VoucherPartyType)}>
                <option value="">كل الجهات</option>
                <option value="customer">العملاء</option>
                <option value="supplier">الموردون</option>
                <option value="account">الحسابات العامة</option>
                <option value="other">مصروفات وإيرادات أخرى</option>
              </Select>
            )}
          </Field>
          <Field label="طريقة الدفع">
            {({ id }) => (
              <Select id={id} value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="">كل طرق الدفع</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS_AR[m]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      </Card>

      {loading && rows.length === 0 ? (
        <Card className="p-10 text-center text-ink-muted">جارٍ التحميل…</Card>
      ) : error ? (
        <div role="alert" className="bg-danger-soft text-danger-ink font-bold rounded-card p-6 text-center">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="لا توجد سندات مطابقة في هذه الفترة"
          description="غيّر الفترة أو التصفية، أو أنشئ سند قبض أو صرف جديداً."
        />
      ) : viewMode === 'table' ? (
        <Card flush>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm min-w-[860px]">
              <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
                <tr>
                  <th className="px-3 py-3 font-bold">الرقم</th>
                  <th className="px-3 py-3 font-bold text-center">التاريخ</th>
                  <th className="px-3 py-3 font-bold text-center">النوع</th>
                  <th className="px-3 py-3 font-bold">الجهة</th>
                  <th className="px-3 py-3 font-bold">البيان</th>
                  <th className="px-3 py-3 font-bold text-center whitespace-nowrap">طريقة الدفع</th>
                  <th className="px-3 py-3 font-bold text-center">المبلغ</th>
                  <th className="px-3 py-3 font-bold text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-muted/60">
                    <td className="px-3 py-3 font-mono font-bold text-ink whitespace-nowrap">
                      <RefText value={p.id} />
                    </td>
                    <td className="px-3 py-3 text-center text-ink-muted whitespace-nowrap tabular-nums">{new Date(p.date).toLocaleDateString('ar-LY')}</td>
                    <td className="px-3 py-3 text-center">{directionBadge(p)}</td>
                    <td className="px-3 py-3 min-w-[9rem]">
                      <div className="font-bold text-ink">{p.partyName}</div>
                      <div className="text-xs text-ink-muted">{VOUCHER_PARTY_LABELS_AR[p.partyType]}</div>
                    </td>
                    <td className="px-3 py-3 text-ink-muted min-w-[14rem]">
                      <PurposeText p={p} />
                      {p.reference && (
                        <div className="text-xs font-mono">
                          <span dir="ltr">{p.reference}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center text-ink-muted whitespace-nowrap">{PAYMENT_METHOD_LABELS_AR[p.method] ?? p.method}</td>
                    <td className={`px-3 py-3 text-center font-bold tabular-nums whitespace-nowrap ${amountClass(p)}`} dir="ltr">
                      {p.direction === 'out' ? '-' : '+'}
                      {formatCurrency(p.amount)}
                    </td>
                    <td className="px-3 py-3">{actions(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <Card as="article" key={p.id} className="flex flex-col gap-2">
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <RefText value={p.id} className="font-mono text-sm font-bold text-ink" />
                  <div className="text-xs text-ink-muted tabular-nums">{new Date(p.date).toLocaleDateString('ar-LY')}</div>
                </div>
                {directionBadge(p, 'shrink-0')}
              </div>
              <div className="font-bold text-ink break-words">{p.partyName}</div>
              <div className="text-sm text-ink-muted">
                <PurposeText p={p} /> · {PAYMENT_METHOD_LABELS_AR[p.method] ?? p.method}
              </div>
              <div className="flex justify-between items-center pt-3 mt-auto border-t border-border-subtle">
                <span className={`text-lg font-bold tabular-nums ${amountClass(p)}`} dir="ltr">
                  {p.direction === 'out' ? '-' : '+'}
                  {formatCurrency(p.amount)}
                </span>
                {actions(p)}
              </div>
            </Card>
          ))}
        </div>
      )}

      {formDirection && (
        <VoucherFormModal initialDirection={formDirection} onClose={() => setFormDirection(null)} onSaved={() => void load()} />
      )}
    </PageContainer>
  );
};
