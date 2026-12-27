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
import { PageHeader } from '../../../components/ui/PageHeader';
import { SubTabNav, type SubTabItem } from '../../../components/ui/SubTabNav';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Input, Select } from '../../../components/ui/Field';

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

  const tabs: SubTabItem[] = [
    { id: 'general', label: 'السجل العام', icon: Database },
    { id: 'invoices', label: 'أرشيف الفواتير', icon: FileText },
    ...(shippingAllowed ? [{ id: 'shipping', label: 'أوامر النقل', icon: Truck }] : []),
    { id: 'letters', label: 'الرسائل والمخاطبات', icon: Mail },
  ];
  const canCreate = hasPermission('invoices', 'create');
  const showsDrivers = activeSubTab === 'shipping' && shippingView === 'drivers' && canViewDrivers;

  let actions: React.ReactNode = null;
  if (activeSubTab === 'invoices' && canCreate) {
    actions = (
      <>
        <Button variant="secondary" icon={Plus} onClick={() => handleCreateInvoice('مبدئية')} title="إنشاء فاتورة مبدئية جديدة">
          فاتورة مبدئية
        </Button>
        <Button icon={Plus} onClick={() => handleCreateInvoice('نهائية')} title="إنشاء فاتورة نهائية جديدة">
          فاتورة نهائية
        </Button>
      </>
    );
  } else if (activeSubTab === 'shipping' && shippingAllowed && shippingView === 'orders' && canCreate) {
    actions = (
      <Button icon={Plus} onClick={handleCreateShippingOrder} title="إنشاء أمر نقل جديد">
        أمر نقل
      </Button>
    );
  }

  return (
    <>
      <PageHeader
        icon={Archive}
        title="سجل الصادر"
        subtitle="الفواتير وأوامر النقل والمراسلات الصادرة في مكان واحد"
        actions={actions}
        className="mb-5"
      />

      <SubTabNav tabs={tabs} activeTab={activeSubTab} onChange={setActiveSubTab} ariaLabel="أقسام سجل الصادر" className="mb-4" />

      {activeSubTab === 'shipping' && shippingAllowed && canViewDrivers && (
        <div role="tablist" aria-label="عرض أوامر النقل" className="flex items-center gap-1 p-1 rounded-control bg-surface-muted w-fit mb-4">
          {(
            [
              ['orders', Truck, 'أوامر النقل'],
              ['drivers', IdCard, 'السائقون والمركبات'],
            ] as const
          ).map(([view, Icon, label]) => (
            <button
              key={view}
              type="button"
              role="tab"
              aria-selected={shippingView === view}
              onClick={() => setShippingView(view)}
              className={`h-9 px-3 rounded-[calc(var(--radius-control)-2px)] text-sm font-semibold flex items-center gap-2 transition-colors ${
                shippingView === view ? 'bg-surface-card text-ink shadow-card' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      )}

      {!showsDrivers && (
        <Card data-guide="inv-filters" className="mb-5 flex flex-wrap gap-3 items-center !p-3">
          {activeSubTab !== 'letters' && (
            <div role="group" aria-label="طريقة العرض" className="flex items-center p-0.5 rounded-control bg-surface-muted">
              {(
                [
                  ['table', List, 'عرض كجدول'],
                  ['cards', Grid, 'عرض كبطاقات'],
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
          )}

          <div className="relative flex-1 min-w-0 sm:min-w-[250px] w-full sm:w-auto">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted w-4 h-4 pointer-events-none" aria-hidden="true" />
            <Input
              type="search"
              aria-label="بحث في سجل الصادر"
              placeholder="بحث بالمرجع، العميل، السائق، الفني، التخصص، الوجهة أو الموضوع..."
              className="ps-9"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {activeSubTab === 'general' && (
            <Select
              aria-label="نوع السجل"
              className="w-full sm:w-52 shrink-0"
              value={generalCategoryFilter}
              onChange={(e) => setGeneralCategoryFilter(e.target.value)}
            >
              <option value="الكل">جميع السجلات (الكل)</option>
              <option value="invoices">فواتير المبيعات</option>
              <option value="tech_invoices">فواتير الإنتاجية للفنيين</option>
              <option value="shipping">أوامر النقل والتسليم</option>
              <option value="letters">الرسائل والمخاطبات</option>
            </Select>
          )}

          {activeSubTab === 'invoices' && (
            <>
              <Select
                aria-label="نوع الفاتورة"
                className="w-full sm:w-48 shrink-0"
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
              </Select>

              {(filterType === 'الكل' || filterType === 'نهائية') && (
                <Select
                  aria-label="حالة السداد"
                  className="w-full sm:w-44 shrink-0"
                  value={filterPaymentStatus}
                  onChange={(e) => setFilterPaymentStatus(e.target.value)}
                >
                  <option value="الكل">كل حالات السداد</option>
                  <option value="unpaid">{PAYMENT_STATUS_LABELS_AR.unpaid}</option>
                  <option value="partial">{PAYMENT_STATUS_LABELS_AR.partial}</option>
                  <option value="paid">{PAYMENT_STATUS_LABELS_AR.paid}</option>
                </Select>
              )}

              {filterType === 'إنتاجية' && (
                <>
                  <Select
                    aria-label="التخصص"
                    className="w-full sm:w-44 shrink-0"
                    value={filterSpecialty}
                    onChange={(e) => setFilterSpecialty(e.target.value)}
                  >
                    <option value="الكل">جميع التخصصات</option>
                    {availableSpecialties.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                  </Select>

                  <Select
                    aria-label="الفني"
                    className="w-full sm:w-44 shrink-0"
                    value={filterTechnician}
                    onChange={(e) => setFilterTechnician(e.target.value)}
                  >
                    <option value="الكل">جميع الفنيين</option>
                    {availableTechnicians.map((tech) => (
                      <option key={tech} value={tech}>
                        {tech}
                      </option>
                    ))}
                  </Select>
                </>
              )}
            </>
          )}

          {filterCustomer && (
            <Badge tone="brand" className="!text-sm !py-1.5 gap-1.5">
              العميل: {filterCustomer.name}
              <button
                type="button"
                onClick={() => setFilterCustomer(null)}
                title="إلغاء تصفية العميل"
                aria-label="إلغاء تصفية العميل"
                className="rounded-full hover:text-danger-ink"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </Badge>
          )}
          {isFiltered && (
            <Button variant="ghost" icon={FilterX} onClick={clearAllFilters} title="تفريغ التصفية والترتيب" className="shrink-0">
              مسح التصفية
            </Button>
          )}
        </Card>
      )}
    </>
  );
};
