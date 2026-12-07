import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BookOpen,
  Edit,
  FileText,
  Grid,
  List,
  Phone,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { PageContainer } from '../../components/ui/PageContainer';
import { StatementModal, VoucherFormModal } from '../../components/payments';
import { deleteGeneralAccount, listGeneralAccounts, type GeneralAccount } from '../../api/paymentsApi';
import { normalizeArabicLetters } from '../../config/partyNames';
import { GENERAL_ACCOUNT_KIND_LABELS_AR, roundMoney, type GeneralAccountKind, type PaymentDirection } from '../../config/payments';
import { formatCurrency } from '../../utils/formatters';
import { GeneralAccountFormModal } from './GeneralAccountFormModal';

type BalanceFilter = 'all' | 'debit' | 'settled' | 'credit';

const KIND_BADGE: Record<GeneralAccountKind, string> = {
  expense: 'bg-red-50 text-red-700 border-red-200',
  revenue: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  advance: 'bg-amber-50 text-amber-700 border-amber-200',
  other: 'bg-slate-100 text-slate-600 border-slate-200',
};

const balanceClass = (b: number) => (b > 0.0005 ? 'text-red-600' : b < -0.0005 ? 'text-emerald-700' : 'text-slate-400');
const balanceSide = (b: number) => (b > 0.0005 ? 'مدين' : b < -0.0005 ? 'دائن' : '');

/**
 * General accounts (الحسابات العامة): expense heads, other income, advances and custody. Treasury vouchers
 * posted to an account build its balance (opening + paid out − received) and its statement.
 */
