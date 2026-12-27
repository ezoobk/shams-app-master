import React, { useCallback, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Building2, Trash2, Edit, X, Search, MapPin, Plus, ShoppingBag, Grid, List, FileText } from 'lucide-react';
import { useSuppliers } from '../../context/SuppliersContext';
import { usePurchases } from '../../context/PurchasesContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button, IconButton } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { Field, Input, MultilineInput, Select } from '../../components/ui/Field';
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

const balanceClass = (b: number) => (b > 0.0005 ? 'text-danger-ink' : b < -0.0005 ? 'text-success-ink' : 'text-ink-muted');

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
    return purchaseInvoices.filter(inv => inv.supplierId ? inv.supplierId === s.id : inv.supplierName === s.name).length;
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
    // The server refuses while the supplier has invoices or vouchers; the sync notice then says why.
    const res = await setSuppliers(suppliers.filter(x => x.id !== s.id), { optimistic: false });
    if (res.success) toast.success('تم حذف المورد');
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

  const canEdit = hasPermission('suppliers', 'edit');
  const canDelete = hasPermission('suppliers', 'delete');

  return (
    <PageContainer className="relative pb-20">
      <PageHeader
        title="إدارة الموردين"
        subtitle="سجل الموردين والشركات الموردة للمواد والمعدات"
        icon={Building2}
        actions={
          <>
            <Badge tone="brand" className="tabular-nums">إجمالي الموردين: {suppliers.length}</Badge>
            {canViewStatement && (
              <Badge tone="danger" className="tabular-nums">
                إجمالي المستحق للموردين: <span dir="ltr">{formatCurrency(totalPayable)}</span>
              </Badge>
            )}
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
          </>
        }
      />

      {hasPermission('suppliers', 'create') && (
        <Card>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void addSupplier();
            }}
          >
            <h2 className="text-base font-bold text-ink mb-3">إضافة مورد جديد</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Field label="اسم المورد / الشركة" required>
                {({ id }) => <Input id={id} type="text" placeholder="مثال: شركة الحديد والصلب" value={sName} onChange={(e) => setSName(e.target.value)} />}
              </Field>
              <Field label="رقم الهاتف">
                {({ id }) => (
                  <Input id={id} type="tel" dir="ltr" placeholder="09XXXXXXXX" className="text-start font-mono" value={sPhone} onChange={(e) => setSPhone(e.target.value)} />
                )}
              </Field>
              <Field label="العنوان / المدينة">
                {({ id }) => <Input id={id} type="text" placeholder="مثال: طرابلس - السواني" value={sAddress} onChange={(e) => setSAddress(e.target.value)} />}
              </Field>
              <Field label="ملاحظات إضافية">
                {({ id }) => <MultilineInput id={id} placeholder="نشاط المورد أو أي تفاصيل" value={sNotes} onChange={(e) => setSNotes(e.target.value)} />}
              </Field>
            </div>
            <div className="flex justify-end mt-3">
              <Button type="submit" icon={Plus} className="w-full sm:w-auto">
                إضافة المورد
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" aria-hidden="true" />
          <Input
            type="search"
            placeholder="بحث بالاسم، رقم الهاتف، العنوان، أو الملاحظات…"
            aria-label="بحث في الموردين"
            className="ps-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        {canViewStatement && (
          <>
            <Select value={balanceFilter} onChange={(e) => setBalanceFilter(e.target.value as BalanceFilter)} aria-label="حالة الدفع" className="w-full sm:w-44">
              <option value="all">كل حالات الدفع</option>
              <option value="owed">له مستحقات علينا</option>
              <option value="settled">مسدد بالكامل</option>
              <option value="advance">دفعنا له مقدماً</option>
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
          <option value="name">الترتيب الافتراضي</option>
          {canViewStatement && <option value="balance_desc">الأعلى رصيداً أولاً</option>}
          {canViewStatement && <option value="balance_asc">الأقل رصيداً أولاً</option>}
        </Select>
        {isFiltered && (
          <Button
            variant="ghost"
            icon={X}
            onClick={() => {
              setSearchTerm('');
              setBalanceFilter('all');
              setMinBalance('');
            }}
          >
            مسح التصفية
          </Button>
        )}
        <span className="text-sm text-ink-muted font-bold tabular-nums" aria-live="polite">{filteredSuppliers.length} نتيجة</span>
      </Card>

      {viewMode === 'cards' ? (
        <SupplierCardsGrid
          suppliers={filteredSuppliers}
          isFiltered={isFiltered}
          getInvoicesCount={getSupplierInvoicesCount}
          canEdit={canEdit}
          canDelete={canDelete}
          onEdit={setEditingSupplier}
          onDelete={(s) => void handleDeleteSupplier(s)}
          onViewInvoices={handleViewInvoices}
          onViewStatement={canViewStatement ? setStatementFor : undefined}
          getBalance={canViewStatement ? balanceOf : undefined}
        />
      ) : (
        <Card flush>
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start text-sm">
              <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
                <tr>
                  <th className="px-3 py-3 font-bold w-12 text-center">#</th>
                  <th className="px-3 py-3 font-bold">اسم المورد / الشركة</th>
                  <th className="px-3 py-3 font-bold">رقم الهاتف</th>
                  <th className="px-3 py-3 font-bold">العنوان</th>
                  <th className="px-3 py-3 font-bold">ملاحظات</th>
                  {canViewStatement && <th className="px-3 py-3 font-bold text-center whitespace-nowrap">الرصيد المستحق</th>}
                  <th className="px-3 py-3 font-bold text-center whitespace-nowrap">فواتير المشتريات</th>
                  <th className="px-3 py-3 font-bold text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filteredSuppliers.map((s, idx) => {
                  const invCount = getSupplierInvoicesCount(s);
                  return (
                    <tr key={s.id} className="hover:bg-surface-muted/60">
                      <td className="px-3 py-3 text-center text-ink-muted font-mono text-xs tabular-nums">{idx + 1}</td>
                      <td className="px-3 py-3 font-bold text-ink min-w-[8rem]">{s.name}</td>
                      <td className="px-3 py-3 font-mono tabular-nums text-ink-muted whitespace-nowrap">
                        {s.phone ? <span dir="ltr">{s.phone}</span> : '—'}
                      </td>
                      <td className="px-3 py-3 text-ink-muted">
                        {s.address ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            {s.address}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-3 text-ink-muted text-xs" title={s.notes || ''}>
                        <div className="max-w-[10rem] truncate">{s.notes || '—'}</div>
                      </td>
                      {canViewStatement && (
                        <td className={`px-3 py-3 text-center font-bold tabular-nums ${balanceClass(balanceOf(s))}`} dir="ltr">
                          {formatCurrency(balanceOf(s))}
                        </td>
                      )}
                      <td className="px-3 py-3 text-center">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={ShoppingBag}
                          onClick={() => handleViewInvoices(s)}
                          aria-label={`عرض فواتير ${s.name} (${invCount})`}
                          title={`عرض فواتير ${s.name}`}
                        >
                          <span
                            className={`text-[11px] font-bold tabular-nums px-1.5 rounded-full ${
                              invCount > 0 ? 'bg-brand-primary text-white' : 'bg-surface-muted text-ink-muted'
                            }`}
                          >
                            {invCount}
                          </span>
                        </Button>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-center gap-1 items-center">
                          {canViewStatement && (
                            <IconButton icon={FileText} size="sm" variant="soft" label={`كشف حساب ${s.name}`} onClick={() => setStatementFor(s)} />
                          )}
                          {canEdit && <IconButton icon={Edit} size="sm" label={`تعديل ${s.name}`} onClick={() => setEditingSupplier(s)} />}
                          {canDelete && (
                            <IconButton
                              icon={Trash2}
                              size="sm"
                              label={`حذف ${s.name}`}
                              onClick={() => void handleDeleteSupplier(s)}
                              className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                            />
                          )}
                          {!canViewStatement && !canEdit && !canDelete && <span className="text-xs text-ink-muted">عرض فقط</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredSuppliers.length === 0 && (
                  <tr>
                    <td colSpan={canViewStatement ? 8 : 7} className="p-10 text-center text-ink-muted">
                      {isFiltered ? 'لا توجد نتائج تطابق بحثك' : 'لا يوجد موردون مضافون حالياً.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <EditSupplierModal editingSupplier={editingSupplier} setEditingSupplier={setEditingSupplier} onSave={() => void saveEditedSupplier()} />
      {statementFor && (
        <StatementModal partyType="supplier" partyId={statementFor.id} partyName={statementFor.name} onClose={() => setStatementFor(null)} />
      )}
    </PageContainer>
  );
};
