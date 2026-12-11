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
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button, IconButton } from '../../components/ui/Button';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Card, StatCard } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input, Select } from '../../components/ui/Field';
import { RefText } from '../../components/ui/RefText';
import { StatementModal, VoucherFormModal } from '../../components/payments';
import { deleteGeneralAccount, listGeneralAccounts, type GeneralAccount } from '../../api/paymentsApi';
import { normalizeArabicLetters } from '../../config/partyNames';
import { GENERAL_ACCOUNT_KIND_LABELS_AR, roundMoney, type GeneralAccountKind, type PaymentDirection } from '../../config/payments';
import { formatCurrency } from '../../utils/formatters';
import { GeneralAccountFormModal } from './GeneralAccountFormModal';

type BalanceFilter = 'all' | 'debit' | 'settled' | 'credit';

const KIND_TONE: Record<GeneralAccountKind, BadgeTone> = {
  expense: 'danger',
  revenue: 'success',
  advance: 'warning',
  other: 'neutral',
};

const balanceClass = (b: number) => (b > 0.0005 ? 'text-danger-ink' : b < -0.0005 ? 'text-success-ink' : 'text-ink-muted');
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
          <IconButton
            icon={ArrowUpCircle}
            size="sm"
            label={`سند صرف على ${a.name}`}
            onClick={() => setVoucherFor({ account: a, direction: 'out' })}
            className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
          />
          <IconButton
            icon={ArrowDownCircle}
            size="sm"
            label={`سند قبض على ${a.name}`}
            onClick={() => setVoucherFor({ account: a, direction: 'in' })}
            className="text-success-ink hover:bg-success-soft hover:text-success-ink"
          />
        </>
      )}
      <IconButton icon={FileText} size="sm" variant="soft" label={`كشف حساب ${a.name}`} onClick={() => setStatementFor(a)} />
      {canCreate && <IconButton icon={Edit} size="sm" label={`تعديل ${a.name}`} onClick={() => setEditing(a)} />}
      {canDelete && (
        <IconButton
          icon={Trash2}
          size="sm"
          label={`حذف ${a.name}`}
          onClick={() => void remove(a)}
          className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
        />
      )}
    </div>
  );

  const balanceCell = (b: number) => (
    <span className={`font-bold tabular-nums whitespace-nowrap ${balanceClass(b)}`}>
      <span dir="ltr">{formatCurrency(Math.abs(b))}</span>
      {balanceSide(b) && <span className="text-xs font-bold ms-1">{balanceSide(b)}</span>}
    </span>
  );

  return (
    <PageContainer className="relative pb-20">
      <PageHeader
        title="الحسابات العامة"
        subtitle="حسابات المصروفات والإيرادات الأخرى والسُّلف والعُهد، وأرصدتها من سندات الخزينة"
        icon={BookOpen}
        actions={
          <>
            <div role="group" aria-label="طريقة العرض" className="flex p-0.5 rounded-control bg-surface-muted">
              {([
                { mode: 'cards', icon: Grid, label: 'عرض كبطاقات' },
                { mode: 'table', icon: List, label: 'عرض كجدول' },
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
              <Button icon={Plus} onClick={() => setEditing('new')}>
                حساب جديد
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard label="إجمالي المصروف (صرف)" icon={ArrowUpCircle} value={<span dir="ltr" className="text-danger-ink">{formatCurrency(totals.out)}</span>} />
        <StatCard label="إجمالي المقبوض (قبض)" icon={ArrowDownCircle} value={<span dir="ltr" className="text-success-ink">{formatCurrency(totals.in)}</span>} />
        <StatCard label="عدد الحسابات" icon={BookOpen} value={visible.length} note={isFiltered ? 'حسب التصفية الحالية' : undefined} />
      </div>

      <Card className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" aria-hidden="true" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو الهاتف أو الملاحظات…"
            aria-label="بحث في الحسابات العامة"
            className="ps-9"
          />
        </div>
        <Select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as '' | GeneralAccountKind)} aria-label="نوع الحساب" className="w-full sm:w-44">
          <option value="">كل الأنواع</option>
          {(Object.keys(GENERAL_ACCOUNT_KIND_LABELS_AR) as GeneralAccountKind[]).map((k) => (
            <option key={k} value={k}>
              {GENERAL_ACCOUNT_KIND_LABELS_AR[k]}
            </option>
          ))}
        </Select>
        <Select value={balanceFilter} onChange={(e) => setBalanceFilter(e.target.value as BalanceFilter)} aria-label="الرصيد" className="w-full sm:w-44">
          <option value="all">كل الأرصدة</option>
          <option value="debit">رصيد مدين</option>
          <option value="settled">رصيد صفري</option>
          <option value="credit">رصيد دائن</option>
        </Select>
        {isFiltered && (
          <Button
            variant="ghost"
            icon={X}
            onClick={() => {
              setSearch('');
              setKindFilter('');
              setBalanceFilter('all');
            }}
          >
            مسح التصفية
          </Button>
        )}
      </Card>

      {loading ? (
        <Card className="p-10 text-center text-ink-muted">جارٍ التحميل…</Card>
      ) : error ? (
        <div role="alert" className="bg-danger-soft text-danger-ink font-bold rounded-card p-6 text-center">
          {error}
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={isFiltered ? 'لا توجد نتائج تطابق بحثك' : 'لا توجد حسابات عامة بعد'}
          description={isFiltered ? undefined : 'أضف حسابات مثل «الإيجار» أو «سلفة موظف» لتتابع أرصدتها من سندات الخزينة.'}
          action={
            !isFiltered && canCreate ? (
              <Button icon={Plus} onClick={() => setEditing('new')}>
                حساب جديد
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((a) => (
            <Card as="article" key={a.id} className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-bold text-ink break-words">{a.name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge tone={KIND_TONE[a.kind]}>{GENERAL_ACCOUNT_KIND_LABELS_AR[a.kind]}</Badge>
                    <RefText value={a.id} className="text-xs text-ink-muted font-mono" />
                  </div>
                </div>
                {balanceCell(a.balance)}
              </div>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="bg-danger-soft/60 rounded-control px-3 py-2">
                  <div className="text-xs text-ink-muted font-bold">صرف</div>
                  <div className="font-bold tabular-nums text-danger-ink" dir="ltr">{formatCurrency(a.totalOut)}</div>
                </div>
                <div className="bg-success-soft/60 rounded-control px-3 py-2">
                  <div className="text-xs text-ink-muted font-bold">قبض</div>
                  <div className="font-bold tabular-nums text-success-ink" dir="ltr">{formatCurrency(a.totalIn)}</div>
                </div>
              </div>
              {a.phone && (
                <div className="text-sm text-ink-muted flex items-center gap-1.5">
                  <Phone className="w-4 h-4" aria-hidden="true" />
                  <span dir="ltr" className="font-mono">{a.phone}</span>
                </div>
              )}
              <div className="pt-3 border-t border-border-subtle">{actions(a, true)}</div>
            </Card>
          ))}
        </div>
      ) : (
        <Card flush>
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start text-sm">
              <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
                <tr>
                  <th className="px-4 py-3 font-bold">الحساب</th>
                  <th className="px-4 py-3 font-bold">النوع</th>
                  <th className="px-4 py-3 font-bold text-center">صرف</th>
                  <th className="px-4 py-3 font-bold text-center">قبض</th>
                  <th className="px-4 py-3 font-bold text-center whitespace-nowrap">الرصيد الحالي</th>
                  <th className="px-4 py-3 font-bold text-center whitespace-nowrap">آخر سند</th>
                  <th className="px-4 py-3 font-bold text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {visible.map((a) => (
                  <tr key={a.id} className="hover:bg-surface-muted/60">
                    <td className="px-4 py-3">
                      <div className="font-bold text-ink">{a.name}</div>
                      <div className="text-xs text-ink-muted font-mono">
                        <RefText value={a.id} />
                        {a.phone && (
                          <>
                            {' · '}
                            <span dir="ltr">{a.phone}</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={KIND_TONE[a.kind]} className="whitespace-nowrap">
                        {GENERAL_ACCOUNT_KIND_LABELS_AR[a.kind]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-center tabular-nums text-danger-ink" dir="ltr">{formatCurrency(a.totalOut)}</td>
                    <td className="px-4 py-3 text-center tabular-nums text-success-ink" dir="ltr">{formatCurrency(a.totalIn)}</td>
                    <td className="px-4 py-3 text-center">{balanceCell(a.balance)}</td>
                    <td className="px-4 py-3 text-center text-xs text-ink-muted tabular-nums whitespace-nowrap">
                      {a.lastVoucherDate ? new Date(a.lastVoucherDate).toLocaleDateString('ar-LY') : '—'}
                    </td>
                    <td className="px-4 py-3">{actions(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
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
