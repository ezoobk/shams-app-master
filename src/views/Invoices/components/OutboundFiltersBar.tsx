import React from 'react';
import {
  Archive,
  Database,
  FileText,
  Truck,
  IdCard,
  Mail,
  Plus,
  List,
  Grid,
  Search,
  FilterX,
  X,
} from 'lucide-react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import type { SortConfig } from '../types';
import { useSubscription } from '../../../context/SubscriptionContext';
import { PAYMENT_STATUS_LABELS_AR } from '../../../config/payments';

export interface OutboundFiltersBarProps {
  activeSubTab: string;
  setActiveSubTab: (tab: string) => void;
  /** Inside the transport-orders tab: orders list or drivers directory. */
  shippingView: 'orders' | 'drivers';
  setShippingView: (view: 'orders' | 'drivers') => void;
  canViewDrivers: boolean;
  /** Archive limited to one customer (opened from the customers page). */
  filterCustomer: { id: string; name: string } | null;
  setFilterCustomer: (value: { id: string; name: string } | null) => void;
  hasPermission: (resource: string, action: string) => boolean;
  handleCreateInvoice: (type: 'مبدئية' | 'نهائية') => void;
  handleCreateShippingOrder: () => void;
  viewMode: ResponsiveViewMode;
  setViewMode: (mode: ResponsiveViewMode) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  generalCategoryFilter: string;
  setGeneralCategoryFilter: (val: string) => void;
  filterType: string;
  setFilterType: (val: string) => void;
  filterSpecialty: string;
  setFilterSpecialty: (val: string) => void;
  filterPaymentStatus: string;
  setFilterPaymentStatus: (val: string) => void;
  filterTechnician: string;
  setFilterTechnician: (val: string) => void;
  availableSpecialties: string[];
  availableTechnicians: string[];
  setSortConfig: (config: SortConfig) => void;
}

