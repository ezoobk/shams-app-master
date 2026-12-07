import React from 'react';
import { Search, FilterX, X } from 'lucide-react';
import { useProductFields } from '../../../hooks/useProductFields';
import { getPrimaryFieldLabel, type ProductFieldKey } from '../../../config/industryProfiles';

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

  return (
    <>
      <div className="flex flex-wrap gap-4 mb-6 bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
        <div className="relative flex-1 min-w-[250px]">
          <Search className="absolute right-3 top-2.5 text-slate-400 w-5 h-5" />
          <input
            type="text"
            placeholder={`بحث برقم التسلسل${primaryLabel ? `، ${primaryLabel}` : ''}، الفاتورة، العميل، أمر العمل، النقل، أو التاريخ...`}
            className="w-full pe-4 ps-10 py-2 bg-slate-50 border border-slate-200 rounded outline-none focus:border-blue-500"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <select
          className="border border-slate-200 rounded p-2 bg-slate-50 outline-none w-40 shrink-0"
          value={filterMfgStatus}
          onChange={(e) => onMfgStatusChange(e.target.value)}
        >
          <option value="الكل">حالة التصنيع (الكل)</option>
          <option value="قيد التصنيع">قيد التصنيع</option>
          <option value="جاهز">جاهز</option>
        </select>
        <select
          className="border border-slate-200 rounded p-2 bg-slate-50 outline-none w-40 shrink-0"
          value={filterSaleStatus}
          onChange={(e) => onSaleStatusChange(e.target.value)}
        >
          <option value="الكل">حالة البيع (الكل)</option>
          <option value="مباع">مباع / مفوتر</option>
          <option value="غير مباعة">غير مباعة</option>
        </select>
        <select
          className="border border-slate-200 rounded p-2 bg-slate-50 outline-none w-40 shrink-0"
          value={filterShipping}
          onChange={(e) => onShippingChange(e.target.value)}
        >
          <option value="الكل">حالة النقل (الكل)</option>
          <option value="منقولة">منقولة</option>
          <option value="غير منقولة">غير منقولة</option>
        </select>

        {/* Productivity filter */}
        <select
          className="border border-amber-200 rounded p-2 bg-amber-50/70 text-amber-900 font-bold outline-none w-48 shrink-0 text-xs"
          value={filterProductivity}
          onChange={(e) => {
            const val = e.target.value;
            onProductivityChange(val);
            if (
              (val === 'صرفت_في_مجال' || val === 'لم_تصرف_في_مجال') &&
              !filterProductivitySpecialty
            ) {
              onProductivitySpecialtyChange(
                availableProductivitySpecialties[0] || 'أعمال كهرباء'
              );
            }
          }}
        >
          <option value="الكل">فواتير الإنتاجية (الكل)</option>
          <option value="غير_مفوتر">لم تصرف له أي فاتورة</option>
          <option value="مفوتر">صُرفت له أي فاتورة</option>
          <option value="لم_تصرف_في_مجال">لم تصرف له فاتورة في مجال...</option>
          <option value="صرفت_في_مجال">صُرفت له فاتورة في مجال...</option>
        </select>

        {/* Secondary specialty filter */}
        {(filterProductivity === 'صرفت_في_مجال' ||
          filterProductivity === 'لم_تصرف_في_مجال') && (
          <select
            className="border border-amber-300 rounded p-2 bg-amber-100/60 text-amber-950 font-bold outline-none w-44 shrink-0 text-xs animate-in fade-in"
            value={filterProductivitySpecialty}
            onChange={(e) => onProductivitySpecialtyChange(e.target.value)}
            title="تحديد المجال المستهدف"
          >
            {availableProductivitySpecialties.map((spec) => (
              <option key={spec} value={spec}>
                {spec}
              </option>
            ))}
          </select>
        )}

        {isFiltered && (
          <button
            onClick={onClearFilters}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center gap-2 font-bold transition-colors shrink-0"
            title="تفريغ التصفية والترتيب"
          >
            <FilterX className="w-4 h-4" /> تصفية البحث
          </button>
        )}
      </div>

      {/* Quick Dimension Filters */}
      <div className="mb-6 flex flex-wrap gap-4 items-center">
        <span className="text-sm font-bold text-slate-700">تصفية سريعة:</span>

        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg p-1.5 px-3 shadow-sm focus-within:border-blue-400 transition-colors">
          <label className="text-sm font-medium text-slate-500">المنتج:</label>
          <input
            type="text"
            list="desc-filters-wo"
            placeholder="اختر للتصفية..."
            className="w-32 outline-none bg-transparent font-bold text-slate-800 text-sm"
            value={filterDesc}
            onChange={(e) => onDescChange(e.target.value)}
          />
          <datalist id="desc-filters-wo">
            {uniqueDescriptions.map((desc, i) => (
              <option key={i} value={desc} />
            ))}
          </datalist>
          {filterDesc && (
            <button
              onClick={() => onDescChange('')}
              className="text-slate-300 hover:text-red-500 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {numericFilterLabel('length') && (
        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg p-1.5 px-3 shadow-sm focus-within:border-blue-400 transition-colors">
          <label className="text-sm font-medium text-slate-500">{numericFilterLabel('length')}:</label>
          <input
            type="number"
            className="w-16 outline-none bg-transparent text-center font-bold text-slate-800"
            value={filterLength}
            onChange={(e) => onLengthChange(e.target.value)}
          />
          {filterLength && (
            <button
              onClick={() => onLengthChange('')}
              className="text-slate-300 hover:text-red-500 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        )}

        {numericFilterLabel('width') && (
        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg p-1.5 px-3 shadow-sm focus-within:border-blue-400 transition-colors">
          <label className="text-sm font-medium text-slate-500">{numericFilterLabel('width')}:</label>
          <input
            type="number"
            className="w-16 outline-none bg-transparent text-center font-bold text-slate-800"
            value={filterWidth}
            onChange={(e) => onWidthChange(e.target.value)}
          />
          {filterWidth && (
            <button
              onClick={() => onWidthChange('')}
              className="text-slate-300 hover:text-red-500 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        )}

        {numericFilterLabel('height') && (
        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg p-1.5 px-3 shadow-sm focus-within:border-blue-400 transition-colors">
          <label className="text-sm font-medium text-slate-500">{numericFilterLabel('height')}:</label>
          <input
            type="number"
            className="w-16 outline-none bg-transparent text-center font-bold text-slate-800"
            value={filterHeight}
            onChange={(e) => onHeightChange(e.target.value)}
          />
          {filterHeight && (
            <button
              onClick={() => onHeightChange('')}
              className="text-slate-300 hover:text-red-500 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        )}
      </div>
    </>
  );
};
