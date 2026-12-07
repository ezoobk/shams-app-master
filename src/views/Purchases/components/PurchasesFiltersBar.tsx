import React from 'react';
import {
  ShoppingBag,
  Grid,
  List,
  Download,
  Plus,
  DollarSign,
  FileText,
  Clock,
  Building2,
  Search,
  X,
  FilterX,
} from 'lucide-react';
import { formatCurrency } from '../../../utils/formatters';
import type { Supplier } from '../../../types';
import { PAYMENT_STATUS_LABELS_AR } from '../../../config/payments';
import type {
  PurchasesViewMode,
  PurchasesSortBy,
  PurchasesFilterStatus,
  PurchasesFilterPaymentStatus,
} from '../types';

export interface PurchasesFiltersBarProps {
  viewMode: PurchasesViewMode;
  setViewMode: (mode: PurchasesViewMode) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  filterSupplier: string;
  setFilterSupplier: (sup: string) => void;
  filterUser: string;
  setFilterUser: (usr: string) => void;
  filterStatus: PurchasesFilterStatus;
  setFilterStatus: (status: PurchasesFilterStatus) => void;
  filterPaymentStatus: PurchasesFilterPaymentStatus;
  setFilterPaymentStatus: (status: PurchasesFilterPaymentStatus) => void;
  sortBy: PurchasesSortBy;
  setSortBy: (sort: PurchasesSortBy) => void;
  suppliers: Supplier[];
  creatorUsersList: string[];
  totalPurchasesSum: number;
  totalInvoicesCount: number;
  draftInvoicesCount: number;
  onOpenNewInvoice: () => void;
  onOpenExportModal: () => void;
  onClearSupplierFilter?: () => void;
  hasCreatePermission: boolean;
}

