import { ChevronLeft, ChevronRight, FilterX, Grid, List, Plus, Search, X } from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import type { Invoice } from '../../types';
import { EstimateAttachmentsModal } from './components/EstimateAttachmentsModal';
import { EstimateCartBar } from './components/EstimateCartBar';
import { EstimatesCardsGrid } from './components/EstimatesCardsGrid';
import { EstimatesTable } from './components/EstimatesTable';
import { useEstimatesView } from './hooks/useEstimatesView';
import { useProductFields } from '../../hooks/useProductFields';
import { getPrimaryFieldLabel } from '../../config/industryProfiles';

interface EstimatesViewProps {
  setViewState: (state: string, targetTab?: string) => void;
  setActiveTab: (tab: string) => void;
  setTabStates: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setEditingInvoice: (inv: Invoice | null) => void;
}

/** Main Estimates registry view orchestrating responsive card/table mode, filters, pagination, and cart. */
export const EstimatesView = ({
  setViewState,
  setActiveTab,
  setTabStates,
  setEditingInvoice,
}: EstimatesViewProps) => {
  const vm = useEstimatesView({ setViewState, setActiveTab, setTabStates, setEditingInvoice });
  const { fields: productFields } = useProductFields();
  const primaryLabel = getPrimaryFieldLabel(productFields);
  const canCreate = vm.hasPermission('estimates', 'create');
  const canEdit = vm.hasPermission('estimates', 'edit');
  const canDelete = vm.hasPermission('estimates', 'delete');
  const canPrint = vm.hasPermission('estimates', 'print');

  const hasActiveFilters = Boolean(
    vm.searchTerm ||
      vm.filterCategory ||
      vm.filterDesc ||
      vm.filterLength ||
      vm.filterWidth ||
      vm.filterHeight ||
      vm.sortBy !== 'date',
  );

  return (
    <PageContainer className="relative pb-40">
      <PageHeader
        title="التقديرات المتاحة"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
              <button
                onClick={() => vm.setViewMode('cards')}
                className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md ${
                  vm.viewMode === 'cards' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400 hover:text-slate-700'
                }`}
                title="عرض بطاقات"
              >
                <Grid className="w-5 h-5" />
              </button>
              <button
                onClick={() => vm.setViewMode('table')}
                className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md ${
                  vm.viewMode === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400 hover:text-slate-700'
                }`}
                title="عرض كجدول"
              >
                <List className="w-5 h-5" />
              </button>
            </div>
            {canCreate && (
              <button
                onClick={() => {
                  vm.setEditingEstimate(null);
                  setViewState('calculator');
                }}
                className="bg-blue-600 text-white px-4 py-2 min-h-[38px] rounded-lg hover:bg-blue-700 flex items-center gap-2 font-medium shadow-sm"
              >
                <Plus className="w-5 h-5" /> إضافة تقدير جديد
              </button>
            )}
          </div>
        }
      />

      <div className="mb-4 flex flex-col md:flex-row gap-3 sm:gap-4">
        <div className="flex-1 bg-white p-2 rounded-lg border border-slate-200 shadow-sm flex items-center gap-3 min-w-0">
          <Search className="w-5 h-5 text-slate-400 ms-2 shrink-0" />
          <input
            type="text"
            placeholder={`ابحث بالوصف${primaryLabel ? `، ${primaryLabel}` : ''}، أو الملاحظات...`}
            className="w-full bg-transparent outline-none p-1 text-start"
            value={vm.searchTerm}
            onChange={(e) => vm.setSearchTerm(e.target.value)}
          />
          {vm.searchTerm && (
            <button onClick={() => vm.setSearchTerm('')} className="text-slate-400 hover:text-red-500 ms-2 p-1">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <select
          className="border border-slate-200 rounded-lg p-2 bg-white shadow-sm outline-none w-full md:w-56 text-slate-700 font-medium shrink-0"
          value={vm.sortBy}
          onChange={(e) => vm.setSortBy(e.target.value)}
        >
          <option value="date">ترتيب حسب: التاريخ (الأحدث)</option>
          <option value="date_asc">ترتيب حسب: التاريخ (الأقدم)</option>
          <option value="updated">ترتيب حسب: آخر تحديث</option>
          <option value="price">ترتيب حسب: السعر (الأعلى)</option>
          <option value="price_asc">ترتيب حسب: السعر (الأقل)</option>
        </select>
      </div>

      <div className="mb-6 flex flex-wrap gap-3 sm:gap-4 items-center">
        <span className="text-sm font-bold text-slate-700">تصفية سريعة:</span>

        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg p-1.5 px-3 shadow-sm focus-within:border-blue-400 transition-colors">
          <label className="text-sm font-medium text-slate-500">التصنيف:</label>
          <select
            className="w-32 outline-none bg-transparent font-bold text-slate-800 text-sm"
            value={vm.filterCategory}
            onChange={(e) => vm.setFilterCategory(e.target.value)}
          >
            <option value="">الكل</option>
            {vm.estimateCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg p-1.5 px-3 shadow-sm focus-within:border-blue-400 transition-colors">
          <label className="text-sm font-medium text-slate-500">المنتج:</label>
          <input
            type="text"
            list="desc-filters"
            placeholder="اختر للتصفية..."
            className="w-32 outline-none bg-transparent font-bold text-slate-800 text-sm"
            value={vm.filterDesc}
            onChange={(e) => vm.setFilterDesc(e.target.value)}
          />
          <datalist id="desc-filters">
            {vm.uniqueDescriptions.map((desc, i) => (
              <option key={i} value={desc} />
            ))}
          </datalist>
          {vm.filterDesc && (
            <button onClick={() => vm.setFilterDesc('')} className="text-slate-300 hover:text-red-500 p-0.5">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {[
          { key: 'length' as const, val: vm.filterLength, setVal: vm.setFilterLength },
          { key: 'width' as const, val: vm.filterWidth, setVal: vm.setFilterWidth },
          { key: 'height' as const, val: vm.filterHeight, setVal: vm.setFilterHeight },
        ]
          .map((dim) => ({ ...dim, field: productFields.find((f) => f.key === dim.key) }))
          // Quick numeric filters only make sense for enabled numeric spec fields.
          .filter((dim) => dim.field?.enabled && dim.field.type === 'number')
          .map((dim) => ({ ...dim, label: `${dim.field?.label}:` }))
          .map((dim) => (
          <div
            key={dim.label}
            className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg p-1.5 px-3 shadow-sm focus-within:border-blue-400 transition-colors"
          >
            <label className="text-sm font-medium text-slate-500">{dim.label}</label>
            <input
              type="number"
              className="w-16 outline-none bg-transparent text-center font-bold text-slate-800"
              value={dim.val}
              onChange={(e) => dim.setVal(e.target.value)}
            />
            {dim.val && (
              <button onClick={() => dim.setVal('')} className="text-slate-300 hover:text-red-500 p-0.5">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}

        {hasActiveFilters && (
          <button
            onClick={vm.clearAllFilters}
            className="px-4 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center gap-2 font-bold transition-colors shrink-0"
            title="تفريغ التصفية والترتيب"
          >
            <FilterX className="w-4 h-4" /> تصفية البحث
          </button>
        )}
      </div>

      {vm.viewMode === 'cards' ? (
        <EstimatesCardsGrid
          estimates={vm.paginatedEstimates}
          estimateCategories={vm.estimateCategories}
          canPrint={canPrint}
          canEdit={canEdit}
          canDelete={canDelete}
          onAddToCart={vm.addToCart}
          onPrint={(est) => vm.setPrintData({ type: 'ESTIMATE', data: est })}
          onEdit={(est) => void vm.handleEditEstimate(est)}
          onDelete={(est) => void vm.handleDeleteEstimate(est)}
          onOpenAttachments={(est) => void vm.handleOpenAttachments(est)}
          onEditDenied={() => vm.toast.error('ليس لديك صلاحية للتعديل')}
        />
      ) : (
        <EstimatesTable
          estimates={vm.paginatedEstimates}
          estimateCategories={vm.estimateCategories}
          sortBy={vm.sortBy}
          onChangeSort={vm.setSortBy}
          canPrint={canPrint}
          canEdit={canEdit}
          canDelete={canDelete}
          onAddToCart={vm.addToCart}
          onPrint={(est) => vm.setPrintData({ type: 'ESTIMATE', data: est })}
          onEdit={(est) => void vm.handleEditEstimate(est)}
          onDelete={(est) => void vm.handleDeleteEstimate(est)}
          onOpenAttachments={(est) => void vm.handleOpenAttachments(est)}
          onEditDenied={() => vm.toast.error('ليس لديك صلاحية للتعديل')}
        />
      )}

      {vm.filteredEstimates.length > 0 && (
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 bg-white border border-slate-200 rounded-xl p-4 mb-8 shadow-sm">
          <span className="text-sm text-slate-500 font-medium tabular-nums">
            عرض {(vm.currentPage - 1) * vm.rowsPerPage + 1} إلى{' '}
            {Math.min(vm.currentPage * vm.rowsPerPage, vm.filteredEstimates.length)} من{' '}
            {vm.filteredEstimates.length} تقدير
          </span>
          {vm.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                onClick={() => {
                  vm.setCurrentPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                disabled={vm.currentPage === 1}
                className="px-3 py-1.5 min-h-[38px] rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-bold transition-all shadow-sm flex items-center gap-1"
              >
                <ChevronRight className="w-4 h-4" /> السابق
              </button>
              <div className="flex items-center gap-1 px-1">
                {Array.from({ length: vm.totalPages }, (_, i) => i + 1)
                  .filter(
                    (page) =>
                      vm.totalPages <= 7 ||
                      page === 1 ||
                      page === vm.totalPages ||
                      Math.abs(page - vm.currentPage) <= 1,
                  )
                  .reduce<(number | string)[]>((acc, page, idx, arr) => {
                    if (idx > 0 && page - arr[idx - 1] > 1) acc.push('...');
                    acc.push(page);
                    return acc;
                  }, [])
                  .map((item, idx) =>
                    item === '...' ? (
                      <span key={`ellipsis-${idx}`} className="px-2 text-slate-400 font-bold">
                        ...
                      </span>
                    ) : (
                      <button
                        key={item}
                        onClick={() => {
                          vm.setCurrentPage(item as number);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`min-w-[34px] h-[34px] text-xs font-bold tabular-nums rounded-lg border transition-all ${
                          item === vm.currentPage
                            ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {item}
                      </button>
                    ),
                  )}
              </div>
              <button
                onClick={() => {
                  vm.setCurrentPage((p) => Math.min(vm.totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                disabled={vm.currentPage === vm.totalPages}
                className="px-3 py-1.5 min-h-[38px] rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-bold transition-all shadow-sm flex items-center gap-1"
              >
                التالي <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      <EstimateCartBar
        cart={vm.cart}
        setCart={vm.setCart}
        proformaCustomer={vm.proformaCustomer}
        setProformaCustomer={vm.setProformaCustomer}
        canCreateWorkOrder={vm.hasPermission('workOrders', 'create')}
        canCreateInvoice={vm.hasPermission('invoices', 'create')}
        onCreateWorkOrder={vm.handleCreateWorkOrder}
        onCreateProforma={vm.handleCreateProforma}
      />

      <EstimateAttachmentsModal
        estimate={vm.viewingAttachmentsFor}
        activeIndex={vm.activeAttachmentIndex}
        setActiveIndex={vm.setActiveAttachmentIndex}
        isLoading={vm.isLoadingAttachments}
        onClose={() => {
          vm.setViewingAttachmentsFor(null);
          vm.setActiveAttachmentIndex(0);
        }}
      />
    </PageContainer>
  );
};
