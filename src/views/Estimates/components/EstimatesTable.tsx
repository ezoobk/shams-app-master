import React from 'react';
import { ArrowDown, ArrowUp, Edit, Paperclip, Printer, ShoppingCart, Trash2 } from 'lucide-react';
import type { Estimate, EstimateCategory } from '../../../types';
import { formatCurrency, parseDateSafely } from '../../../utils/formatters';
import { getEstimateDate } from '../utils/estimatesViewHelpers';
import { useProductFields } from '../../../hooks/useProductFields';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';
import { getPrimaryFieldLabel } from '../../../config/industryProfiles';

interface EstimatesTableProps {
  estimates: Estimate[];
  estimateCategories: EstimateCategory[];
  sortBy: string;
  onChangeSort: (nextSort: string) => void;
  canPrint: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onAddToCart: (est: Estimate) => void;
  onPrint: (est: Estimate) => void;
  onEdit: (est: Estimate) => void;
  onDelete: (est: Estimate) => void;
  onOpenAttachments: (est: Estimate) => void;
  onEditDenied: () => void;
}

/** Sortable desktop table view for estimates with inline quick actions. */
export const EstimatesTable: React.FC<EstimatesTableProps> = ({
  estimates,
  estimateCategories,
  sortBy,
  onChangeSort,
  canPrint,
  canEdit,
  canDelete,
  onAddToCart,
  onPrint,
  onEdit,
  onDelete,
  onOpenAttachments,
  onEditDenied,
}) => {
  const { fields } = useProductFields();
  const primaryLabel = getPrimaryFieldLabel(fields);
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm mb-8">
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="p-4">المنتج / الوصف</th>
              <th className="p-4">التصنيف</th>
              {primaryLabel && <th className="p-4">{primaryLabel}</th>}
              <th
                className="p-4 text-center cursor-pointer select-none hover:text-blue-600 transition-colors"
                onClick={() => onChangeSort(sortBy === 'date' ? 'date_asc' : 'date')}
                title="ترتيب حسب التاريخ"
              >
                <div className="inline-flex items-center gap-1 justify-center">
                  <span>التاريخ</span>
                  {sortBy === 'date' && <ArrowDown className="w-3.5 h-3.5 text-blue-600" />}
                  {sortBy === 'date_asc' && <ArrowUp className="w-3.5 h-3.5 text-blue-600" />}
                </div>
              </th>
              <th className="p-4 text-center">المواصفات</th>
              <th className="p-4 text-center">المرفقات</th>
              <th className="p-4 text-center">التكلفة</th>
              <th className="p-4 text-center">الربح</th>
              <th
                className="p-4 text-center cursor-pointer select-none hover:text-blue-600 transition-colors"
                onClick={() => onChangeSort(sortBy === 'price' ? 'price_asc' : 'price')}
                title="ترتيب حسب سعر البيع"
              >
                <div className="inline-flex items-center gap-1 justify-center">
                  <span>سعر البيع</span>
                  {sortBy === 'price' && <ArrowDown className="w-3.5 h-3.5 text-blue-600" />}
                  {sortBy === 'price_asc' && <ArrowUp className="w-3.5 h-3.5 text-blue-600" />}
                </div>
              </th>
              <th className="p-4 text-center w-32">الإجراءات</th>
            </tr>
          </thead>
          <tbody>
            {estimates.map((est) => (
              <tr
                key={est.id}
                onDoubleClick={() => {
                  if (!canEdit) {
                    onEditDenied();
                    return;
                  }
                  onEdit(est);
                }}
                className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer"
              >
                <td className="p-4">
                  <div className="font-bold text-slate-800">{est.desc}</div>
                  {est.notes && (
                    <div className="text-xs text-slate-500 mt-1 max-w-[200px] truncate" title={est.notes}>
                      {est.notes}
                    </div>
                  )}
                </td>
                <td className="p-4">
                  <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full whitespace-nowrap">
                    {estimateCategories.find((c) => c.id === est.categoryId)?.name || 'غير مصنف'}
                  </span>
                </td>
                {primaryLabel && <td className="p-4 font-semibold text-slate-700">{est.chassis}</td>}
                <td className="p-4 text-center text-xs text-slate-600 font-medium whitespace-nowrap tabular-nums">
                  <div className="font-semibold text-slate-800">
                    {getEstimateDate(est).toLocaleDateString('ar-LY', {
                      year: 'numeric',
                      month: 'numeric',
                      day: 'numeric',
                    })}
                  </div>
                  {est.lastUpdated && est.date && est.lastUpdated !== est.date && (
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      تحديث: {parseDateSafely(est.lastUpdated).toLocaleDateString('ar-LY')}
                    </div>
                  )}
                </td>
                <td className="p-4 text-center text-xs text-slate-600 tabular-nums">
                  <ProductSpecsInline item={est} exclude={['chassis']} separator=" • " fallback="—" />
                </td>
                <td className="p-4 text-center">
                  {est.attachments && est.attachments.length > 0 ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenAttachments(est);
                      }}
                      className="flex items-center justify-center gap-1 mx-auto text-blue-600 bg-blue-50 px-2 py-1 rounded hover:bg-blue-100 transition-colors"
                      title="عرض المرفقات"
                    >
                      <Paperclip className="w-4 h-4" />
                      <span className="font-bold text-xs tabular-nums">{est.attachments.length}</span>
                    </button>
                  ) : (
                    <span className="text-slate-300">-</span>
                  )}
                </td>
                <td className="p-4 text-center font-semibold text-red-600 tabular-nums dir-ltr">
                  {formatCurrency(est.totalCost)}
                </td>
                <td className="p-4 text-center font-semibold text-emerald-600 tabular-nums dir-ltr">
                  {formatCurrency(est.sellPrice - est.totalCost)}
                </td>
                <td className="p-4 text-center font-bold text-blue-600 tabular-nums dir-ltr bg-blue-50/30">
                  {formatCurrency(est.sellPrice)}
                </td>
                <td className="p-4">
                  <div className="flex justify-center gap-2" onDoubleClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddToCart(est);
                      }}
                      className="text-emerald-600 bg-emerald-50 hover:bg-emerald-100 p-2 rounded"
                      title="إضافة للسلة"
                    >
                      <ShoppingCart className="w-4 h-4" />
                    </button>
                    {canPrint && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onPrint(est);
                        }}
                        className="text-slate-400 bg-white border shadow-sm hover:text-indigo-600 p-2 rounded hover:bg-indigo-50"
                        title="طباعة وعرض سريع"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    )}
                    {canEdit && (
                      <button
                        onClick={() => onEdit(est)}
                        className="text-slate-400 bg-white border shadow-sm hover:text-blue-600 p-2 rounded hover:bg-blue-50"
                        title="تعديل"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => onDelete(est)}
                        className="text-slate-400 bg-white border shadow-sm hover:text-red-500 p-2 rounded hover:bg-red-50"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {estimates.length === 0 && (
              <tr>
                <td colSpan={10} className="p-8 text-center text-slate-400 font-medium">
                  لا توجد تقديرات متاحة.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
