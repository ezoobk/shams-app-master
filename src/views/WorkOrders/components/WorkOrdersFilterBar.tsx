import React from 'react';
import { Search, FilterX, X } from 'lucide-react';
import { useProductFields } from '../../../hooks/useProductFields';
import { getPrimaryFieldLabel, type ProductFieldKey } from '../../../config/industryProfiles';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input, Select } from '../../../components/ui/Field';

export interface WorkOrdersFilterBarProps {
  searchTerm: string;
  filterMfgStatus: string;
  filterSaleStatus: string;
  filterShipping: string;
  filterProductivity: string;
  filterProductivitySpecialty: string;
  filterDesc: string;
  filterLength: string;
  filterWidth: string;
  filterHeight: string;
  availableProductivitySpecialties: string[];
  uniqueDescriptions: string[];
  onSearchChange: (val: string) => void;
  onMfgStatusChange: (val: string) => void;
  onSaleStatusChange: (val: string) => void;
  onShippingChange: (val: string) => void;
  onProductivityChange: (val: string) => void;
  onProductivitySpecialtyChange: (val: string) => void;
  onDescChange: (val: string) => void;
  onLengthChange: (val: string) => void;
  onWidthChange: (val: string) => void;
  onHeightChange: (val: string) => void;
  onClearFilters: () => void;
}

