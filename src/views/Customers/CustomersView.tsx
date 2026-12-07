import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Users, Trash2, Edit, Save, X, Phone, Grid, List, FileText } from 'lucide-react';
import { useCustomers } from '../../context/CustomersContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import type { Customer } from '../../types';
import { StatementModal } from '../../components/payments';
import { formatCurrency } from '../../utils/formatters';

export const CustomersView = () => {
  const { customers, setCustomers } = useCustomers();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [viewMode, setViewMode] = useResponsiveViewMode('customers_viewMode', 'table');
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');

  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [statementFor, setStatementFor] = useState<Customer | null>(null);

  const addCustomer = () => {
    if (!hasPermission('customers', 'create')) {
      toast.error('ليس لديك صلاحية لإضافة عميل جديد');
      return;
    }
    if (!cName) return;
    setCustomers([{ id: `C${Date.now()}`, name: cName, phone: cPhone, notes: '' }, ...customers]);
    setCName('');
    setCPhone('');
    toast.success('تم إضافة العميل بنجاح');
  };

  const saveEditedCustomer = () => {
    if (!editingCustomer || !editingCustomer.name) {
      toast.warning('الرجاء إدخال اسم العميل');
      return;
    }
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
            onClick={addCustomer}
            className="bg-blue-600 text-white px-6 py-2 rounded font-bold hover:bg-blue-700 w-full md:w-auto min-h-[42px]"
          >
            إضافة عميل
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {viewMode === 'table' ? (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start text-sm">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="p-4">اسم العميل</th>
                  <th className="p-4">رقم الهاتف</th>
                  <th className="p-4 text-center whitespace-nowrap">رصيد افتتاحي</th>
                  <th className="p-4 w-32 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="p-4 font-bold">{c.name}</td>
                    <td className="p-4 font-mono tabular-nums">{c.phone}</td>
                    <td className="p-4 text-center tabular-nums text-slate-600" dir="ltr">
                      {c.openingBalance ? formatCurrency(c.openingBalance) : '—'}
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex justify-center gap-1">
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
                {customers.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-500">
                      لا يوجد عملاء مضافون.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-50/50">
            {customers.length === 0 ? (
              <div className="col-span-full p-8 text-center text-slate-500">لا يوجد عملاء مضافون.</div>
            ) : (
              customers.map((c, idx) => (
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
                  </div>
                  {(canEdit || canDelete || canViewStatement) && (
                    <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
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
                onClick={saveEditedCustomer}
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
