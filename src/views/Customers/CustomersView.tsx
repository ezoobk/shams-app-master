import { useCallback, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Users, Trash2, Edit, Save, X, Phone, Grid, List, FileText, Search, Archive } from 'lucide-react';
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
import type { Customer } from '../../types';
import { StatementModal, usePartyBalances } from '../../components/payments';
import { formatCurrency } from '../../utils/formatters';

type BalanceFilter = 'all' | 'debit' | 'settled' | 'credit';
type SortKey = 'name' | 'balance_desc' | 'balance_asc';

const balanceClass = (b: number) => (b > 0.0005 ? 'text-red-600' : b < -0.0005 ? 'text-emerald-700' : 'text-slate-400');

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
      <button
        onClick={() => openCustomerInvoices(c)}
        className={`${
          wide ? 'flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs justify-center' : 'px-2.5 py-1.5 rounded-lg text-xs'
        } inline-flex items-center gap-1.5 bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 font-bold transition-colors`}
        title={`عرض فواتير ${c.name}`}
      >
        <Archive className="w-4 h-4" />
        {wide && <span>فواتير العميل</span>}
        <span className={`text-[10px] font-bold tabular-nums px-1.5 rounded-full ${count > 0 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
          {count}
        </span>
      </button>
    );
  };
  const { balances } = usePartyBalances('customer', canViewBalances, `${customers.length}:${invoices.length}`);
  const balanceOf = useCallback(
    (c: Customer) => balances.get(c.id)?.balance ?? roundMoney(Number(c.openingBalance) || 0),
    [balances]
  );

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
    if (sortKey === 'name') return list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
    const dir = sortKey === 'balance_desc' ? -1 : 1;
    return list.sort((a, b) => dir * (balanceOf(a) - balanceOf(b)));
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
    if (!(await confirmUniqueName(name))) return;
    setCustomers([{ id: `C${Date.now()}`, name, phone: cPhone.trim(), notes: '' }, ...customers]);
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
    if (original?.name !== editingCustomer.name && !(await confirmUniqueName(editingCustomer.name, editingCustomer.id))) return;
    setCustomers(customers.map((c) => (c.id === editingCustomer.id ? editingCustomer : c)));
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
    setCustomers(customers.filter((x) => x.id !== customer.id));
    toast.success('تم حذف العميل');
  };

  const canEdit = hasPermission('customers', 'edit');
  const canDelete = hasPermission('customers', 'delete');
  const canViewStatement = hasPermission('payments', 'view');

  return (
    <PageContainer className="relative">
      <PageHeader
        title="إدارة العملاء"
        icon={Users}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-slate-200 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                  viewMode === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'
                }`}
                title="عرض كجدول"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                  viewMode === 'cards' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'
                }`}
                title="عرض كبطاقات"
              >
                <Grid className="w-4 h-4" />
              </button>
            </div>
            <span className="bg-blue-50 text-blue-700 px-3 py-1.5 rounded-full text-xs font-bold border border-blue-200 tabular-nums">
              إجمالي العملاء: {customers.length}
            </span>
            {canViewBalances && (
              <span className="bg-red-50 text-red-700 px-3 py-1.5 rounded-full text-xs font-bold border border-red-200 tabular-nums">
                إجمالي المستحق: <span dir="ltr">{formatCurrency(totalReceivable)}</span>
              </span>
            )}
          </div>
        }
      />

      {hasPermission('customers', 'create') && (
        <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm mb-8 flex flex-col md:flex-row gap-4 items-end">
          <div className="flex-1 w-full">
            <label className="block text-sm font-medium text-slate-700 mb-1">اسم العميل / الشركة</label>
            <input
              type="text"
              className="w-full p-2 border border-slate-300 rounded outline-none text-start"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
            />
          </div>
          <div className="flex-1 w-full">
            <label className="block text-sm font-medium text-slate-700 mb-1">رقم الهاتف</label>
            <input
              type="text"
              className="w-full p-2 border border-slate-300 rounded outline-none text-start"
              value={cPhone}
              onChange={(e) => setCPhone(e.target.value)}
            />
          </div>
          <button
            onClick={() => void addCustomer()}
            className="bg-blue-600 text-white px-6 py-2 rounded font-bold hover:bg-blue-700 w-full md:w-auto min-h-[42px]"
          >
            إضافة عميل
          </button>
        </div>
      )}

      <div className="bg-white p-3 sm:p-4 rounded-xl border border-slate-200 shadow-sm mb-4 flex flex-wrap items-end gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو رقم الهاتف…"
            className="w-full p-2 ps-9 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm"
          />
        </div>
        {canViewBalances && (
          <>
            <select
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value as BalanceFilter)}
              className="p-2 border border-slate-300 rounded-lg outline-none text-sm bg-white"
              aria-label="حالة الرصيد"
            >
              <option value="all">كل الأرصدة</option>
              <option value="debit">عليه رصيد مستحق</option>
              <option value="settled">رصيد صفري</option>
              <option value="credit">له رصيد دائن</option>
            </select>
            <input
              type="number"
              step="0.001"
              value={minBalance}
              onChange={(e) => setMinBalance(e.target.value)}
              placeholder="رصيد لا يقل عن…"
              className="w-40 p-2 border border-slate-300 rounded-lg outline-none text-sm"
              dir="ltr"
              aria-label="الحد الأدنى للرصيد"
            />
          </>
        )}
        <select
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
          className="p-2 border border-slate-300 rounded-lg outline-none text-sm bg-white"
          aria-label="الترتيب"
        >
          <option value="name">ترتيب بالاسم</option>
          {canViewBalances && <option value="balance_desc">الأعلى رصيداً أولاً</option>}
          {canViewBalances && <option value="balance_asc">الأقل رصيداً أولاً</option>}
        </select>
        {(search || balanceFilter !== 'all' || minBalance) && (
          <button
            onClick={() => { setSearch(''); setBalanceFilter('all'); setMinBalance(''); }}
            className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm"
          >
            مسح الفلاتر
          </button>
        )}
        <span className="text-xs text-slate-500 font-bold self-center">{visibleCustomers.length} نتيجة</span>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {viewMode === 'table' ? (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start text-sm">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-4">اسم العميل</th>
                  <th className="p-4">رقم الهاتف</th>
                  {canViewBalances && <th className="p-4 text-center whitespace-nowrap">الرصيد الحالي</th>}
                  <th className="p-4 w-44 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {visibleCustomers.map((c) => (
                  <tr key={c.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="p-4 font-bold">{c.name}</td>
                    <td className="p-4 font-mono tabular-nums">{c.phone}</td>
                    {canViewBalances && (
                      <td className={`p-4 text-center font-bold tabular-nums ${balanceClass(balanceOf(c))}`} dir="ltr">
                        {formatCurrency(balanceOf(c))}
                      </td>
                    )}
                    <td className="p-4 text-center">
                      <div className="flex justify-center items-center gap-1">
                        {canViewInvoices && invoicesButton(c)}
                        {canViewStatement && (
                          <button
                            onClick={() => setStatementFor(c)}
                            className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 p-2 rounded transition-colors"
                            title="كشف حساب"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                        )}
                        {canEdit && (
                          <button
                            onClick={() => setEditingCustomer(c)}
                            className="text-orange-500 hover:text-orange-700 hover:bg-orange-50 p-2 rounded transition-colors"
                            title="تعديل"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => void handleDeleteCustomer(c)}
                            className="text-red-500 hover:text-red-700 hover:bg-red-50 p-2 rounded transition-colors"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {visibleCustomers.length === 0 && (
                  <tr>
                    <td colSpan={canViewBalances ? 4 : 3} className="p-8 text-center text-slate-500">
                      {customers.length === 0 ? 'لا يوجد عملاء مضافون.' : 'لا توجد نتائج مطابقة.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-50/50">
            {visibleCustomers.length === 0 ? (
              <div className="col-span-full p-8 text-center text-slate-500">
                {customers.length === 0 ? 'لا يوجد عملاء مضافون.' : 'لا توجد نتائج مطابقة.'}
              </div>
            ) : (
              visibleCustomers.map((c, idx) => (
                <div
                  key={c.id}
                  className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <h3 className="font-bold text-slate-800 text-base break-words min-w-0">{c.name}</h3>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">#{idx + 1}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono font-semibold tabular-nums dir-ltr break-all">
                        {c.phone || '—'}
                      </span>
                    </div>
                    {canViewBalances && (
                      <div className="flex items-center justify-between mt-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                        <span className="font-bold text-slate-500">الرصيد الحالي</span>
                        <span className={`font-black tabular-nums ${balanceClass(balanceOf(c))}`} dir="ltr">
                          {formatCurrency(balanceOf(c))}
                        </span>
                      </div>
                    )}
                  </div>
                  {(canEdit || canDelete || canViewStatement || canViewInvoices) && (
                    <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                      {canViewInvoices && invoicesButton(c, true)}
                      {canViewStatement && (
                        <button
                          onClick={() => setStatementFor(c)}
                          className="flex-1 min-h-[38px] text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                          title="كشف حساب"
                        >
                          <FileText className="w-4 h-4" /> كشف حساب
                        </button>
                      )}
                      {canEdit && (
                        <button
                          onClick={() => setEditingCustomer(c)}
                          className="flex-1 min-h-[38px] text-orange-600 hover:text-orange-700 bg-orange-50 hover:bg-orange-100 px-3 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                          title="تعديل"
                        >
                          <Edit className="w-4 h-4" /> تعديل
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => void handleDeleteCustomer(c)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {editingCustomer && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[90dvh] overflow-y-auto flex flex-col">
            <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 shrink-0">
              <h3 className="font-bold text-slate-800 text-lg">تعديل بيانات العميل</h3>
              <button
                onClick={() => setEditingCustomer(null)}
                className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-6 space-y-4 text-start overflow-y-auto">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">اسم العميل / الشركة</label>
                <input
                  type="text"
                  value={editingCustomer.name || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-start"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">رقم الهاتف</label>
                <input
                  type="text"
                  value={editingCustomer.phone || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, phone: e.target.value })}
                  className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-start font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">رصيد افتتاحي (دين سابق على العميل)</label>
                <input
                  type="number"
                  step="0.001"
                  value={editingCustomer.openingBalance ?? 0}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, openingBalance: Number(e.target.value) || 0 })}
                  className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-start font-mono"
                  dir="ltr"
                />
                <p className="text-xs text-slate-500 mt-1">يظهر في كشف الحساب كرصيد مرحّل قبل أول فاتورة.</p>
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap gap-2 justify-end shrink-0">
              <button
                onClick={() => setEditingCustomer(null)}
                className="px-4 py-2 min-h-[38px] rounded font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-100"
              >
                إلغاء
              </button>
              <button
                onClick={() => void saveEditedCustomer()}
                className="px-6 py-2 min-h-[38px] rounded font-bold text-white bg-blue-600 hover:bg-blue-700 shadow flex items-center gap-2"
              >
                <Save className="w-4 h-4" /> حفظ التعديلات
              </button>
            </div>
          </div>
        </div>
      )}
      {statementFor && (
        <StatementModal
          partyType="customer"
          partyId={statementFor.id}
          partyName={statementFor.name}
          onClose={() => setStatementFor(null)}
        />
      )}
    </PageContainer>
  );
};
