import type React from 'react';
import { Calculator, FilterX, Grid, List, Plus, Search, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Field';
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
import { NO_TEMPLATE_FILTER } from './utils/estimatesViewHelpers';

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
      vm.filterTemplate ||
      vm.filterDesc ||
      vm.filterLength ||
      vm.filterWidth ||
      vm.filterHeight ||
      vm.sortBy !== 'date',
  );

  const quickFilter = (label: string, control: React.ReactNode, value: string, onClear?: () => void) => (
    <label
      key={label}
      className="flex items-center gap-2 h-10 bg-surface-card border border-border-subtle rounded-control px-3 focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-soft transition-colors"
    >
      <span className="text-sm text-ink-muted whitespace-nowrap">{label}:</span>
      {control}
      {value && onClear && (
        <button
          type="button"
          onClick={onClear}
          aria-label={`مسح ${label}`}
          title={`مسح ${label}`}
          className="text-ink-muted hover:text-danger-ink p-0.5 rounded-sm"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </label>
  );
  const quickInputClass = 'outline-none bg-transparent font-semibold text-ink text-sm';
  const goToPage = (page: number) => {
    vm.setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <PageContainer className="relative pb-40">
      <PageHeader
        icon={Calculator}
        title="التقديرات المتاحة"
        subtitle="تقديرات الكلفة الجاهزة للتسعير؛ أضفها للسلة لإصدار أوامر عمل أو فاتورة مبدئية"
        className="mb-5"
        actions={
          <>
            <div role="group" aria-label="طريقة العرض" className="flex items-center p-0.5 rounded-control bg-surface-muted">
              {(
                [
                  ['cards', Grid, 'عرض بطاقات'],
                  ['table', List, 'عرض كجدول'],
                ] as const
              ).map(([mode, Icon, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={vm.viewMode === mode}
                  aria-label={label}
                  title={label}
                  onClick={() => vm.setViewMode(mode)}
                  className={`h-9 w-9 flex items-center justify-center rounded-[calc(var(--radius-control)-2px)] transition-colors ${
                    vm.viewMode === mode ? 'bg-surface-card text-brand-primary shadow-card' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </button>
              ))}
            </div>
            {canCreate && (
              <Button
                icon={Plus}
                onClick={() => {
                  vm.setEditingEstimate(null);
                  setViewState('calculator');
                }}
              >
                تقدير جديد
              </Button>
            )}
          </>
        }
      />

      <Card className="mb-4 flex flex-col md:flex-row gap-3 !p-3">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted w-4 h-4 pointer-events-none" aria-hidden="true" />
          <Input
            type="search"
            aria-label="بحث في التقديرات"
            placeholder={`ابحث بالوصف${primaryLabel ? `، ${primaryLabel}` : ''}، أو الملاحظات...`}
            className="ps-9"
            value={vm.searchTerm}
            onChange={(e) => vm.setSearchTerm(e.target.value)}
          />
        </div>
        <Select aria-label="الترتيب" className="w-full md:w-60 shrink-0" value={vm.sortBy} onChange={(e) => vm.setSortBy(e.target.value)}>
          <option value="date">ترتيب حسب: التاريخ (الأحدث)</option>
          <option value="date_asc">ترتيب حسب: التاريخ (الأقدم)</option>
          <option value="updated">ترتيب حسب: آخر تحديث</option>
          <option value="price">ترتيب حسب: السعر (الأعلى)</option>
          <option value="price_asc">ترتيب حسب: السعر (الأقل)</option>
        </Select>
      </Card>

      <div className="mb-5 flex flex-wrap gap-2 sm:gap-3 items-center">
        <span className="text-sm font-semibold text-ink">تصفية سريعة:</span>

        {quickFilter(
          'التصنيف',
          <select
            className={`w-32 ${quickInputClass}`}
            value={vm.filterCategory}
            onChange={(e) => vm.setFilterCategory(e.target.value)}
          >
            <option value="">الكل</option>
            {vm.estimateCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>,
          vm.filterCategory
        )}

        {(vm.workTemplates.length > 0 || vm.filterTemplate) &&
          quickFilter(
            'القالب',
            <select
              className={`w-32 ${quickInputClass}`}
              value={vm.filterTemplate}
              onChange={(e) => vm.setFilterTemplate(e.target.value)}
            >
              <option value="">الكل</option>
              <option value={NO_TEMPLATE_FILTER}>بدون قالب</option>
              {vm.workTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>,
            vm.filterTemplate
          )}

        {quickFilter(
          'المنتج',
          <>
            <input
              type="text"
              list="desc-filters"
              placeholder="اختر للتصفية..."
              className={`w-32 ${quickInputClass} placeholder:text-ink-muted/70`}
              value={vm.filterDesc}
              onChange={(e) => vm.setFilterDesc(e.target.value)}
            />
            <datalist id="desc-filters">
              {vm.uniqueDescriptions.map((desc, i) => (
                <option key={i} value={desc} />
              ))}
            </datalist>
          </>,
          vm.filterDesc,
          () => vm.setFilterDesc('')
        )}

        {[
          { key: 'length' as const, val: vm.filterLength, setVal: vm.setFilterLength },
          { key: 'width' as const, val: vm.filterWidth, setVal: vm.setFilterWidth },
          { key: 'height' as const, val: vm.filterHeight, setVal: vm.setFilterHeight },
        ]
          .map((dim) => ({ ...dim, field: productFields.find((f) => f.key === dim.key) }))
          // Quick numeric filters only make sense for enabled numeric spec fields.
          .filter((dim) => dim.field?.enabled && dim.field.type === 'number')
          .map((dim) =>
            quickFilter(
              dim.field?.label ?? dim.key,
              <input
                type="number"
                className={`w-16 text-center tabular-nums ${quickInputClass}`}
                value={dim.val}
                onChange={(e) => dim.setVal(e.target.value)}
              />,
              dim.val,
              () => dim.setVal('')
            )
          )}

        {hasActiveFilters && (
          <Button variant="ghost" icon={FilterX} onClick={vm.clearAllFilters} title="تفريغ التصفية والترتيب" className="shrink-0">
            مسح التصفية
          </Button>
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
        <div className="mt-4 mb-8 px-4 py-3 rounded-card border border-border-subtle bg-surface-card shadow-card flex flex-col sm:flex-row justify-between items-center gap-3">
          <span className="text-sm text-ink-muted tabular-nums">
            عرض {(vm.currentPage - 1) * vm.rowsPerPage + 1} إلى{' '}
            {Math.min(vm.currentPage * vm.rowsPerPage, vm.filteredEstimates.length)} من {vm.filteredEstimates.length} تقدير
          </span>
          <Pagination currentPage={vm.currentPage} totalPages={vm.totalPages} onPageChange={goToPage} />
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