export const PurchasesFiltersBar: React.FC<PurchasesFiltersBarProps> = ({
  viewMode,
  setViewMode,
  searchTerm,
  setSearchTerm,
  filterSupplier,
  setFilterSupplier,
  filterUser,
  setFilterUser,
  filterStatus,
  setFilterStatus,
  filterPaymentStatus,
  setFilterPaymentStatus,
  sortBy,
  setSortBy,
  suppliers,
  creatorUsersList,
  totalPurchasesSum,
  totalInvoicesCount,
  draftInvoicesCount,
  onOpenNewInvoice,
  onOpenExportModal,
  onClearSupplierFilter,
  hasCreatePermission,
}) => {
  const isFiltered = Boolean(filterSupplier || filterUser || filterStatus || filterPaymentStatus || searchTerm);

  const clearAllFilters = () => {
    setFilterSupplier('');
    setFilterUser('');
    setFilterStatus('');
    setFilterPaymentStatus('');
    setSearchTerm('');
    onClearSupplierFilter?.();
  };

  return (
    <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-slate-800 flex items-center gap-2.5">
            <ShoppingBag className="w-7 h-7 md:w-8 md:h-8 text-indigo-600 flex-shrink-0" />
            فواتير المشتريات
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            إدخال ومتابعة فواتير شراء المواد ومسودات الفواتير من الموردين
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {/* Card / Table Toggle */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setViewMode('cards')}
              className={`p-2 min-h-[38px] min-w-[38px] rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                viewMode === 'cards' ? 'bg-white shadow-sm text-indigo-700' : 'text-slate-500 hover:text-slate-800'
              }`}
              title="عرض كبطاقات"
            >
              <Grid className="w-4 h-4" />
              <span className="hidden sm:inline">بطاقات</span>
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-2 min-h-[38px] min-w-[38px] rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                viewMode === 'table' ? 'bg-white shadow-sm text-indigo-700' : 'text-slate-500 hover:text-slate-800'
              }`}
              title="عرض كجدول"
            >
              <List className="w-4 h-4" />
              <span className="hidden sm:inline">جدول</span>
            </button>
          </div>

          <button
            onClick={onOpenExportModal}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 sm:px-4 py-2.5 rounded-xl font-bold transition-all shadow-sm flex items-center gap-1.5 text-xs sm:text-sm"
            title="تصدير جدول المشتريات إلى Excel"
          >
            <Download className="w-4 h-4 flex-shrink-0" />
            <span>تصدير Excel</span>
          </button>

          {hasCreatePermission && (
            <button
              onClick={onOpenNewInvoice}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 md:px-5 py-2.5 rounded-xl font-bold transition-all shadow-sm flex items-center gap-2 text-sm flex-1 sm:flex-initial justify-center"
            >
              <Plus className="w-5 h-5 flex-shrink-0" />
              فاتورة مشتريات جديدة
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">إجمالي المشتريات</div>
            <div className="text-xl md:text-2xl font-black text-indigo-600 dir-ltr">{formatCurrency(totalPurchasesSum)}</div>
          </div>
          <div className="w-10 h-10 md:w-12 md:h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center font-bold flex-shrink-0">
            <DollarSign className="w-5 h-5 md:w-6 md:h-6" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">عدد الفواتير</div>
            <div className="text-xl md:text-2xl font-black text-slate-800">{totalInvoicesCount}</div>
          </div>
          <div className="w-10 h-10 md:w-12 md:h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center font-bold flex-shrink-0">
            <FileText className="w-5 h-5 md:w-6 md:h-6" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">مسودات تحتاج إكمال</div>
            <div className="text-xl md:text-2xl font-black text-amber-600">{draftInvoicesCount}</div>
          </div>
          <div className="w-10 h-10 md:w-12 md:h-12 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center font-bold flex-shrink-0">
            <Clock className="w-5 h-5 md:w-6 md:h-6" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">عدد الموردين</div>
            <div className="text-xl md:text-2xl font-black text-slate-800">{suppliers.length}</div>
          </div>
          <div className="w-10 h-10 md:w-12 md:h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center font-bold flex-shrink-0">
            <Building2 className="w-5 h-5 md:w-6 md:h-6" />
          </div>
        </div>
      </div>

      {/* Search & Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm mb-6 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 focus-within:border-indigo-400 focus-within:bg-white transition-all">
            <Search className="w-4 h-4 text-slate-400 flex-shrink-0" />
            <input
              type="text"
              placeholder="بحث بالمورد، رقم الفاتورة، اسم الصنف، أو المستخدم..."
              className="w-full bg-transparent outline-none text-sm text-slate-800"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="text-slate-400 hover:text-red-500 p-1">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <select
              className="p-2 border border-slate-200 rounded-xl bg-white text-xs md:text-sm font-semibold text-slate-700 outline-none w-full"
              value={
                suppliers.find(
                  (s) => s.id === filterSupplier || s.name.toLowerCase() === filterSupplier.toLowerCase()
                )?.id || filterSupplier
              }
              onChange={(e) => {
                setFilterSupplier(e.target.value);
                if (!e.target.value) onClearSupplierFilter?.();
              }}
            >
              <option value="">جميع الموردين</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              className="p-2 border border-slate-200 rounded-xl bg-white text-xs md:text-sm font-semibold text-slate-700 outline-none w-full"
              value={filterUser}
              onChange={(e) => setFilterUser(e.target.value)}
            >
              <option value="">جميع المستخدمين</option>
              {creatorUsersList.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>

            <select
              className="p-2 border border-slate-200 rounded-xl bg-white text-xs md:text-sm font-semibold text-slate-700 outline-none w-full"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as PurchasesFilterStatus)}
            >
              <option value="">جميع الحالات</option>
              <option value="completed">مكتملة</option>
              <option value="draft">مسودة تحتاج إكمال</option>
            </select>

            <select
              className="p-2 border border-slate-200 rounded-xl bg-white text-xs md:text-sm font-semibold text-slate-700 outline-none w-full"
              value={filterPaymentStatus}
              onChange={(e) => setFilterPaymentStatus(e.target.value as PurchasesFilterPaymentStatus)}
              title="حالة الدفع"
            >
              <option value="">كل حالات الدفع</option>
              <option value="unpaid">{PAYMENT_STATUS_LABELS_AR.unpaid}</option>
              <option value="partial">{PAYMENT_STATUS_LABELS_AR.partial}</option>
              <option value="paid">{PAYMENT_STATUS_LABELS_AR.paid}</option>
            </select>

            <select
              className="p-2 border border-slate-200 rounded-xl bg-white text-xs md:text-sm font-semibold text-slate-700 outline-none w-full"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PurchasesSortBy)}
            >
              <option value="date">التاريخ (الأحدث)</option>
              <option value="date_asc">التاريخ (الأقدم)</option>
              <option value="total">المبلغ (الأعلى)</option>
              <option value="total_asc">المبلغ (الأقل)</option>
              <option value="user">المستخدم (أبجدياً)</option>
            </select>
          </div>
        </div>

        {isFiltered && (
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 flex-wrap text-xs">
            <span className="text-slate-400 font-bold">التصفيات النشطة:</span>
            {filterSupplier && (
              <span className="bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1 border border-indigo-200">
                المورد: {suppliers.find((s) => s.id === filterSupplier)?.name || filterSupplier}
                <button
                  onClick={() => {
                    setFilterSupplier('');
                    onClearSupplierFilter?.();
                  }}
                  title="إلغاء تصفية المورد"
                >
                  <X className="w-3 h-3 hover:text-red-500" />
                </button>
              </span>
            )}
            {filterUser && (
              <span className="bg-blue-50 text-blue-700 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1 border border-blue-200">
                المستخدم: {filterUser}
                <button onClick={() => setFilterUser('')}>
                  <X className="w-3 h-3 hover:text-red-500" />
                </button>
              </span>
            )}
            {filterStatus && (
              <span className="bg-amber-50 text-amber-700 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1 border border-amber-200">
                الحالة: {filterStatus === 'draft' ? 'مسودة تحتاج إكمال' : 'مكتملة'}
                <button onClick={() => setFilterStatus('')}>
                  <X className="w-3 h-3 hover:text-red-500" />
                </button>
              </span>
            )}
            {filterPaymentStatus && (
              <span className="bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1 border border-emerald-200">
                الدفع: {PAYMENT_STATUS_LABELS_AR[filterPaymentStatus]}
                <button onClick={() => setFilterPaymentStatus('')} title="إلغاء تصفية حالة الدفع">
                  <X className="w-3 h-3 hover:text-red-500" />
                </button>
              </span>
            )}
            <button
              onClick={clearAllFilters}
              className="text-red-600 hover:underline ms-auto font-bold flex items-center gap-1"
            >
              <FilterX className="w-3.5 h-3.5" /> إلغاء كل التصفيات
            </button>
          </div>
        )}
      </div>
    </>
  );
};
