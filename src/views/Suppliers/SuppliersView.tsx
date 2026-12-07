import React, { useCallback, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Building2, Trash2, Edit, X, Search, Phone, MapPin, Plus, ShoppingBag, Grid, List, FileText } from 'lucide-react';
import { useSuppliers } from '../../context/SuppliersContext';
import { usePurchases } from '../../context/PurchasesContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { SupplierCardsGrid } from './components/SupplierCardsGrid';
import { EditSupplierModal } from './components/EditSupplierModal';
import type { Supplier } from '../../types';
import { StatementModal, usePartyBalances } from '../../components/payments';
import { findDuplicateParty, findSimilarParties, normalizeArabicLetters } from '../../config/partyNames';
import { roundMoney } from '../../config/payments';
import { formatCurrency } from '../../utils/formatters';

/** Supplier balance = what we still owe them (positive), or an advance we paid (negative). */
type BalanceFilter = 'all' | 'owed' | 'settled' | 'advance';
type SortKey = 'name' | 'balance_desc' | 'balance_asc';

const balanceClass = (b: number) => (b > 0.0005 ? 'text-red-600' : b < -0.0005 ? 'text-emerald-700' : 'text-slate-400');

interface SuppliersViewProps {
  onViewSupplierInvoices?: (supplierIdOrName: string) => void;
}

