import React from 'react';
import { Edit, Paperclip, Printer, ShoppingCart, Trash2 } from 'lucide-react';
import type { Estimate, EstimateCategory } from '../../../types';
import { formatCurrency, parseDateSafely } from '../../../utils/formatters';
import { getEstimateDate } from '../utils/estimatesViewHelpers';

interface EstimatesCardsGridProps {
  estimates: Estimate[];
  estimateCategories: EstimateCategory[];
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

/** Mobile-first card grid displaying estimates, attachments, pricing, and touch-friendly action buttons. */
export const EstimatesCardsGrid: React.FC<EstimatesCardsGridProps> = ({
  estimates,
  estimateCategories,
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
  if (estimates.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-slate-400 mb-8 font-medium">
        لا توجد تقديرات متاحة.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-8">
      {estimates.map((est) => (
        <div
          key={est.id}
          onDoubleClick={() => {
            if (!canEdit) {
              onEditDenied();
              return;
            }
            onEdit(est);
          }}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm hover:shadow-md transition-shadow cursor-pointer flex flex-col justify-between"
        >
          <div>
            <div className="flex flex-wrap justify-between items-start gap-2 mb-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-base sm:text-lg text-slate-800 break-words">{est.desc}</h3>
                <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                  <span className="text-slate-400">التاريخ:</span>
                  <span className="font-semibold text-slate-700 tabular-nums">
                    {getEstimateDate(est).toLocaleDateString('ar-LY', {
                      year: 'numeric',
                      month: 'numeric',
                      day: 'numeric',
                    })}
                  </span>
                  {est.lastUpdated && est.date && est.lastUpdated !== est.date && (
                    <span className="text-[11px] text-slate-400 font-normal tabular-nums">
                      (تحديث: {parseDateSafely(est.lastUpdated).toLocaleDateString('ar-LY')})
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 shrink-0" onDoubleClick={(e) => e.stopPropagation()}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddToCart(est);
                  }}
                  className="text-emerald-600 hover:text-emerald-700 min-h-[38px] min-w-[38px] flex items-center justify-center bg-emerald-50 rounded-lg hover:bg-emerald-100"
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
                    className="text-slate-500 hover:text-indigo-600 min-h-[38px] min-w-[38px] flex items-center justify-center bg-slate-50 rounded-lg hover:bg-indigo-50"
                    title="طباعة وعرض سريع"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                )}
                {canEdit && (
                  <button
                    onClick={() => onEdit(est)}
                    className="text-slate-500 hover:text-blue-600 min-h-[38px] min-w-[38px] flex items-center justify-center bg-slate-50 rounded-lg hover:bg-blue-50"
                    title="تعديل"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                )}
                {canDelete && (
                  <button
                    onClick={() => onDelete(est)}
                    className="text-slate-500 hover:text-red-500 min-h-[38px] min-w-[38px] flex items-center justify-center bg-slate-50 rounded-lg hover:bg-red-50"
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="text-sm text-slate-500 mb-4 grid grid-cols-2 gap-y-2 gap-x-2">
              <div className="col-span-2">
                التصنيف:{' '}
                <span className="font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                  {estimateCategories.find((c) => c.id === est.categoryId)?.name || 'غير مصنف'}
                </span>
              </div>
              <div className="min-w-0">
                الشاصية: <span className="font-semibold text-slate-700 break-words">{est.chassis}</span>
              </div>
              <div className="tabular-nums">
                الأبعاد:{' '}
                <span className="font-semibold text-slate-700 dir-ltr inline-block">
                  {est.length}x{est.width}x{est.height}m
                </span>
              </div>
              <div className="col-span-2">
                المرفقات:
                {est.attachments && est.attachments.length > 0 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenAttachments(est);
                    }}
                    className="inline-flex items-center gap-1 text-blue-600 bg-blue-50 px-2.5 py-1 rounded cursor-pointer hover:bg-blue-100 transition-colors ms-1"
                  >
                    <Paperclip className="w-3 h-3" />
                    <span className="font-bold text-xs tabular-nums">{est.attachments.length}</span>
                  </button>
                ) : (
                  <span className="text-slate-400 text-xs ms-1">لا يوجد</span>
                )}
              </div>
              {est.notes && (
                <div className="col-span-2 bg-yellow-50 p-2 rounded text-yellow-800 text-xs mt-2 border border-yellow-200 break-words">
                  ملاحظات: {est.notes}
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="bg-slate-50 p-3 rounded-lg mb-4 flex justify-between items-center border border-slate-100">
              <div className="text-xs text-slate-500">سعر البيع المقترح</div>
              <div className="font-bold text-blue-600 text-lg tabular-nums dir-ltr">
                {formatCurrency(est.sellPrice)}
              </div>
            </div>
            <button
              onClick={() => onAddToCart(est)}
              className="w-full min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium py-2.5 rounded-lg flex items-center justify-center gap-2"
            >
              <ShoppingCart className="w-4 h-4" /> إضافة للسلة
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
