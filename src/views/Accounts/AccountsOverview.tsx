import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Building2,
  FileText,
  RefreshCw,
  Scale,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { StatementModal } from '../../components/payments';
import {
  listGeneralAccounts,
  listPartyBalances,
  type AgingBuckets,
} from '../../api/paymentsApi';
import { normalizeArabicLetters } from '../../config/partyNames';
import { GENERAL_ACCOUNT_KIND_LABELS_AR, roundMoney, type PartyType } from '../../config/payments';
import type { AccountsSubTab } from '../../context/navigationHelpers';
import { formatCurrency } from '../../utils/formatters';

type QuickFilter = 'all' | 'receivable' | 'overdue' | 'payable' | 'credits' | 'accounts' | 'settled';
type SortKey = 'balance_desc' | 'balance_asc' | 'overdue' | 'name';

interface OverviewRow {
  key: string;
  type: PartyType;
  id: string;
  name: string;
  /** Customer: what they owe us. Supplier: what we owe them. Account: debit (+) / credit (−). */
  balance: number;
  aging: AgingBuckets | null;
  subLabel: string;
}

const EPS = 0.0005;
const TYPE_LABEL: Record<PartyType, string> = { customer: 'عميل', supplier: 'مورد', account: 'حساب عام' };
const TYPE_BADGE: Record<PartyType, string> = {
  customer: 'bg-blue-50 text-blue-700 border-blue-200',
  supplier: 'bg-violet-50 text-violet-700 border-violet-200',
  account: 'bg-amber-50 text-amber-700 border-amber-200',
};
const TYPE_TAB: Record<PartyType, AccountsSubTab> = { customer: 'customers', supplier: 'suppliers', account: 'accounts' };

/** Plain-language side of a balance for each party type. */
function balanceSide(row: OverviewRow): { text: string; tone: string } {
  const b = row.balance;
  if (Math.abs(b) <= EPS) return { text: 'مسدد', tone: 'text-slate-400' };
  if (row.type === 'customer') return b > 0 ? { text: 'مستحق لنا', tone: 'text-red-600' } : { text: 'رصيد دائن له', tone: 'text-emerald-700' };
  if (row.type === 'supplier') return b > 0 ? { text: 'مستحق له', tone: 'text-red-600' } : { text: 'دفعة مقدمة', tone: 'text-emerald-700' };
  return b > 0 ? { text: 'مدين', tone: 'text-red-600' } : { text: 'دائن', tone: 'text-emerald-700' };
}

const overdueOf = (row: OverviewRow) => (row.aging ? roundMoney(row.aging.over90) : 0);

export interface AccountsOverviewProps {
  canSeeCustomers: boolean;
  canSeeSuppliers: boolean;
  onOpenTab: (tab: AccountsSubTab) => void;
}

/**
 * Accounts overview: receivables, payables, credits and general accounts at a glance, with quick filter
 * buttons over one combined list of every party that has a balance or activity.
 */
