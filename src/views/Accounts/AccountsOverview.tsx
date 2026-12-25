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
  type LucideIcon,
} from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button, IconButton } from '../../components/ui/Button';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Card, StatCard } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Field';
import { StatementModal } from '../../components/payments';
import { listGeneralAccounts, listPartyBalances, type AgingBuckets } from '../../api/paymentsApi';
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
  /** The walk-in cash customer: always first, and zero unless something needs a look. */
  isCash?: boolean;
}

const EPS = 0.0005;
const TYPE_LABEL: Record<PartyType, string> = { customer: 'عميل', supplier: 'مورد', account: 'حساب عام' };
const TYPE_TONE: Record<PartyType, BadgeTone> = { customer: 'brand', supplier: 'info', account: 'neutral' };
const TYPE_TAB: Record<PartyType, AccountsSubTab> = {
  customer: 'customers',
  supplier: 'suppliers',
  account: 'accounts',
};

/** Plain-language side of a balance for each party type. */
function balanceSide(row: OverviewRow): { text: string; tone: string } {
  const b = row.balance;
  if (Math.abs(b) <= EPS) return { text: 'مسدد', tone: 'text-ink-muted' };
  if (row.isCash) return { text: 'يحتاج مراجعة', tone: 'text-danger-ink' };
  if (row.type === 'customer')
    return b > 0 ? { text: 'مستحق لنا', tone: 'text-danger-ink' } : { text: 'رصيد دائن له', tone: 'text-success-ink' };
  if (row.type === 'supplier')
    return b > 0 ? { text: 'مستحق له', tone: 'text-danger-ink' } : { text: 'دفعة مقدمة', tone: 'text-success-ink' };
  return b > 0 ? { text: 'مدين', tone: 'text-danger-ink' } : { text: 'دائن', tone: 'text-success-ink' };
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
      next.push({
        key: `c:${b.partyId}`,
        type: 'customer',
        id: b.partyId,
        name: b.partyName,
        balance: b.balance,
        aging: b.aging,
        subLabel: b.isCash ? 'مبيعات نقدية' : '',
        isCash: b.isCash,
      });
    }
    for (const b of sup?.data ?? []) {
      next.push({
        key: `s:${b.partyId}`,
        type: 'supplier',
        id: b.partyId,
        name: b.partyName,
        balance: b.balance,
        aging: b.aging,
        subLabel: '',
      });
    }
    for (const a of acc.data ?? []) {
      if (a.vouchersCount === 0 && Math.abs(a.openingBalance) <= EPS) continue;
      next.push({
        key: `a:${a.id}`,
        type: 'account',
        id: a.id,
        name: a.name,
        balance: a.balance,
        aging: null,
        subLabel: GENERAL_ACCOUNT_KIND_LABELS_AR[a.kind],
      });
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
      { current: 0, days31to60: 0, days61to90: 0, over90: 0 },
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
    const list = rows.filter(
      (r) => matchesFilter(r, filter) && (!term || normalizeArabicLetters(r.name).includes(term)),
    );
    const sorted = [...list];
    if (sortKey === 'name') sorted.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    else if (sortKey === 'overdue') sorted.sort((a, b) => overdueOf(b) - overdueOf(a) || b.balance - a.balance);
    else if (sortKey === 'balance_asc') sorted.sort((a, b) => a.balance - b.balance);
    else sorted.sort((a, b) => b.balance - a.balance);
    return sorted.sort((a, b) => Number(Boolean(b.isCash)) - Number(Boolean(a.isCash)));
  }, [rows, filter, search, sortKey, matchesFilter]);

  const chips: Array<{ id: QuickFilter; label: string; count: number; show: boolean }> = [
    { id: 'all', label: 'الكل', count: rows.length, show: true },
    { id: 'receivable', label: 'مستحق لنا', count: stats.receivable.count, show: canSeeCustomers },
    { id: 'overdue', label: 'متأخر +90 يوماً', count: stats.overdue.count, show: canSeeCustomers },
    { id: 'payable', label: 'مستحق للموردين', count: stats.payable.count, show: canSeeSuppliers },
    {
      id: 'credits',
      label: 'أرصدة دائنة ومقدمة',
      count: stats.credits.count,
      show: canSeeCustomers || canSeeSuppliers,
    },
    { id: 'accounts', label: 'الحسابات العامة', count: stats.accounts.count, show: true },
    { id: 'settled', label: 'مسددة', count: stats.settled, show: true },
  ];

  const kpis: Array<{
    id: QuickFilter | null;
    label: string;
    value: number;
    hint: string;
    icon: LucideIcon;
    show: boolean;
  }> = [
    {
      id: 'receivable',
      label: 'مستحق لنا على العملاء',
      value: stats.receivable.total,
      hint: `${stats.receivable.count} عميل`,
      icon: ArrowDownLeft,
      show: canSeeCustomers,
    },
    {
      id: 'overdue',
      label: 'متأخر أكثر من 90 يوماً',
      value: stats.overdue.total,
      hint: `${stats.overdue.count} عميل`,
      icon: AlertTriangle,
      show: canSeeCustomers,
    },
    {
      id: 'payable',
      label: 'مستحق للموردين',
      value: stats.payable.total,
      hint: `${stats.payable.count} مورد`,
      icon: ArrowUpRight,
      show: canSeeSuppliers,
    },
    {
      id: 'credits',
      label: 'أرصدة دائنة ومقدمة',
      value: stats.credits.total,
      hint: `${stats.credits.count} حساب`,
      icon: Wallet,
      show: canSeeCustomers || canSeeSuppliers,
    },
    {
      id: 'accounts',
      label: 'الحسابات العامة (مدين)',
      value: stats.accounts.total,
      hint: `${stats.accounts.count} حساب`,
      icon: BookOpen,
      show: true,
    },
    {
      id: null,
      label: 'صافي المركز (لنا − علينا)',
      value: stats.net,
      hint: stats.net >= 0 ? 'لصالحنا' : 'علينا',
      icon: Scale,
      show: canSeeCustomers && canSeeSuppliers,
    },
  ];

  const agingTotal = stats.aging.current + stats.aging.days31to60 + stats.aging.days61to90 + stats.aging.over90;
  const agingParts = [
    { label: 'حتى 30 يوماً', value: stats.aging.current, color: 'bg-success-ink' },
    { label: '31–60 يوماً', value: stats.aging.days31to60, color: 'bg-warning-ink/60' },
    { label: '61–90 يوماً', value: stats.aging.days61to90, color: 'bg-warning-ink' },
    { label: 'أكثر من 90', value: stats.aging.over90, color: 'bg-danger-ink' },
  ];

  return (
    <PageContainer className="relative pb-20">
      <PageHeader
        title="نظرة عامة على الحسابات"
        subtitle="الأرصدة المستحقة لنا وعلينا، والأرصدة الدائنة، وأعمار الديون"
        icon={Scale}
        actions={
          <Button variant="secondary" icon={RefreshCw} loading={loading} onClick={() => void load()}>
            تحديث
          </Button>
        }
      />

      {error && (
        <div role="alert" className="bg-danger-soft text-danger-ink font-bold rounded-card p-4 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      <div data-guide="acc-stats" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {kpis
          .filter((k) => k.show)
          .map((k) => {
            const active = k.id !== null && filter === k.id;
            return (
              <StatCard
                key={k.label}
                label={k.label}
                icon={k.icon}
                value={<span dir="ltr">{formatCurrency(Math.abs(k.value))}</span>}
                note={k.hint}
                noteTone={k.id === 'overdue' && k.value > EPS ? 'danger' : 'muted'}
                active={active}
                onClick={k.id ? () => setFilter(active ? 'all' : (k.id as QuickFilter)) : undefined}
              />
            );
          })}
      </div>

      {canSeeCustomers && agingTotal > EPS && (
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-ink">أعمار ديون العملاء</h2>
            <span className="text-sm text-ink-muted font-bold tabular-nums" dir="ltr">
              {formatCurrency(agingTotal)}
            </span>
          </div>
          <div
            className="flex h-3 rounded-full overflow-hidden bg-surface-muted"
            role="img"
            aria-label="توزيع أعمار الديون"
          >
            {agingParts
              .filter((p) => p.value > EPS)
              .map((p) => (
                <div
                  key={p.label}
                  className={p.color}
                  style={{ width: `${(p.value / agingTotal) * 100}%` }}
                  title={`${p.label}: ${formatCurrency(p.value)}`}
                />
              ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2 mt-3 text-xs">
            {agingParts.map((p) => (
              <div key={p.label} className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${p.color}`} aria-hidden="true" />
                <span className="text-ink-muted font-bold">{p.label}</span>
                <span className="ms-auto font-bold tabular-nums text-ink" dir="ltr">
                  {formatCurrency(p.value)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card data-guide="acc-list" className="space-y-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="تصفية سريعة">
          {chips
            .filter((c) => c.show)
            .map((c) => {
              const on = filter === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setFilter(c.id)}
                  className={`h-9 px-3 rounded-full text-sm font-bold border flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                    on
                      ? 'bg-brand-primary text-white border-brand-primary'
                      : 'bg-surface-card text-ink-muted border-border-subtle hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  {c.label}
                  <span
                    className={`text-[11px] tabular-nums px-1.5 rounded-full ${on ? 'bg-white/20' : 'bg-surface-muted text-ink-muted'}`}
                  >
                    {c.count}
                  </span>
                </button>
              );
            })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم…"
              aria-label="بحث بالاسم"
              className="ps-9"
            />
          </div>
          <Select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            aria-label="الترتيب"
            className="w-full sm:w-44"
          >
            <option value="balance_desc">الأعلى رصيداً</option>
            <option value="balance_asc">الأقل رصيداً</option>
            <option value="overdue">الأكثر تأخراً</option>
            <option value="name">بالاسم</option>
          </Select>
          <span className="text-sm text-ink-muted font-bold tabular-nums">{visible.length} حساب</span>
        </div>
      </Card>

      <Card flush>
        {loading && rows.length === 0 ? (
          <div className="p-10 text-center text-ink-muted">جارٍ التحميل…</div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center text-ink-muted font-medium">لا توجد حسابات ضمن هذا التصنيف.</div>
        ) : (
          <>
            <ul className="md:hidden divide-y divide-border-subtle">
              {visible.map((r) => {
                const side = balanceSide(r);
                const overdue = overdueOf(r);
                return (
                  <li key={r.key} className="p-4 flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setStatementFor(r)}
                      className="min-w-0 flex-1 text-start rounded-control focus-visible:outline-2 focus-visible:outline-brand-primary"
                    >
                      <div className="font-bold text-ink truncate">{r.name}</div>
                      <Badge tone={r.isCash ? 'success' : TYPE_TONE[r.type]} className="mt-1">
                        {TYPE_LABEL[r.type]}
                        {r.subLabel ? ` · ${r.subLabel}` : ''}
                      </Badge>
                      {overdue > EPS && (
                        <div className="mt-1 text-xs font-bold text-danger-ink">
                          متأخر +90 يوماً: <span dir="ltr">{formatCurrency(overdue)}</span>
                        </div>
                      )}
                    </button>
                    <div className="text-end shrink-0">
                      <div className={`font-bold tabular-nums ${side.tone}`} dir="ltr">
                        {formatCurrency(Math.abs(r.balance))}
                      </div>
                      <div className={`text-xs font-bold ${side.tone}`}>{side.text}</div>
                      <Button
                        variant="soft"
                        size="sm"
                        icon={FileText}
                        onClick={() => setStatementFor(r)}
                        className="mt-2"
                        aria-label={`كشف حساب ${r.name}`}
                      >
                        كشف حساب
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="hidden md:block overflow-x-auto w-full">
              <table className="w-full text-start text-sm">
                <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
                  <tr>
                    <th className="px-4 py-3 font-bold">الاسم</th>
                    <th className="px-4 py-3 font-bold">النوع</th>
                    <th className="px-4 py-3 font-bold text-center">الرصيد</th>
                    <th className="px-4 py-3 font-bold text-center whitespace-nowrap">متأخر +90 يوماً</th>
                    <th className="px-4 py-3 font-bold text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {visible.map((r) => {
                    const side = balanceSide(r);
                    const overdue = overdueOf(r);
                    const tabName =
                      r.type === 'customer' ? 'العملاء' : r.type === 'supplier' ? 'الموردين' : 'الحسابات العامة';
                    return (
                      <tr key={r.key} className="hover:bg-surface-muted/60">
                        <td className="px-4 py-3 font-bold text-ink">{r.name}</td>
                        <td className="px-4 py-3">
                          <Badge tone={r.isCash ? 'success' : TYPE_TONE[r.type]} className="whitespace-nowrap">
                            {TYPE_LABEL[r.type]}
                            {r.subLabel ? ` · ${r.subLabel}` : ''}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`font-bold tabular-nums ${side.tone}`} dir="ltr">
                            {formatCurrency(Math.abs(r.balance))}
                          </span>
                          <div className={`text-xs font-bold ${side.tone}`}>{side.text}</div>
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums">
                          {overdue > EPS ? (
                            <span className="font-bold text-danger-ink" dir="ltr">
                              {formatCurrency(overdue)}
                            </span>
                          ) : (
                            <span className="text-ink-muted">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <IconButton
                              icon={FileText}
                              size="sm"
                              variant="soft"
                              label={`كشف حساب ${r.name}`}
                              onClick={() => setStatementFor(r)}
                            />
                            <IconButton
                              icon={r.type === 'customer' ? Users : r.type === 'supplier' ? Building2 : BookOpen}
                              size="sm"
                              label={`فتح تبويب ${tabName}`}
                              onClick={() => onOpenTab(TYPE_TAB[r.type])}
                            />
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
      </Card>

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