export const WorkOrdersFilterBar: React.FC<WorkOrdersFilterBarProps> = ({
  searchTerm,
  filterMfgStatus,
  filterSaleStatus,
  filterShipping,
  filterProductivity,
  filterProductivitySpecialty,
  filterDesc,
  filterLength,
  filterWidth,
  filterHeight,
  availableProductivitySpecialties,
  uniqueDescriptions,
  onSearchChange,
  onMfgStatusChange,
  onSaleStatusChange,
  onShippingChange,
  onProductivityChange,
  onProductivitySpecialtyChange,
  onDescChange,
  onLengthChange,
  onWidthChange,
  onHeightChange,
  onClearFilters,
}) => {
  const { fields } = useProductFields();
  const primaryLabel = getPrimaryFieldLabel(fields);
  // Quick numeric filters only make sense for enabled numeric spec fields.
  const numericFilterLabel = (key: ProductFieldKey): string => {
    const field = fields.find((f) => f.key === key);
    return field?.enabled && field.type === 'number' ? field.label : '';
  };
  const isFiltered = Boolean(
    searchTerm ||
      filterMfgStatus !== 'الكل' ||
      filterSaleStatus !== 'الكل' ||
      filterShipping !== 'الكل' ||
      filterProductivity !== 'الكل' ||
      filterDesc ||
      filterLength ||
      filterWidth ||
      filterHeight
  );

  const quickFilter = (label: string, control: React.ReactNode, value: string, onClear: () => void) => (
    <label className="flex items-center gap-2 h-10 bg-surface-card border border-border-subtle rounded-control px-3 focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-soft transition-colors">
      <span className="text-sm text-ink-muted whitespace-nowrap">{label}:</span>
      {control}
      {value && (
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
  const numericQuick = (key: ProductFieldKey, value: string, onChange: (v: string) => void) => {
    const label = numericFilterLabel(key);
    if (!label) return null;
    return quickFilter(
      label,
      <input type="number" className={`w-16 text-center tabular-nums ${quickInputClass}`} value={value} onChange={(e) => onChange(e.target.value)} />,
      value,
      () => onChange('')
    );
  };

  return (
    <>
      <Card className="mb-4 flex flex-wrap gap-3 items-center !p-3">
        <div className="relative flex-1 min-w-0 sm:min-w-[250px] w-full sm:w-auto">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted w-4 h-4 pointer-events-none" aria-hidden="true" />
          <Input
            type="search"
            aria-label="بحث في أوامر التصنيع"
            placeholder={`بحث برقم التسلسل${primaryLabel ? `، ${primaryLabel}` : ''}، الفاتورة، العميل، أمر العمل، النقل، أو التاريخ...`}
            className="ps-9"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <Select aria-label="حالة التصنيع" className="w-full sm:w-44 shrink-0" value={filterMfgStatus} onChange={(e) => onMfgStatusChange(e.target.value)}>
          <option value="الكل">حالة التصنيع (الكل)</option>
          <option value="قيد التصنيع">قيد التصنيع</option>
          <option value="جاهز">جاهز</option>
        </Select>
        <Select aria-label="حالة البيع" className="w-full sm:w-44 shrink-0" value={filterSaleStatus} onChange={(e) => onSaleStatusChange(e.target.value)}>
          <option value="الكل">حالة البيع (الكل)</option>
          <option value="مباع">مباع / مفوتر</option>
          <option value="غير مباعة">غير مباعة</option>
        </Select>
        <Select aria-label="حالة النقل" className="w-full sm:w-44 shrink-0" value={filterShipping} onChange={(e) => onShippingChange(e.target.value)}>
          <option value="الكل">حالة النقل (الكل)</option>
          <option value="منقولة">منقولة</option>
          <option value="غير منقولة">غير منقولة</option>
        </Select>

        <Select
          aria-label="فواتير الإنتاجية"
          className="w-full sm:w-52 shrink-0"
          value={filterProductivity}
          onChange={(e) => {
            const val = e.target.value;
            onProductivityChange(val);
            if ((val === 'صرفت_في_مجال' || val === 'لم_تصرف_في_مجال') && !filterProductivitySpecialty) {
              onProductivitySpecialtyChange(availableProductivitySpecialties[0] || 'أعمال كهرباء');
            }
          }}
        >
          <option value="الكل">فواتير الإنتاجية (الكل)</option>
          <option value="غير_مفوتر">لم تصرف له أي فاتورة</option>
          <option value="مفوتر">صُرفت له أي فاتورة</option>
          <option value="لم_تصرف_في_مجال">لم تصرف له فاتورة في مجال...</option>
          <option value="صرفت_في_مجال">صُرفت له فاتورة في مجال...</option>
        </Select>

        {(filterProductivity === 'صرفت_في_مجال' || filterProductivity === 'لم_تصرف_في_مجال') && (
          <Select
            aria-label="تحديد المجال المستهدف"
            title="تحديد المجال المستهدف"
            className="w-full sm:w-44 shrink-0"
            value={filterProductivitySpecialty}
            onChange={(e) => onProductivitySpecialtyChange(e.target.value)}
          >
            {availableProductivitySpecialties.map((spec) => (
              <option key={spec} value={spec}>
                {spec}
              </option>
            ))}
          </Select>
        )}

        {isFiltered && (
          <Button variant="ghost" icon={FilterX} onClick={onClearFilters} title="تفريغ التصفية والترتيب" className="shrink-0">
            مسح التصفية
          </Button>
        )}
      </Card>

      <div className="mb-5 flex flex-wrap gap-2 sm:gap-3 items-center">
        <span className="text-sm font-semibold text-ink">تصفية سريعة:</span>
        {quickFilter(
          'المنتج',
          <>
            <input
              type="text"
              list="desc-filters-wo"
              placeholder="اختر للتصفية..."
              className={`w-32 ${quickInputClass} placeholder:text-ink-muted/70`}
              value={filterDesc}
              onChange={(e) => onDescChange(e.target.value)}
            />
            <datalist id="desc-filters-wo">
              {uniqueDescriptions.map((desc, i) => (
                <option key={i} value={desc} />
              ))}
            </datalist>
          </>,
          filterDesc,
          () => onDescChange('')
        )}
        {numericQuick('length', filterLength, onLengthChange)}
        {numericQuick('width', filterWidth, onWidthChange)}
        {numericQuick('height', filterHeight, onHeightChange)}
      </div>
    </>
  );
};