export const AccountsOverview: React.FC<AccountsOverviewProps> = ({ canSeeCustomers, canSeeSuppliers, onOpenTab }) => {
  const [rows, setRows] = useState<OverviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<QuickFilter>('all');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('balance_desc');
  const [statementFor, setStatementFor] = useState<OverviewRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [cust, sup, acc] = await Promise.all([
      canSeeCustomers ? listPartyBalances('customer') : Promise.resolve(null),
      canSeeSuppliers ? listPartyBalances('supplier') : Promise.resolve(null),
      listGeneralAccounts(),
    ]);
    setLoading(false);
    const failed = [cust, sup, acc].find((r) => r && !r.success);
    if (failed) {
      setError(failed.error || 'تعذر تحميل الأرصدة');
      return;
    }
    setError(null);
    const next: OverviewRow[] = [];
    for (const b of cust?.data ?? []) {
      next.push({ key: `c:${b.partyId}`, type: 'customer', id: b.partyId, name: b.partyName, balance: b.balance, aging: b.aging, subLabel: '' });
    }
    for (const b of sup?.data ?? []) {
      next.push({ key: `s:${b.partyId}`, type: 'supplier', id: b.partyId, name: b.partyName, balance: b.balance, aging: b.aging, subLabel: '' });
    }
    for (const a of acc.data ?? []) {
      if (a.vouchersCount === 0 && Math.abs(a.openingBalance) <= EPS) continue;
      next.push({ key: `a:${a.id}`, type: 'account', id: a.id, name: a.name, balance: a.balance, aging: null, subLabel: GENERAL_ACCOUNT_KIND_LABELS_AR[a.kind] });
    }
    setRows(next);
  }, [canSeeCustomers, canSeeSuppliers]);

  useEffect(() => {
    void load();
    const onChange = () => void load();
    window.addEventListener('shams-payments-change', onChange);
    return () => window.removeEventListener('shams-payments-change', onChange);
  }, [load]);

  const stats = useMemo(() => {
    const sum = (list: OverviewRow[]) => roundMoney(list.reduce((s, r) => s + r.balance, 0));
    const customers = rows.filter((r) => r.type === 'customer');
    const suppliers = rows.filter((r) => r.type === 'supplier');
    const receivable = customers.filter((r) => r.balance > EPS);
    const payable = suppliers.filter((r) => r.balance > EPS);
    const credits = rows.filter((r) => r.type !== 'account' && r.balance < -EPS);
    const overdue = customers.filter((r) => overdueOf(r) > EPS);
    const accounts = rows.filter((r) => r.type === 'account');
    const aging = customers.reduce(
      (acc, r) => {
        if (!r.aging) return acc;
        acc.current += r.aging.current;
        acc.days31to60 += r.aging.days31to60;
        acc.days61to90 += r.aging.days61to90;
        acc.over90 += r.aging.over90;
        return acc;
      },
      { current: 0, days31to60: 0, days61to90: 0, over90: 0 }
    );
    return {
      receivable: { count: receivable.length, total: sum(receivable) },
      payable: { count: payable.length, total: sum(payable) },
      credits: { count: credits.length, total: roundMoney(-sum(credits)) },
      overdue: { count: overdue.length, total: roundMoney(overdue.reduce((s, r) => s + overdueOf(r), 0)) },
      accounts: { count: accounts.length, total: sum(accounts.filter((r) => r.balance > EPS)) },
      settled: rows.filter((r) => Math.abs(r.balance) <= EPS).length,
      net: roundMoney(sum(receivable) - sum(payable)),
      aging: {
        current: roundMoney(aging.current),
        days31to60: roundMoney(aging.days31to60),
        days61to90: roundMoney(aging.days61to90),
        over90: roundMoney(aging.over90),
      },
    };
  }, [rows]);

  const matchesFilter = useCallback((r: OverviewRow, f: QuickFilter) => {
    switch (f) {
      case 'receivable':
        return r.type === 'customer' && r.balance > EPS;
      case 'overdue':
        return r.type === 'customer' && overdueOf(r) > EPS;
      case 'payable':
        return r.type === 'supplier' && r.balance > EPS;
      case 'credits':
        return r.type !== 'account' && r.balance < -EPS;
      case 'accounts':
        return r.type === 'account';
      case 'settled':
        return Math.abs(r.balance) <= EPS;
      default:
        return true;
    }
  }, []);

  const visible = useMemo(() => {
    const term = normalizeArabicLetters(search.trim());
    const list = rows.filter((r) => matchesFilter(r, filter) && (!term || normalizeArabicLetters(r.name).includes(term)));
    const sorted = [...list];
    if (sortKey === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    else if (sortKey === 'overdue') sorted.sort((a, b) => overdueOf(b) - overdueOf(a) || b.balance - a.balance);
    else if (sortKey === 'balance_asc') sorted.sort((a, b) => a.balance - b.balance);
    else sorted.sort((a, b) => b.balance - a.balance);
    return sorted;
  }, [rows, filter, search, sortKey, matchesFilter]);

  const chips: Array<{ id: QuickFilter; label: string; count: number; show: boolean }> = [
    { id: 'all', label: 'الكل', count: rows.length, show: true },
    { id: 'receivable', label: 'مستحق لنا', count: stats.receivable.count, show: canSeeCustomers },
    { id: 'overdue', label: 'متأخر +90 يوماً', count: stats.overdue.count, show: canSeeCustomers },
    { id: 'payable', label: 'مستحق للموردين', count: stats.payable.count, show: canSeeSuppliers },
    { id: 'credits', label: 'أرصدة دائنة ومقدمة', count: stats.credits.count, show: canSeeCustomers || canSeeSuppliers },
    { id: 'accounts', label: 'الحسابات العامة', count: stats.accounts.count, show: true },
    { id: 'settled', label: 'مسددة', count: stats.settled, show: true },
  ];

  const kpis: Array<{
    id: QuickFilter | null;
    label: string;
    value: number;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
    show: boolean;
  }> = [
    { id: 'receivable', label: 'مستحق لنا على العملاء', value: stats.receivable.total, hint: `${stats.receivable.count} عميل`, icon: ArrowDownLeft, tone: 'text-blue-700 bg-blue-50', show: canSeeCustomers },
    { id: 'overdue', label: 'متأخر أكثر من 90 يوماً', value: stats.overdue.total, hint: `${stats.overdue.count} عميل`, icon: AlertTriangle, tone: 'text-red-700 bg-red-50', show: canSeeCustomers },
    { id: 'payable', label: 'مستحق للموردين', value: stats.payable.total, hint: `${stats.payable.count} مورد`, icon: ArrowUpRight, tone: 'text-violet-700 bg-violet-50', show: canSeeSuppliers },
    { id: 'credits', label: 'أرصدة دائنة ومقدمة', value: stats.credits.total, hint: `${stats.credits.count} حساب`, icon: Wallet, tone: 'text-emerald-700 bg-emerald-50', show: canSeeCustomers || canSeeSuppliers },
    { id: 'accounts', label: 'الحسابات العامة (مدين)', value: stats.accounts.total, hint: `${stats.accounts.count} حساب`, icon: BookOpen, tone: 'text-amber-700 bg-amber-50', show: true },
    { id: null, label: 'صافي المركز (لنا − علينا)', value: stats.net, hint: stats.net >= 0 ? 'لصالحنا' : 'علينا', icon: Scale, tone: 'text-slate-700 bg-slate-100', show: canSeeCustomers && canSeeSuppliers },
  ];

  const agingTotal = stats.aging.current + stats.aging.days31to60 + stats.aging.days61to90 + stats.aging.over90;
  const agingParts = [
    { label: 'حتى 30 يوماً', value: stats.aging.current, color: 'bg-emerald-500' },
    { label: '31–60 يوماً', value: stats.aging.days31to60, color: 'bg-yellow-400' },
    { label: '61–90 يوماً', value: stats.aging.days61to90, color: 'bg-orange-500' },
    { label: 'أكثر من 90', value: stats.aging.over90, color: 'bg-red-600' },
  ];

  return (
    <PageContainer className="relative pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-800">نظرة عامة على الحسابات</h1>
          <p className="text-sm text-slate-500 mt-1">الأرصدة المستحقة لنا وعلينا، والأرصدة الدائنة، وأعمار الديون</p>
        </div>
        <button
          onClick={() => void load()}
          className="min-h-[38px] px-4 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-sm flex items-center gap-2 w-fit"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> تحديث
        </button>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 font-bold rounded-xl p-4">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {kpis
          .filter((k) => k.show)
          .map((k) => {
            const Icon = k.icon;
            const active = k.id !== null && filter === k.id;
            const content = (
              <>
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${k.tone}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 text-start">
                  <div className="text-xs font-bold text-slate-500">{k.label}</div>
                  <div className="text-xl font-black text-slate-800 tabular-nums" dir="ltr">{formatCurrency(Math.abs(k.value))}</div>
                  <div className="text-[11px] text-slate-400 font-bold">{k.hint}</div>
                </div>
              </>
            );
            const base = `bg-white p-4 rounded-xl border shadow-sm flex items-center gap-3 transition-all ${
              active ? 'border-indigo-500 ring-2 ring-indigo-100' : 'border-slate-200'
            }`;
            return k.id ? (
              <button key={k.label} onClick={() => setFilter(active ? 'all' : (k.id as QuickFilter))} className={`${base} hover:border-indigo-300`} title="اعرض هذه الحسابات">
                {content}
              </button>
            ) : (
              <div key={k.label} className={base}>
                {content}
              </div>
            );
          })}
      </div>

      {canSeeCustomers && agingTotal > EPS && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-700">أعمار ديون العملاء</h2>
            <span className="text-xs text-slate-500 font-bold tabular-nums" dir="ltr">{formatCurrency(agingTotal)}</span>
          </div>
          <div className="flex h-3 rounded-full overflow-hidden bg-slate-100" role="img" aria-label="توزيع أعمار الديون">
            {agingParts
              .filter((p) => p.value > EPS)
              .map((p) => (
                <div key={p.label} className={p.color} style={{ width: `${(p.value / agingTotal) * 100}%` }} title={`${p.label}: ${formatCurrency(p.value)}`} />
              ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs">
            {agingParts.map((p) => (
              <div key={p.label} className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${p.color}`} />
                <span className="text-slate-500 font-bold">{p.label}</span>
                <span className="ms-auto font-bold tabular-nums text-slate-700" dir="ltr">{formatCurrency(p.value)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="تصفية سريعة">
          {chips
            .filter((c) => c.show)
            .map((c) => (
              <button
                key={c.id}
                role="tab"
                aria-selected={filter === c.id}
                onClick={() => setFilter(c.id)}
                className={`min-h-[36px] px-3 rounded-full text-sm font-bold border flex items-center gap-2 transition-colors ${
                  filter === c.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {c.label}
                <span className={`text-[11px] tabular-nums px-1.5 rounded-full ${filter === c.id ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>
                  {c.count}
                </span>
              </button>
            ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم…"
              className="w-full p-2 ps-9 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm"
            />
          </div>
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="p-2 border border-slate-300 rounded-lg outline-none text-sm bg-white"
            aria-label="الترتيب"
          >
            <option value="balance_desc">الأعلى رصيداً</option>
            <option value="balance_asc">الأقل رصيداً</option>
            <option value="overdue">الأكثر تأخراً</option>
            <option value="name">بالاسم</option>
          </select>
          <span className="text-xs text-slate-500 font-bold">{visible.length} حساب</span>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {loading && rows.length === 0 ? (
          <div className="p-10 text-center text-slate-400">جارٍ التحميل…</div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center text-slate-400 font-medium">لا توجد حسابات ضمن هذا التصنيف.</div>
        ) : (
          <>
          <ul className="md:hidden divide-y divide-slate-100">
            {visible.map((r) => {
              const side = balanceSide(r);
              const overdue = overdueOf(r);
              return (
                <li key={r.key} className="p-4 flex items-start justify-between gap-3">
                  <button type="button" onClick={() => setStatementFor(r)} className="min-w-0 flex-1 text-start">
                    <div className="font-bold text-slate-800 truncate">{r.name}</div>
                    <span className={`mt-1 inline-block text-[11px] font-bold px-2 py-0.5 rounded-full border ${TYPE_BADGE[r.type]}`}>
                      {TYPE_LABEL[r.type]}
                      {r.subLabel ? ` · ${r.subLabel}` : ''}
                    </span>
                    {overdue > EPS && (
                      <div className="mt-1 text-[11px] font-bold text-red-600">
                        متأخر +90 يوماً: <span dir="ltr">{formatCurrency(overdue)}</span>
                      </div>
                    )}
                  </button>
                  <div className="text-end flex-shrink-0">
                    <div className={`font-bold tabular-nums ${side.tone}`} dir="ltr">{formatCurrency(Math.abs(r.balance))}</div>
                    <div className={`text-[11px] font-bold ${side.tone}`}>{side.text}</div>
                    <button
                      type="button"
                      onClick={() => setStatementFor(r)}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      كشف حساب
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden md:block overflow-x-auto w-full">
            <table className="w-full text-start text-sm">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-3">الاسم</th>
                  <th className="p-3">النوع</th>
                  <th className="p-3 text-center">الرصيد</th>
                  <th className="p-3 text-center whitespace-nowrap">متأخر +90 يوماً</th>
                  <th className="p-3 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const side = balanceSide(r);
                  const overdue = overdueOf(r);
                  return (
                    <tr key={r.key} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-800">{r.name}</td>
                      <td className="p-3">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${TYPE_BADGE[r.type]}`}>
                          {TYPE_LABEL[r.type]}
                          {r.subLabel ? ` · ${r.subLabel}` : ''}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <span className={`font-bold tabular-nums ${side.tone}`} dir="ltr">{formatCurrency(Math.abs(r.balance))}</span>
                        <div className={`text-[11px] font-bold ${side.tone}`}>{side.text}</div>
                      </td>
                      <td className="p-3 text-center tabular-nums">
                        {overdue > EPS ? (
                          <span className="font-bold text-red-600" dir="ltr">{formatCurrency(overdue)}</span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-center gap-1">
                          <button onClick={() => setStatementFor(r)} className="p-2 rounded-lg text-indigo-600 hover:bg-indigo-50" title="كشف حساب" aria-label={`كشف حساب ${r.name}`}>
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onOpenTab(TYPE_TAB[r.type])}
                            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
                            title={`فتح تبويب ${r.type === 'customer' ? 'العملاء' : r.type === 'supplier' ? 'الموردين' : 'الحسابات العامة'}`}
                          >
                            {r.type === 'customer' ? <Users className="w-4 h-4" /> : r.type === 'supplier' ? <Building2 className="w-4 h-4" /> : <BookOpen className="w-4 h-4" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {statementFor && (
        <StatementModal
          partyType={statementFor.type}
          partyId={statementFor.id}
          partyName={statementFor.name}
          onClose={() => {
            setStatementFor(null);
            void load();
          }}
        />
      )}
    </PageContainer>
  );
};
