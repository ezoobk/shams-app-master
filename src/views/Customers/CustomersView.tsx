import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Users, Trash2, Edit, Save, X, Phone, Grid, List, FileText, Search, Archive, Plus } from 'lucide-react';
import { useNavigation } from '../../context/NavigationContext';
import { useCustomers } from '../../context/CustomersContext';
import { useInvoices } from '../../context/InvoicesContext';
import { findDuplicateParty, findSimilarParties, normalizeArabicLetters } from '../../config/partyNames';
import { roundMoney } from '../../config/payments';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button, IconButton } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input, Select } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { cleanPhone, isPartyPhone, PARTY_PHONE_ERROR } from '../../config/phoneNumbers';
import type { Customer } from '../../types';
import { StatementModal, usePartyBalances } from '../../components/payments';
import { formatCurrency } from '../../utils/formatters';

type BalanceFilter = 'all' | 'debit' | 'settled' | 'credit';
type SortKey = 'name' | 'balance_desc' | 'balance_asc';

const balanceClass = (b: number) => (b > 0.0005 ? 'text-danger-ink' : b < -0.0005 ? 'text-success-ink' : 'text-ink-muted');

export const CustomersView = () => {
  const { customers, setCustomers } = useCustomers();
  const { invoices } = useInvoices();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [viewMode, setViewMode] = useResponsiveViewMode('customers_viewMode', 'table');
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');

  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [statementFor, setStatementFor] = useState<Customer | null>(null);

  const [search, setSearch] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('all');
  const [minBalance, setMinBalance] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('name');

  const canViewBalances = hasPermission('payments', 'view');
  const { navigate } = useNavigation();
  const canViewInvoices = hasPermission('invoices', 'view');
  /** Invoices per customer: linked by id, or by exact name for invoices saved without one. */
  const invoiceCountOf = useMemo(() => {
    const byId = new Map<string, number>();
    const byName = new Map<string, number>();
    for (const inv of invoices) {
      if (inv.customerId) byId.set(inv.customerId, (byId.get(inv.customerId) ?? 0) + 1);
      else if (inv.customerName) {
        const key = inv.customerName.trim();
        byName.set(key, (byName.get(key) ?? 0) + 1);
      }
    }
    return (c: Customer) => (byId.get(String(c.id)) ?? 0) + (byName.get(String(c.name || '').trim()) ?? 0);
  }, [invoices]);
  const openCustomerInvoices = (c: Customer) => {
    navigate('invoices', { outboundTab: 'invoices', customerFilter: { id: String(c.id), name: String(c.name || '') } });
    window.scrollTo(0, 0);
  };
  const invoicesButton = (c: Customer, wide = false) => {
    const count = invoiceCountOf(c);
    return (
      <Button
        variant="secondary"
        size="sm"
        icon={Archive}
        onClick={() => openCustomerInvoices(c)}
        className={wide ? 'flex-1 min-w-0' : ''}
        title={`عرض فواتير ${c.name}`}
        aria-label={`عرض فواتير ${c.name} (${count})`}
      >
        {wide && <span>الفواتير</span>}
        <span className={`text-[11px] font-bold tabular-nums px-1.5 rounded-full ${count > 0 ? 'bg-brand-primary text-white' : 'bg-surface-muted text-ink-muted'}`}>
          {count}
        </span>
      </Button>
    );
  };
  const { balances } = usePartyBalances('customer', canViewBalances, `${customers.length}:${invoices.length}`);
  const balanceOf = useCallback(
    (c: Customer) => balances.get(c.id)?.balance ?? roundMoney(Number(c.openingBalance) || 0),
    [balances]
  );

  /** Cash sales are paid in full, so the cash customer owes nothing unless an invoice was left unpaid. */
  const needsReview = (c: Customer) => Boolean(c.isCash) && Math.abs(balanceOf(c)) > 0.0005;

  const visibleCustomers = useMemo(() => {
    const term = normalizeArabicLetters(search.trim());
    const digits = search.replace(/\D/g, '');
    const min = minBalance.trim() === '' ? null : Number(minBalance);
    const list = customers.filter((c) => {
      if (term) {
        const nameHit = normalizeArabicLetters(c.name || '').includes(term);
        const phoneHit = digits.length >= 3 && String(c.phone || '').replace(/\D/g, '').includes(digits);
        if (!nameHit && !phoneHit) return false;
      }
      if (!canViewBalances) return true;
      const b = balanceOf(c);
      if (balanceFilter === 'debit' && !(b > 0.0005)) return false;
      if (balanceFilter === 'settled' && Math.abs(b) > 0.0005) return false;
      if (balanceFilter === 'credit' && !(b < -0.0005)) return false;
      if (min !== null && Number.isFinite(min) && b < min) return false;
      return true;
    });
    const dir = sortKey === 'balance_desc' ? -1 : 1;
    // The cash customer stays on top in every order.
    return list.sort(
      (a, b) =>
        Number(Boolean(b.isCash)) - Number(Boolean(a.isCash)) ||
        (sortKey === 'name' ? String(a.name).localeCompare(String(b.name), 'ar') : dir * (balanceOf(a) - balanceOf(b)))
    );
  }, [customers, search, balanceFilter, minBalance, sortKey, balanceOf, canViewBalances]);

  const totalReceivable = useMemo(
    () => roundMoney(customers.reduce((sum, c) => sum + Math.max(0, balanceOf(c)), 0)),
    [customers, balanceOf]
  );

  /** Blocks the same business twice; asks before saving a merely similar name. */
  const confirmUniqueName = async (name: string, selfId?: string): Promise<boolean> => {
    const dup = findDuplicateParty(name, customers, selfId);
    if (dup) {
      toast.error(`يوجد عميل مسجل بنفس الاسم أو اسم مطابق: «${dup.name}». استخدم السجل الموجود.`);
      return false;
    }
    const similar = findSimilarParties(name, customers, selfId);
    if (similar.length === 0) return true;
    return confirm({
      title: 'اسم مشابه لعميل موجود',
      message: `يوجد عملاء بأسماء مشابهة: ${similar.slice(0, 3).map((s) => `«${s.name}»`).join('، ')}. هل هذا عميل مختلف فعلاً؟`,
      confirmLabel: 'نعم، عميل مختلف',
    });
  };

  const addCustomer = async () => {
    if (!hasPermission('customers', 'create')) {
      toast.error('ليس لديك صلاحية لإضافة عميل جديد');
      return;
    }
    const name = cName.trim();
    if (!name) return;
    if (!isPartyPhone(cPhone)) {
      toast.error(PARTY_PHONE_ERROR);
      return;
    }
    if (!(await confirmUniqueName(name))) return;
    setCustomers([{ id: `C${Date.now()}`, name, phone: cleanPhone(cPhone), notes: '' }, ...customers]);
    setCName('');
    setCPhone('');
    toast.success('تم إضافة العميل بنجاح');
  };

  const saveEditedCustomer = async () => {
    if (!editingCustomer || !editingCustomer.name?.trim()) {
      toast.warning('الرجاء إدخال اسم العميل');
      return;
    }
    const original = customers.find((c) => c.id === editingCustomer.id);
    // A phone saved before the digits-only rule stays valid until it is changed.
    const phoneChanged = (original?.phone ?? '') !== (editingCustomer.phone ?? '');
    if (phoneChanged && !isPartyPhone(editingCustomer.phone)) {
      toast.error(PARTY_PHONE_ERROR);
      return;
    }
    const edited = phoneChanged ? { ...editingCustomer, phone: cleanPhone(editingCustomer.phone) } : editingCustomer;
    if (original?.name !== editingCustomer.name && !(await confirmUniqueName(editingCustomer.name, editingCustomer.id))) return;
    setCustomers(customers.map((c) => (c.id === edited.id ? edited : c)));
    setEditingCustomer(null);
    toast.success('تم تحديث بيانات العميل بنجاح');
  };

  const handleDeleteCustomer = async (customer: Customer) => {
    const ok = await confirm({
      title: 'حذف العميل',
      message: `هل أنت متأكد من حذف العميل "${customer.name}"؟`,
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    // The server refuses while the customer has invoices or vouchers; the sync notice then says why.
    const res = await setCustomers(customers.filter((x) => x.id !== customer.id), { optimistic: false });
    if (res.success) toast.success('تم حذف العميل');
  };

  const canEdit = hasPermission('customers', 'edit');
  const canDelete = hasPermission('customers', 'delete');
  const canViewStatement = hasPermission('payments', 'view');

  const filtersActive = Boolean(search || balanceFilter !== 'all' || minBalance);
  const emptyText = customers.length === 0 ? 'لا يوجد عملاء مضافون.' : 'لا توجد نتائج مطابقة.';

  return (
    <PageContainer className="relative">
      <PageHeader
        title="إدارة العملاء"
        subtitle="بيانات العملاء وأرصدتهم وفواتيرهم وكشوف حساباتهم"
        icon={Users}
        actions={
          <>
            <Badge tone="brand" className="tabular-nums">إجمالي العملاء: {customers.filter((c) => !c.isCash).length}</Badge>
            {canViewBalances && (
              <Badge tone="danger" className="tabular-nums">
                إجمالي المستحق: <span dir="ltr">{formatCurrency(totalReceivable)}</span>
              </Badge>
            )}
            <div role="group" aria-label="طريقة العرض" className="flex p-0.5 rounded-control bg-surface-muted ms-auto sm:ms-0">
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
          </>
        }
      />

      {hasPermission('customers', 'create') && (
        <Card>
          <form
            className="flex flex-col md:flex-row gap-3 md:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void addCustomer();
            }}
          >
            <Field label="اسم العميل / الشركة" className="flex-1">
              {({ id }) => <Input id={id} type="text" value={cName} onChange={(e) => setCName(e.target.value)} />}
            </Field>
            <Field label="رقم الهاتف" className="flex-1" error={isPartyPhone(cPhone) || /^\d*$/.test(cPhone) ? undefined : PARTY_PHONE_ERROR}>
              {({ id }) => <Input id={id} type="tel" dir="ltr" className="text-start" value={cPhone} onChange={(e) => setCPhone(e.target.value)} />}
            </Field>
            <Button type="submit" icon={Plus} disabled={!cName.trim()} className="w-full md:w-auto">
              إضافة عميل
            </Button>
          </form>
        </Card>
      )}

      <Card className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" aria-hidden="true" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو رقم الهاتف…"
            aria-label="بحث بالاسم أو رقم الهاتف"
            className="ps-9"
          />
        </div>
        {canViewBalances && (
          <>
            <Select value={balanceFilter} onChange={(e) => setBalanceFilter(e.target.value as BalanceFilter)} aria-label="حالة الرصيد" className="w-full sm:w-44">
              <option value="all">كل الأرصدة</option>
              <option value="debit">عليه رصيد مستحق</option>
              <option value="settled">رصيد صفري</option>
              <option value="credit">له رصيد دائن</option>
            </Select>
            <Input
              type="number"
              step="0.001"
              value={minBalance}
              onChange={(e) => setMinBalance(e.target.value)}
              placeholder="رصيد لا يقل عن…"
              className="w-full sm:w-40"
              dir="ltr"
              aria-label="الحد الأدنى للرصيد"
            />
          </>
        )}
        <Select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)} aria-label="الترتيب" className="w-full sm:w-44">
          <option value="name">ترتيب بالاسم</option>
          {canViewBalances && <option value="balance_desc">الأعلى رصيداً أولاً</option>}
          {canViewBalances && <option value="balance_asc">الأقل رصيداً أولاً</option>}
        </Select>
        {filtersActive && (
          <Button
            variant="ghost"
            icon={X}
            onClick={() => {
              setSearch('');
              setBalanceFilter('all');
              setMinBalance('');
            }}
          >
            مسح التصفية
          </Button>
        )}
        <span className="text-sm text-ink-muted font-bold tabular-nums" aria-live="polite">{visibleCustomers.length} نتيجة</span>
      </Card>

      {viewMode === 'table' ? (
        <Card flush>
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start text-sm">
              <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
                <tr>
                  <th className="px-4 py-3 font-bold">اسم العميل</th>
                  <th className="px-4 py-3 font-bold">رقم الهاتف</th>
                  {canViewBalances && <th className="px-4 py-3 font-bold text-center whitespace-nowrap">الرصيد الحالي</th>}
                  <th className="px-4 py-3 font-bold w-48 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {visibleCustomers.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-muted/60">
                    <td className="px-4 py-3 font-bold text-ink">
                      {c.name}
                      {c.isCash && <Badge tone="success" className="ms-2">مبيعات نقدية</Badge>}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-ink-muted">
                      <span dir="ltr">{c.phone || '—'}</span>
                    </td>
                    {canViewBalances && (
                      <td className={`px-4 py-3 text-center font-bold tabular-nums ${balanceClass(balanceOf(c))}`} dir="ltr">
                        {formatCurrency(balanceOf(c))}
                        {needsReview(c) && <div className="text-xs" dir="rtl">يحتاج مراجعة</div>}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <div className="flex justify-center items-center gap-1">
                        {canViewInvoices && invoicesButton(c)}
                        {canViewStatement && (
                          <IconButton icon={FileText} size="sm" variant="soft" label={`كشف حساب ${c.name}`} onClick={() => setStatementFor(c)} />
                        )}
                        {canEdit && !c.isCash && <IconButton icon={Edit} size="sm" label={`تعديل ${c.name}`} onClick={() => setEditingCustomer(c)} />}
                        {canDelete && !c.isCash && (
                          <IconButton
                            icon={Trash2}
                            size="sm"
                            label={`حذف ${c.name}`}
                            onClick={() => void handleDeleteCustomer(c)}
                            className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleCustomers.length === 0 && (
                  <tr>
                    <td colSpan={canViewBalances ? 4 : 3} className="p-10 text-center text-ink-muted">
                      {emptyText}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : visibleCustomers.length === 0 ? (
        <EmptyState icon={Users} title={emptyText} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleCustomers.map((c, idx) => (
            <Card as="article" key={c.id} className="flex flex-col justify-between gap-3">
              <div className="min-w-0 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-ink text-base break-words min-w-0">
                    {c.name}
                    {c.isCash && <Badge tone="success" className="ms-2">مبيعات نقدية</Badge>}
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-ink-muted shrink-0">#{idx + 1}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-ink-muted bg-surface-muted px-3 py-2 rounded-control">
                  <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="font-mono tabular-nums break-all" dir="ltr">{c.phone || '—'}</span>
                </div>
                {canViewBalances && (
                  <div className="flex items-center justify-between text-sm bg-surface-muted px-3 py-2 rounded-control">
                    <span className="font-bold text-ink-muted">
                      الرصيد الحالي{needsReview(c) && <span className="text-danger-ink"> · يحتاج مراجعة</span>}
                    </span>
                    <span className={`font-bold tabular-nums ${balanceClass(balanceOf(c))}`} dir="ltr">
                      {formatCurrency(balanceOf(c))}
                    </span>
                  </div>
                )}
              </div>
              {(canEdit || canDelete || canViewStatement || canViewInvoices) && (
                <div className="flex items-center gap-2 pt-3 border-t border-border-subtle">
                  {canViewInvoices && invoicesButton(c, true)}
                  {canViewStatement && (
                    <Button variant="soft" size="sm" icon={FileText} onClick={() => setStatementFor(c)} className="flex-1 min-w-0">
                      كشف حساب
                    </Button>
                  )}
                  {canEdit && !c.isCash && <IconButton icon={Edit} size="sm" variant="secondary" label={`تعديل ${c.name}`} onClick={() => setEditingCustomer(c)} />}
                  {canDelete && !c.isCash && (
                    <IconButton
                      icon={Trash2}
                      size="sm"
                      label={`حذف ${c.name}`}
                      onClick={() => void handleDeleteCustomer(c)}
                      className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                    />
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(editingCustomer)}
        onClose={() => setEditingCustomer(null)}
        title="تعديل بيانات العميل"
        closeOnBackdrop={false}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditingCustomer(null)}>
              إلغاء
            </Button>
            <Button icon={Save} onClick={() => void saveEditedCustomer()}>
              حفظ التعديلات
            </Button>
          </>
        }
      >
        {editingCustomer && (
          <div className="space-y-4">
            <Field label="اسم العميل / الشركة" required>
              {({ id }) => (
                <Input id={id} type="text" value={editingCustomer.name || ''} onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })} />
              )}
            </Field>
            <Field label="رقم الهاتف">
              {({ id }) => (
                <Input
                  id={id}
                  type="tel"
                  dir="ltr"
                  className="text-start font-mono"
                  value={editingCustomer.phone || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, phone: e.target.value })}
                />
              )}
            </Field>
            <Field label="رصيد افتتاحي (دين سابق على العميل)" hint="يظهر في كشف الحساب كرصيد مرحّل قبل أول فاتورة.">
              {({ id, describedBy }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  type="number"
                  step="0.001"
                  dir="ltr"
                  className="text-start font-mono"
                  value={editingCustomer.openingBalance ?? 0}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, openingBalance: Number(e.target.value) || 0 })}
                />
              )}
            </Field>
          </div>
        )}
      </Modal>
      {statementFor && (
        <StatementModal partyType="customer" partyId={statementFor.id} partyName={statementFor.name} onClose={() => setStatementFor(null)} />
      )}
    </PageContainer>
  );
};
