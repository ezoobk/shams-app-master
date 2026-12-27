import React from 'react';
import {
  ShoppingBag,
  Grid,
  List,
  Download,
  Plus,
  Wallet,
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
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';
import { Card, StatCard } from '../../../components/ui/Card';
import { Input, Select } from '../../../components/ui/Field';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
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

  const chip = (tone: BadgeTone, text: React.ReactNode, onClear: () => void, clearLabel: string) => (
    <Badge tone={tone} className="gap-1.5">
      {text}
      <button type="button" onClick={onClear} title={clearLabel} aria-label={clearLabel} className="rounded-full hover:text-danger-ink">
        <X className="w-3 h-3" aria-hidden="true" />
      </button>
    </Badge>
  );

  return (
    <>
      <PageHeader
        icon={ShoppingBag}
        title="فواتير المشتريات"
        subtitle="إدخال ومتابعة فواتير شراء المواد ومسودات الفواتير من الموردين"
        className="mb-5"
        actions={
          <>
            <div role="group" aria-label="طريقة العرض" className="flex items-center p-0.5 rounded-control bg-surface-muted">
              {(
                [
                  ['cards', Grid, 'عرض كبطاقات'],
                  ['table', List, 'عرض كجدول'],
                ] as const
              ).map(([mode, Icon, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={viewMode === mode}
                  aria-label={label}
                  title={label}
                  onClick={() => setViewMode(mode)}
                  className={`h-9 w-9 flex items-center justify-center rounded-[calc(var(--radius-control)-2px)] transition-colors ${
                    viewMode === mode ? 'bg-surface-card text-brand-primary shadow-card' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </button>
              ))}
            </div>
            <Button variant="secondary" icon={Download} onClick={onOpenExportModal} title="تصدير جدول المشتريات إلى Excel">
              تصدير Excel
            </Button>
            {hasCreatePermission && (
              <Button icon={Plus} data-guide="pur-new" onClick={onOpenNewInvoice}>
                فاتورة مشتريات جديدة
              </Button>
            )}
          </>
        }
      />

      <div data-guide="pur-stats" className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-5">
        <StatCard label="إجمالي المشتريات" value={<span dir="ltr">{formatCurrency(totalPurchasesSum)}</span>} icon={Wallet} />
        <StatCard label="عدد الفواتير" value={totalInvoicesCount} icon={FileText} />
        <StatCard
          label="مسودات تحتاج إكمال"
          value={draftInvoicesCount}
          icon={Clock}
          note={draftInvoicesCount > 0 ? (filterStatus === 'draft' ? 'عرض الكل' : 'عرض المسودات فقط') : undefined}
          onClick={draftInvoicesCount > 0 || filterStatus === 'draft' ? () => setFilterStatus(filterStatus === 'draft' ? '' : 'draft') : undefined}
          active={filterStatus === 'draft'}
        />
        <StatCard label="عدد الموردين" value={suppliers.length} icon={Building2} />
      </div>

      <Card data-guide="pur-filters" className="mb-5 !p-3 space-y-3">
        <div className="flex flex-col gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted w-4 h-4 pointer-events-none" aria-hidden="true" />
            <Input
              type="search"
              aria-label="بحث في فواتير المشتريات"
              placeholder="بحث بالمورد، رقم الفاتورة، اسم الصنف، أو المستخدم..."
              className="ps-9"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
            <Select
              aria-label="المورد"
              value={
                suppliers.find((s) => s.id === filterSupplier || s.name.toLowerCase() === filterSupplier.toLowerCase())?.id ||
                filterSupplier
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
            </Select>

            <Select aria-label="المستخدم" value={filterUser} onChange={(e) => setFilterUser(e.target.value)}>
              <option value="">جميع المستخدمين</option>
              {creatorUsersList.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Select>

            <Select aria-label="حالة الفاتورة" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as PurchasesFilterStatus)}>
              <option value="">جميع الحالات</option>
              <option value="completed">مكتملة</option>
              <option value="draft">مسودة تحتاج إكمال</option>
            </Select>

            <Select
              aria-label="حالة الدفع"
              title="حالة الدفع"
              value={filterPaymentStatus}
              onChange={(e) => setFilterPaymentStatus(e.target.value as PurchasesFilterPaymentStatus)}
            >
              <option value="">كل حالات الدفع</option>
              <option value="unpaid">{PAYMENT_STATUS_LABELS_AR.unpaid}</option>
              <option value="partial">{PAYMENT_STATUS_LABELS_AR.partial}</option>
              <option value="paid">{PAYMENT_STATUS_LABELS_AR.paid}</option>
            </Select>

            <Select aria-label="الترتيب" className="col-span-2 sm:col-span-1" value={sortBy} onChange={(e) => setSortBy(e.target.value as PurchasesSortBy)}>
              <option value="date">التاريخ (الأحدث)</option>
              <option value="date_asc">التاريخ (الأقدم)</option>
              <option value="total">المبلغ (الأعلى)</option>
              <option value="total_asc">المبلغ (الأقل)</option>
              <option value="user">المستخدم (أبجدياً)</option>
            </Select>
          </div>
        </div>

        {isFiltered && (
          <div className="flex items-center gap-2 pt-3 border-t border-border-subtle flex-wrap text-xs">
            <span className="text-ink-muted">التصفيات النشطة:</span>
            {filterSupplier &&
              chip(
                'brand',
                <>المورد: {suppliers.find((s) => s.id === filterSupplier)?.name || filterSupplier}</>,
                () => {
                  setFilterSupplier('');
                  onClearSupplierFilter?.();
                },
                'إلغاء تصفية المورد'
              )}
            {filterUser && chip('info', <>المستخدم: {filterUser}</>, () => setFilterUser(''), 'إلغاء تصفية المستخدم')}
            {filterStatus &&
              chip(
                'warning',
                <>الحالة: {filterStatus === 'draft' ? 'مسودة تحتاج إكمال' : 'مكتملة'}</>,
                () => setFilterStatus(''),
                'إلغاء تصفية الحالة'
              )}
            {filterPaymentStatus &&
              chip(
                'success',
                <>الدفع: {PAYMENT_STATUS_LABELS_AR[filterPaymentStatus]}</>,
                () => setFilterPaymentStatus(''),
                'إلغاء تصفية حالة الدفع'
              )}
            <Button variant="ghost" size="sm" icon={FilterX} onClick={clearAllFilters} className="ms-auto">
              إلغاء كل التصفيات
            </Button>
          </div>
        )}
      </Card>
    </>
  );
};