export const OutboundFiltersBar: React.FC<OutboundFiltersBarProps> = ({
  activeSubTab,
  setActiveSubTab,
  shippingView,
  setShippingView,
  canViewDrivers,
  filterCustomer,
  setFilterCustomer,
  hasPermission,
  handleCreateInvoice,
  handleCreateShippingOrder,
  viewMode,
  setViewMode,
  searchTerm,
  setSearchTerm,
  generalCategoryFilter,
  setGeneralCategoryFilter,
  filterType,
  setFilterType,
  filterSpecialty,
  setFilterSpecialty,
  filterPaymentStatus,
  setFilterPaymentStatus,
  filterTechnician,
  setFilterTechnician,
  availableSpecialties,
  availableTechnicians,
  setSortConfig,
}) => {
  const { isLoading: subLoading, hasFeature } = useSubscription();
  const shippingAllowed = subLoading || hasFeature('shipping');
  const isFiltered =
    Boolean(searchTerm) ||
    filterType !== 'الكل' ||
    filterSpecialty !== 'الكل' ||
    filterTechnician !== 'الكل' ||
    filterPaymentStatus !== 'الكل' ||
    Boolean(filterCustomer) ||
    generalCategoryFilter !== 'الكل';

  const clearAllFilters = () => {
    setSearchTerm('');
    setFilterType('الكل');
    setFilterSpecialty('الكل');
    setFilterTechnician('الكل');
    setFilterPaymentStatus('الكل');
    setFilterCustomer(null);
    setGeneralCategoryFilter('الكل');
    setSortConfig({ key: 'date', direction: 'desc' });
  };

  return (
    <>
      <h1 className="text-2xl font-bold text-slate-800 mb-6 flex items-center gap-2">
        <Archive className="w-6 h-6 text-slate-500" /> سجل الصادر (الفواتير والنقل)
      </h1>

      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">
        <div className="flex flex-wrap gap-2 sm:gap-4">
          <button
            onClick={() => setActiveSubTab('general')}
            className={`px-6 py-3 rounded-lg font-bold shadow-sm flex items-center gap-2 transition-colors ${
              activeSubTab === 'general'
                ? 'bg-slate-800 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Database className="w-5 h-5" /> السجل العام
          </button>
          <button
            onClick={() => setActiveSubTab('invoices')}
            className={`px-6 py-3 rounded-lg font-bold shadow-sm flex items-center gap-2 transition-colors ${
              activeSubTab === 'invoices'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <FileText className="w-5 h-5" /> أرشيف الفواتير
          </button>
          {shippingAllowed && (
            <button
              onClick={() => setActiveSubTab('shipping')}
              className={`px-6 py-3 rounded-lg font-bold shadow-sm flex items-center gap-2 transition-colors ${
                activeSubTab === 'shipping'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Truck className="w-5 h-5" /> سجلات أوامر النقل
            </button>
          )}
          <button
            onClick={() => setActiveSubTab('letters')}
            className={`px-6 py-3 rounded-lg font-bold shadow-sm flex items-center gap-2 transition-colors ${
              activeSubTab === 'letters'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Mail className="w-5 h-5" /> الرسائل والمخاطبات
          </button>
        </div>

        {activeSubTab === 'invoices' && hasPermission('invoices', 'create') && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleCreateInvoice('مبدئية')}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg font-bold shadow-sm flex items-center gap-2 text-xs sm:text-sm transition-all hover:shadow hover:-translate-y-0.5 active:translate-y-0"
              title="إنشاء فاتورة مبدئية جديدة"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء فاتورة مبدئية</span>
            </button>

            <button
              type="button"
              onClick={() => handleCreateInvoice('نهائية')}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-lg font-bold shadow-sm flex items-center gap-2 text-xs sm:text-sm transition-all hover:shadow hover:-translate-y-0.5 active:translate-y-0"
              title="إنشاء فاتورة نهائية جديدة"
            >
              <Plus className="w-4 h-4" />
              <span>إنشاء فاتورة نهائية</span>
            </button>
          </div>
        )}

        {activeSubTab === 'shipping' && shippingAllowed && shippingView === 'orders' && hasPermission('invoices', 'create') && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCreateShippingOrder}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-lg font-bold shadow-sm flex items-center gap-2 text-xs sm:text-sm transition-all hover:shadow hover:-translate-y-0.5 active:translate-y-0"
              title="إنشاء أمر نقل جديد"
            >
              <Plus className="w-4 h-4" />
              <Truck className="w-4 h-4" />
              <span>إنشاء أمر نقل</span>
            </button>
          </div>
        )}
      </div>

      {activeSubTab === 'shipping' && shippingAllowed && canViewDrivers && (
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 w-fit mb-4" role="tablist">
          <button
            role="tab"
            aria-selected={shippingView === 'orders'}
            onClick={() => setShippingView('orders')}
            className={`px-4 min-h-[38px] rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${
              shippingView === 'orders' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Truck className="w-4 h-4" /> أوامر النقل
          </button>
          <button
            role="tab"
            aria-selected={shippingView === 'drivers'}
            onClick={() => setShippingView('drivers')}
            className={`px-4 min-h-[38px] rounded-lg text-sm font-bold flex items-center gap-2 transition-all ${
              shippingView === 'drivers' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <IdCard className="w-4 h-4" /> السائقون والمركبات
          </button>
        </div>
      )}

      {!(activeSubTab === 'shipping' && shippingView === 'drivers' && canViewDrivers) && (
      <div className="flex flex-wrap gap-4 mb-6 bg-white p-3 rounded-lg border border-slate-200 shadow-sm items-center">
        {activeSubTab !== 'letters' && (
          <div className="flex bg-slate-100 p-1 rounded-lg">
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                viewMode === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'
              }`}
              title="عرض كجدول"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('cards')}
              className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                viewMode === 'cards' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'
              }`}
              title="عرض كبطاقات"
            >
              <Grid className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="relative flex-1 min-w-0 sm:min-w-[250px] w-full">
          <Search className="absolute right-3 top-2.5 text-slate-400 w-5 h-5" />
          <input
            type="text"
            placeholder="بحث بالمرجع، العميل، السائق، الفني، التخصص، الوجهة أو الموضوع..."
            className="w-full pe-4 ps-10 py-2 bg-slate-50 border border-slate-200 rounded outline-none focus:border-blue-500"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {activeSubTab === 'general' && (
          <select
            className="border border-slate-200 rounded p-2 bg-slate-50 outline-none w-52 shrink-0 font-medium text-slate-700 text-sm"
            value={generalCategoryFilter}
            onChange={(e) => setGeneralCategoryFilter(e.target.value)}
          >
            <option value="الكل">جميع السجلات (الكل)</option>
            <option value="invoices">فواتير المبيعات</option>
            <option value="tech_invoices">فواتير الإنتاجية للفنيين</option>
            <option value="shipping">أوامر النقل والتسليم</option>
            <option value="letters">الرسائل والمخاطبات</option>
          </select>
        )}

        {activeSubTab === 'invoices' && (
          <>
            <select
              className="border border-slate-200 rounded p-2 bg-slate-50 outline-none w-48 shrink-0 font-medium text-sm"
              value={filterType}
              onChange={(e) => {
                setFilterType(e.target.value);
                if (e.target.value !== 'الكل' && e.target.value !== 'نهائية') setFilterPaymentStatus('الكل');
                setFilterSpecialty('الكل');
                setFilterTechnician('الكل');
              }}
            >
              <option value="الكل">جميع الفواتير</option>
              <option value="مبدئية">مبدئية</option>
              <option value="نهائية">نهائية</option>
              <option value="إنتاجية">إنتاجية (فنيين)</option>
              <option value="محذوفة">سجل المحذوفات</option>
            </select>

            {(filterType === 'الكل' || filterType === 'نهائية') && (
              <select
                className="border border-slate-200 rounded p-2 bg-slate-50 outline-none w-44 shrink-0 font-medium text-sm"
                value={filterPaymentStatus}
                onChange={(e) => setFilterPaymentStatus(e.target.value)}
                aria-label="حالة السداد"
              >
                <option value="الكل">كل حالات السداد</option>
                <option value="unpaid">{PAYMENT_STATUS_LABELS_AR.unpaid}</option>
                <option value="partial">{PAYMENT_STATUS_LABELS_AR.partial}</option>
                <option value="paid">{PAYMENT_STATUS_LABELS_AR.paid}</option>
              </select>
            )}

            {filterType === 'إنتاجية' && (
              <>
                <select
                  className="border border-amber-200 rounded p-2 bg-amber-50/60 outline-none w-44 shrink-0 text-slate-700 font-medium text-sm"
                  value={filterSpecialty}
                  onChange={(e) => setFilterSpecialty(e.target.value)}
                >
                  <option value="الكل">جميع التخصصات</option>
                  {availableSpecialties.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>

                <select
                  className="border border-amber-200 rounded p-2 bg-amber-50/60 outline-none w-44 shrink-0 text-slate-700 font-medium text-sm"
                  value={filterTechnician}
                  onChange={(e) => setFilterTechnician(e.target.value)}
                >
                  <option value="الكل">جميع الفنيين</option>
                  {availableTechnicians.map((tech) => (
                    <option key={tech} value={tech}>
                      {tech}
                    </option>
                  ))}
                </select>
              </>
            )}
          </>
        )}

        {filterCustomer && (
          <span className="bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-full text-sm font-bold flex items-center gap-1.5 border border-indigo-200">
            العميل: {filterCustomer.name}
            <button onClick={() => setFilterCustomer(null)} title="إلغاء تصفية العميل" aria-label="إلغاء تصفية العميل">
              <X className="w-3.5 h-3.5 hover:text-red-500" />
            </button>
          </span>
        )}
        {isFiltered && (
          <button
            onClick={clearAllFilters}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center gap-2 font-bold transition-colors shrink-0"
            title="تفريغ التصفية والترتيب"
          >
            <FilterX className="w-4 h-4" /> تصفية البحث
          </button>
        )}
      </div>
      )}
    </>
  );
};