export const GeneralAccountsView: React.FC = () => {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const canCreate = hasPermission('payments', 'create');
  const canDelete = hasPermission('payments', 'delete');
  const [viewMode, setViewMode] = useResponsiveViewMode('general_accounts_view_mode', 'table');

  const [accounts, setAccounts] = useState<GeneralAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'' | GeneralAccountKind>('');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('all');

  const [editing, setEditing] = useState<GeneralAccount | 'new' | null>(null);
  const [statementFor, setStatementFor] = useState<GeneralAccount | null>(null);
  const [voucherFor, setVoucherFor] = useState<{ account: GeneralAccount; direction: PaymentDirection } | null>(null);

  const load = useCallback(async () => {
    const res = await listGeneralAccounts();
    setLoading(false);
    if (!res.success || !res.data) {
      setError(res.error || 'تعذر تحميل الحسابات العامة');
      return;
    }
    setError(null);
    setAccounts(res.data);
  }, []);

  useEffect(() => {
    void load();
    const onChange = () => void load();
    window.addEventListener('shams-payments-change', onChange);
    return () => window.removeEventListener('shams-payments-change', onChange);
  }, [load]);

  const visible = useMemo(() => {
    const term = normalizeArabicLetters(search.trim());
    const digits = search.replace(/\D/g, '');
    return accounts.filter((a) => {
      if (term) {
        const hit =
          normalizeArabicLetters(a.name).includes(term) ||
          normalizeArabicLetters(a.notes || '').includes(term) ||
          (digits.length >= 3 && String(a.phone || '').replace(/\D/g, '').includes(digits));
        if (!hit) return false;
      }
      if (kindFilter && a.kind !== kindFilter) return false;
      if (balanceFilter === 'debit' && !(a.balance > 0.0005)) return false;
      if (balanceFilter === 'settled' && Math.abs(a.balance) > 0.0005) return false;
      if (balanceFilter === 'credit' && !(a.balance < -0.0005)) return false;
      return true;
    });
  }, [accounts, search, kindFilter, balanceFilter]);

  const totals = useMemo(
    () => ({
      out: roundMoney(visible.reduce((s, a) => s + a.totalOut, 0)),
      in: roundMoney(visible.reduce((s, a) => s + a.totalIn, 0)),
    }),
    [visible]
  );
  const isFiltered = Boolean(search || kindFilter || balanceFilter !== 'all');

  const remove = async (a: GeneralAccount) => {
    if (a.vouchersCount > 0) {
      toast.warning('لا يمكن حذف حساب عليه سندات. احذف سنداته من صفحة الخزينة أولاً.');
      return;
    }
    const ok = await confirm({
      title: 'حذف الحساب',
      message: `هل تريد حذف الحساب «${a.name}»؟`,
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    const res = await deleteGeneralAccount(a.id);
    if (!res.success) {
      toast.error(res.error || 'تعذر حذف الحساب');
      return;
    }
    toast.success('تم حذف الحساب');
    void load();
  };

  const actions = (a: GeneralAccount, compact = false) => (
    <div className={`flex items-center gap-1 ${compact ? 'flex-wrap' : 'justify-center'}`}>
      {canCreate && (
        <>
          <button
            onClick={() => setVoucherFor({ account: a, direction: 'out' })}
            className="p-2 rounded-lg text-red-600 hover:bg-red-50"
            title="سند صرف على هذا الحساب"
          >
            <ArrowUpCircle className="w-4 h-4" />
          </button>
          <button
            onClick={() => setVoucherFor({ account: a, direction: 'in' })}
            className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50"
            title="سند قبض على هذا الحساب"
          >
            <ArrowDownCircle className="w-4 h-4" />
          </button>
        </>
      )}
      <button onClick={() => setStatementFor(a)} className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50" title="كشف حساب">
        <FileText className="w-4 h-4" />
      </button>
      {canCreate && (
        <button onClick={() => setEditing(a)} className="p-2 rounded-lg text-blue-600 hover:bg-blue-50" title="تعديل الحساب">
          <Edit className="w-4 h-4" />
        </button>
      )}
      {canDelete && (
        <button onClick={() => void remove(a)} className="p-2 rounded-lg text-red-500 hover:bg-red-50" title="حذف الحساب">
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  const balanceCell = (b: number) => (
    <span className={`font-bold tabular-nums ${balanceClass(b)}`}>
      <span dir="ltr">{formatCurrency(Math.abs(b))}</span>
      {balanceSide(b) && <span className="text-[11px] font-bold ms-1">{balanceSide(b)}</span>}
    </span>
  );

  return (
    <PageContainer className="relative pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2.5">
            <BookOpen className="w-7 h-7 text-indigo-600" />
            الحسابات العامة
          </h1>
          <p className="text-sm text-slate-500 mt-1">حسابات المصروفات والإيرادات الأخرى والسُّلف والعُهد، وأرصدتها من سندات الخزينة</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setViewMode('cards')}
              className={`p-2 min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center ${viewMode === 'cards' ? 'bg-white shadow-sm text-indigo-700' : 'text-slate-500'}`}
              title="عرض كبطاقات"
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-2 min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center ${viewMode === 'table' ? 'bg-white shadow-sm text-indigo-700' : 'text-slate-500'}`}
              title="عرض كجدول"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          {canCreate && (
            <button
              onClick={() => setEditing('new')}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl font-bold shadow-sm flex items-center gap-2 text-sm"
            >
              <Plus className="w-4 h-4" /> حساب جديد
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold text-slate-400 mb-1">إجمالي المصروف (صرف)</div>
          <div className="text-xl font-black text-red-600 tabular-nums" dir="ltr">{formatCurrency(totals.out)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold text-slate-400 mb-1">إجمالي المقبوض (قبض)</div>
          <div className="text-xl font-black text-emerald-600 tabular-nums" dir="ltr">{formatCurrency(totals.in)}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold text-slate-400 mb-1">عدد الحسابات</div>
          <div className="text-xl font-black text-slate-800 tabular-nums">{visible.length}</div>
        </div>
      </div>

      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو الهاتف أو الملاحظات…"
            className="w-full p-2 ps-9 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm"
          />
        </div>
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as '' | GeneralAccountKind)}
          className="p-2 border border-slate-300 rounded-lg outline-none text-sm bg-white"
          aria-label="نوع الحساب"
        >
          <option value="">كل الأنواع</option>
          {(Object.keys(GENERAL_ACCOUNT_KIND_LABELS_AR) as GeneralAccountKind[]).map((k) => (
            <option key={k} value={k}>{GENERAL_ACCOUNT_KIND_LABELS_AR[k]}</option>
          ))}
        </select>
        <select
          value={balanceFilter}
          onChange={(e) => setBalanceFilter(e.target.value as BalanceFilter)}
          className="p-2 border border-slate-300 rounded-lg outline-none text-sm bg-white"
          aria-label="الرصيد"
        >
          <option value="all">كل الأرصدة</option>
          <option value="debit">رصيد مدين</option>
          <option value="settled">رصيد صفري</option>
          <option value="credit">رصيد دائن</option>
        </select>
        {isFiltered && (
          <button
            onClick={() => { setSearch(''); setKindFilter(''); setBalanceFilter('all'); }}
            className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm"
          >
            مسح الفلاتر
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-slate-400">جارٍ التحميل…</div>
      ) : error ? (
        <div className="bg-white p-10 rounded-xl border border-red-200 text-center text-red-600 font-bold">{error}</div>
      ) : visible.length === 0 ? (
        <div className="bg-white p-10 rounded-xl border border-slate-200 text-center text-slate-400 font-medium">
          {isFiltered
            ? 'لا توجد نتائج تطابق بحثك'
            : 'لا توجد حسابات عامة بعد. أضف حسابات مثل «الإيجار» أو «سلفة موظف» لتتابع أرصدتها من سندات الخزينة.'}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((a) => (
            <div key={a.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-800 break-words">{a.name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${KIND_BADGE[a.kind]}`}>
                      {GENERAL_ACCOUNT_KIND_LABELS_AR[a.kind]}
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">{a.id}</span>
                  </div>
                </div>
                {balanceCell(a.balance)}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-red-50/60 rounded-lg p-2">
                  <div className="text-slate-500 font-bold">صرف</div>
                  <div className="font-bold tabular-nums text-red-700" dir="ltr">{formatCurrency(a.totalOut)}</div>
                </div>
                <div className="bg-emerald-50/60 rounded-lg p-2">
                  <div className="text-slate-500 font-bold">قبض</div>
                  <div className="font-bold tabular-nums text-emerald-700" dir="ltr">{formatCurrency(a.totalIn)}</div>
                </div>
              </div>
              {a.phone && (
                <div className="text-xs text-slate-600 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" /> <span dir="ltr" className="font-mono">{a.phone}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-100">{actions(a, true)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start text-sm">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-3">الحساب</th>
                  <th className="p-3">النوع</th>
                  <th className="p-3 text-center">صرف</th>
                  <th className="p-3 text-center">قبض</th>
                  <th className="p-3 text-center whitespace-nowrap">الرصيد الحالي</th>
                  <th className="p-3 text-center whitespace-nowrap">آخر سند</th>
                  <th className="p-3 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((a) => (
                  <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="p-3">
                      <div className="font-bold text-slate-800">{a.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {a.id}
                        {a.phone ? ` · ${a.phone}` : ''}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${KIND_BADGE[a.kind]}`}>
                        {GENERAL_ACCOUNT_KIND_LABELS_AR[a.kind]}
                      </span>
                    </td>
                    <td className="p-3 text-center tabular-nums text-red-700" dir="ltr">{formatCurrency(a.totalOut)}</td>
                    <td className="p-3 text-center tabular-nums text-emerald-700" dir="ltr">{formatCurrency(a.totalIn)}</td>
                    <td className="p-3 text-center">{balanceCell(a.balance)}</td>
                    <td className="p-3 text-center text-xs text-slate-500 tabular-nums">
                      {a.lastVoucherDate ? new Date(a.lastVoucherDate).toLocaleDateString('ar-LY') : '—'}
                    </td>
                    <td className="p-3">{actions(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && (
        <GeneralAccountFormModal
          account={editing === 'new' ? null : editing}
          accounts={accounts}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
      {statementFor && (
        <StatementModal partyType="account" partyId={statementFor.id} partyName={statementFor.name} onClose={() => setStatementFor(null)} />
      )}
      {voucherFor && (
        <VoucherFormModal
          initialDirection={voucherFor.direction}
          initialParty={{ type: 'account', id: voucherFor.account.id }}
          onClose={() => setVoucherFor(null)}
          onSaved={() => void load()}
        />
      )}
    </PageContainer>
  );
};