export const SuppliersView: React.FC<SuppliersViewProps> = ({ onViewSupplierInvoices }) => {
  const { suppliers, setSuppliers } = useSuppliers();
  const { purchaseInvoices } = usePurchases();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [sName, setSName] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sAddress, setSAddress] = useState('');
  const [sNotes, setSNotes] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useResponsiveViewMode('shams_suppliers_view_mode', 'cards');
  
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [statementFor, setStatementFor] = useState<Supplier | null>(null);
  const canViewStatement = hasPermission('payments', 'view');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('all');
  const [minBalance, setMinBalance] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const { balances } = usePartyBalances('supplier', canViewStatement, `${suppliers.length}:${purchaseInvoices.length}`);
  const balanceOf = useCallback(
    (s: Supplier) => balances.get(s.id)?.balance ?? roundMoney(Number(s.openingBalance) || 0),
    [balances]
  );
  const totalPayable = useMemo(
    () => roundMoney(suppliers.reduce((sum, s) => sum + Math.max(0, balanceOf(s)), 0)),
    [suppliers, balanceOf]
  );

  /** Blocks the same business twice; asks before saving a merely similar name. */
  const confirmUniqueName = async (name: string, selfId?: string): Promise<boolean> => {
    const dup = findDuplicateParty(name, suppliers, selfId);
    if (dup) {
      toast.error(`يوجد مورد مسجل بنفس الاسم أو اسم مطابق: «${dup.name}». استخدم السجل الموجود.`);
      return false;
    }
    const similar = findSimilarParties(name, suppliers, selfId);
    if (similar.length === 0) return true;
    return confirm({
      title: 'اسم مشابه لمورد موجود',
      message: `يوجد موردون بأسماء مشابهة: ${similar.slice(0, 3).map((x) => `«${x.name}»`).join('، ')}. هل هذا مورد مختلف فعلاً؟`,
      confirmLabel: 'نعم، مورد مختلف',
    });
  };

  const getSupplierInvoicesCount = (s: Supplier) => {
    return purchaseInvoices.filter(inv => inv.supplierId === s.id || inv.supplierName === s.name).length;
  };

  const handleViewInvoices = (s: Supplier) => {
    if (onViewSupplierInvoices) {
      onViewSupplierInvoices(s.id || s.name);
    }
  };

  const addSupplier = async () => {
    if (!hasPermission('suppliers', 'create')) { toast.error('ليس لديك صلاحية لإضافة مورد جديد'); return; }
    if (!sName.trim()) { toast.warning('الرجاء إدخال اسم المورد'); return; }
    if (!(await confirmUniqueName(sName.trim()))) return;
    
    const newSupplier: Supplier = {
      id: `S${Date.now()}`,
      name: sName.trim(),
      phone: sPhone.trim(),
      address: sAddress.trim(),
      notes: sNotes.trim()
    };

    setSuppliers([newSupplier, ...suppliers]); 
    setSName(''); 
    setSPhone(''); 
    setSAddress('');
    setSNotes('');
    toast.success('تم إضافة المورد بنجاح');
  };
  
  const saveEditedSupplier = async () => {
    if (!hasPermission('suppliers', 'edit')) { toast.error('ليس لديك صلاحية لتعديل المورد'); return; }
    if (!editingSupplier || !editingSupplier.name.trim()) { toast.warning('الرجاء إدخال اسم المورد'); return; }
    const original = suppliers.find((s) => s.id === editingSupplier.id);
    if (original?.name.trim() !== editingSupplier.name.trim() && !(await confirmUniqueName(editingSupplier.name.trim(), editingSupplier.id))) {
      return;
    }
    
    setSuppliers(suppliers.map(s => s.id === editingSupplier.id ? editingSupplier : s));
    setEditingSupplier(null);
    toast.success('تم تحديث بيانات المورد بنجاح');
  };

  const handleDeleteSupplier = async (s: Supplier) => {
    if (!hasPermission('suppliers', 'delete')) {
      toast.error('ليس لديك صلاحية لحذف المورد');
      return;
    }
    const ok = await confirm({
      title: 'حذف المورد',
      message: `هل أنت متأكد من حذف المورد "${s.name}"؟`,
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    setSuppliers(suppliers.filter(x => x.id !== s.id));
    toast.success('تم حذف المورد');
  };

  const filteredSuppliers = useMemo(() => {
    const term = normalizeArabicLetters(searchTerm.trim());
    const digits = searchTerm.replace(/\D/g, '');
    const min = minBalance.trim() === '' ? null : Number(minBalance);
    const list = suppliers.filter((s) => {
      if (term) {
        const hit =
          normalizeArabicLetters(s.name || '').includes(term) ||
          (digits.length >= 3 && String(s.phone || '').replace(/\D/g, '').includes(digits)) ||
          normalizeArabicLetters(s.address || '').includes(term) ||
          normalizeArabicLetters(s.notes || '').includes(term);
        if (!hit) return false;
      }
      if (!canViewStatement) return true;
      const b = balanceOf(s);
      if (balanceFilter === 'owed' && !(b > 0.0005)) return false;
      if (balanceFilter === 'settled' && Math.abs(b) > 0.0005) return false;
      if (balanceFilter === 'advance' && !(b < -0.0005)) return false;
      if (min !== null && Number.isFinite(min) && b < min) return false;
      return true;
    });
    if (sortKey === 'name') return list;
    const dir = sortKey === 'balance_desc' ? -1 : 1;
    return [...list].sort((a, b) => dir * (balanceOf(a) - balanceOf(b)));
  }, [suppliers, searchTerm, balanceFilter, minBalance, sortKey, balanceOf, canViewStatement]);
  const isFiltered = Boolean(searchTerm || balanceFilter !== 'all' || minBalance);

  return (
    <PageContainer className="relative pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-800 flex items-center gap-2.5">
            <Building2 className="w-7 h-7 text-blue-600" />
            إدارة الموردين
          </h1>
          <p className="text-sm text-slate-500 mt-1">سجل الموردين والشركات الموردة للمواد والمعدات</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* View Toggle */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setViewMode('cards')}
              className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-bold transition-all ${
                viewMode === 'cards'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>بطاقات</span>
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-bold transition-all ${
                viewMode === 'table'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>جدول</span>
            </button>
          </div>

          <span className="bg-blue-50 text-blue-700 px-3 py-1 rounded-full text-xs font-bold border border-blue-200">
            إجمالي الموردين: {suppliers.length}
          </span>
          {canViewStatement && (
            <span className="bg-red-50 text-red-700 px-3 py-1 rounded-full text-xs font-bold border border-red-200 tabular-nums">
              إجمالي المستحق للموردين: <span dir="ltr">{formatCurrency(totalPayable)}</span>
            </span>
          )}
        </div>
      </div>
      
      {/* Add New Supplier Form */}
      {hasPermission('suppliers', 'create') && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm mb-6">
          <h2 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-600" />
            إضافة مورد جديد
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">اسم المورد / الشركة *</label>
              <input
                type="text"
                placeholder="مثال: شركة الحديد والصلب"
                className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm"
                value={sName}
                onChange={e => setSName(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">رقم الهاتف</label>
              <input
                type="text"
                placeholder="09XXXXXXXX"
                className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm font-mono text-start"
                value={sPhone}
                onChange={e => setSPhone(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">العنوان / المدينة</label>
              <input
                type="text"
                placeholder="مثال: طرابلس - السواني"
                className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm"
                value={sAddress}
                onChange={e => setSAddress(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">ملاحظات إضافية</label>
              <input
                type="text"
                placeholder="نشاط المورد أو أي تفاصيل"
                className="w-full p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm"
                value={sNotes}
                onChange={e => setSNotes(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              onClick={() => void addSupplier()}
              className="bg-blue-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-blue-700 transition-colors shadow-sm flex items-center gap-2 text-sm"
            >
              <Plus className="w-4 h-4" />
              إضافة المورد
            </button>
          </div>
        </div>
      )}

      {/* Search & balance filters */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm mb-4 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px] flex items-center gap-2">
          <Search className="w-5 h-5 text-slate-400 ms-1 flex-shrink-0" />
          <input
            type="text"
            placeholder="بحث بالاسم، رقم الهاتف، العنوان، أو الملاحظات..."
            className="w-full bg-transparent outline-none text-sm text-slate-700"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="text-slate-400 hover:text-red-500 p-1">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {canViewStatement && (
          <>
            <select
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value as BalanceFilter)}
              className="p-2 border border-slate-300 rounded-lg outline-none text-sm bg-white"
              aria-label="حالة الدفع"
            >
              <option value="all">كل حالات الدفع</option>
              <option value="owed">له مستحقات علينا</option>
              <option value="settled">مسدد بالكامل</option>
              <option value="advance">دفعنا له مقدماً</option>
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
          <option value="name">الترتيب الافتراضي</option>
          {canViewStatement && <option value="balance_desc">الأعلى رصيداً أولاً</option>}
          {canViewStatement && <option value="balance_asc">الأقل رصيداً أولاً</option>}
        </select>
        {isFiltered && (
          <button
            onClick={() => { setSearchTerm(''); setBalanceFilter('all'); setMinBalance(''); }}
            className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-sm"
          >
            مسح الفلاتر
          </button>
        )}
        <span className="text-xs text-slate-500 font-bold">{filteredSuppliers.length} نتيجة</span>
      </div>

      {/* Suppliers Table or Cards */}
      {viewMode === 'cards' ? (
        <SupplierCardsGrid
          suppliers={filteredSuppliers}
          isFiltered={isFiltered}
          getInvoicesCount={getSupplierInvoicesCount}
          canEdit={hasPermission('suppliers', 'edit')}
          canDelete={hasPermission('suppliers', 'delete')}
          onEdit={setEditingSupplier}
          onDelete={(s) => void handleDeleteSupplier(s)}
          onViewInvoices={handleViewInvoices}
          onViewStatement={canViewStatement ? setStatementFor : undefined}
          getBalance={canViewStatement ? balanceOf : undefined}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start text-sm">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-4 w-12 text-center">#</th>
                  <th className="p-4">اسم المورد / الشركة</th>
                  <th className="p-4">رقم الهاتف</th>
                  <th className="p-4">العنوان</th>
                  <th className="p-4">ملاحظات</th>
                  {canViewStatement && <th className="p-4 text-center whitespace-nowrap">الرصيد المستحق</th>}
                  <th className="p-4 text-center">فواتير المشتريات</th>
                  <th className="p-4 w-28 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {filteredSuppliers.map((s, idx) => {
                  const invCount = getSupplierInvoicesCount(s);
                  return (
                    <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                      <td className="p-4 text-center text-slate-400 font-mono text-xs">{idx + 1}</td>
                      <td className="p-4">
                        <div className="font-bold text-slate-800 text-base">{s.name}</div>
                      </td>
                      <td className="p-4 font-mono text-slate-700">
                        {s.phone ? (
                          <span className="inline-flex items-center gap-1.5 bg-slate-100 px-2 py-0.5 rounded text-xs font-semibold">
                            <Phone className="w-3 h-3 text-slate-500" />
                            {s.phone}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="p-4 text-slate-600">
                        {s.address ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            {s.address}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="p-4 text-slate-500 text-xs max-w-xs truncate" title={s.notes || ''}>
                        {s.notes || '-'}
                      </td>
                      {canViewStatement && (
                        <td className={`p-4 text-center font-bold tabular-nums ${balanceClass(balanceOf(s))}`} dir="ltr">
                          {formatCurrency(balanceOf(s))}
                        </td>
                      )}
                      <td className="p-4 text-center">
                        <button
                          onClick={() => handleViewInvoices(s)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-all shadow-sm group"
                          title={`عرض فواتير المشتريات الخاصة بـ ${s.name}`}
                        >
                          <ShoppingBag className="w-3.5 h-3.5 text-indigo-600 group-hover:scale-110 transition-transform" />
                          <span>عرض الفواتير</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                            invCount > 0 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'
                          }`}>
                            {invCount}
                          </span>
                        </button>
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex justify-center gap-1 items-center">
                          {canViewStatement && (
                            <button
                              onClick={() => setStatementFor(s)}
                              className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 p-2 rounded-lg transition-colors"
                              title="كشف حساب"
                            >
                              <FileText className="w-4 h-4" />
                            </button>
                          )}
                          {hasPermission('suppliers', 'edit') && (
                            <button
                              onClick={() => setEditingSupplier(s)}
                              className="text-blue-600 hover:text-blue-800 hover:bg-blue-50 p-2 rounded-lg transition-colors"
                              title="تعديل المورد"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                          {hasPermission('suppliers', 'delete') && (
                            <button
                              onClick={() => void handleDeleteSupplier(s)}
                              className="text-red-500 hover:text-red-700 hover:bg-red-50 p-2 rounded-lg transition-colors"
                              title="حذف المورد"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          {!canViewStatement && !hasPermission('suppliers', 'edit') && !hasPermission('suppliers', 'delete') && (
                            <span className="text-xs text-slate-400">عرض فقط</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredSuppliers.length === 0 && (
                  <tr>
                    <td colSpan={canViewStatement ? 8 : 7} className="p-10 text-center text-slate-400 font-medium">
                      {isFiltered ? 'لا توجد نتائج تطابق بحثك' : 'لا يوجد موردون مضافون حالياً.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      
      <EditSupplierModal
        editingSupplier={editingSupplier}
        setEditingSupplier={setEditingSupplier}
        onSave={() => void saveEditedSupplier()}
      />
      {statementFor && (
        <StatementModal
          partyType="supplier"
          partyId={statementFor.id}
          partyName={statementFor.name}
          onClose={() => setStatementFor(null)}
        />
      )}
    </PageContainer>
  );
};
