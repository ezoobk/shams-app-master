import React from 'react';
import {
  Printer,
  Trash2,
  Image as ImageIcon,
  CheckCheck,
  Wrench,
} from 'lucide-react';
import type { WorkOrder } from '../../../types';
import type { FlattenedWorkOrderItem } from '../types';
import { formatCurrency } from '../../../utils/formatters';
import { getItemCost, getItemCompletionDurationText } from '../utils/workOrderHelpers';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';

export interface WorkOrdersGridProps {
  paginatedItems: FlattenedWorkOrderItem[];
  selectedItemsForInvoice: string[];
  hasPrintPermission: boolean;
  hasDeletePermission: boolean;
  hasChangeStatusPermission: boolean;
  hasEditPermission: boolean;
  onSelectForInvoice: (serialNumber: string) => void;
  onPrintWorkOrder: (wo: WorkOrder) => void;
  onDeleteWorkOrder: (woId: string) => void;
  onToggleStatus: (woId: string, serialNumber: string) => void;
  onOpenGallery: (
    attachments: Array<{ name?: string; type?: string; data?: string; hasData?: boolean }>,
    index: number,
    title: string,
    woId?: string
  ) => void;
  onCancelShippingForProduct: (item: FlattenedWorkOrderItem) => void;
  onPrintShippingOrder: (data: unknown) => void;
  onOpenMaterials: (item: FlattenedWorkOrderItem) => void;
}

export const WorkOrdersGrid: React.FC<WorkOrdersGridProps> = ({
  paginatedItems,
  selectedItemsForInvoice,
  hasPrintPermission,
  hasDeletePermission,
  hasChangeStatusPermission,
  hasEditPermission,
  onSelectForInvoice,
  onPrintWorkOrder,
  onDeleteWorkOrder,
  onToggleStatus,
  onOpenGallery,
  onCancelShippingForProduct,
  onPrintShippingOrder,
  onOpenMaterials,
}) => {
  if (paginatedItems.length === 0) {
    return (
      <div className="p-10 text-center text-slate-400 bg-white rounded-xl border border-slate-200">
        لا توجد أوامر عمل تطابق البحث.
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 bg-slate-50/50">
      {paginatedItems.map((item) => (
        <div
          key={item.serialNumber}
          className={`relative flex flex-col bg-white p-4 rounded-xl shadow-sm border transition-shadow hover:shadow-md ${
            selectedItemsForInvoice.includes(item.serialNumber)
              ? 'border-indigo-400 ring-2 ring-indigo-400 bg-indigo-50/30'
              : 'border-slate-200'
          }`}
        >
          <div className="mb-3 border-b border-slate-100 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded shrink-0">
                  {item._woId}
                </span>
                {item._woDate && (
                  <span className="text-xs text-slate-500 font-mono shrink-0">
                    {new Date(item._woDate).toLocaleDateString('en-GB')}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {item.attachments && item.attachments.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenGallery(
                        item.attachments || [],
                        0,
                        `مرفقات أمر التصنيع: ${item.desc} (${item.serialNumber})`,
                        item._woId
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 rounded-full text-xs font-bold transition-colors cursor-pointer shadow-xs"
                    title="عرض وتصفح الصور المرفقة"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      {item.attachments.length}{' '}
                      {item.attachments.length === 1 ? 'صورة' : 'صور'}
                    </span>
                  </button>
                )}
                <input
                  type="checkbox"
                  className="w-5 h-5 cursor-pointer accent-indigo-600 rounded"
                  checked={selectedItemsForInvoice.includes(item.serialNumber)}
                  onChange={() => onSelectForInvoice(item.serialNumber)}
                  title="تحديد لإضافته للفاتورة"
                />
              </div>
            </div>
            <h3 className="font-bold text-lg text-slate-800 leading-tight">{item.desc}</h3>
          </div>

          <div className="flex flex-wrap items-start gap-2 mb-4">
            <div className="flex flex-col items-start">
              <button
                type="button"
                onClick={() => onToggleStatus(item._woId, item.serialNumber)}
                className={`text-xs font-bold px-2.5 py-1 rounded-full border transition-transform hover:scale-105 cursor-pointer flex items-center gap-1 ${
                  item._mfgStatus === 'جاهز'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
                title="انقر لتعديل وتفصيل حالة الأقسام"
              >
                <span>{item._mfgStatus}</span>
                {Array.isArray(item.sectionStatuses) && item.sectionStatuses.length > 0 && (
                  <span className="text-[10px] font-mono text-slate-500 font-bold">
                    ({item.sectionStatuses.filter((s) => s.isCompleted).length}/
                    {item.sectionStatuses.length})
                  </span>
                )}
              </button>
              {(() => {
                const durationText = getItemCompletionDurationText(item);
                if (item._mfgStatus === 'جاهز' && durationText) {
                  return (
                    <span className="text-[10px] text-emerald-700 font-bold mt-1 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/80 whitespace-nowrap">
                      مدة الإنجاز: {durationText}
                    </span>
                  );
                }
                return null;
              })()}
            </div>
            <span
              className={`text-xs font-bold px-2 py-1 rounded-full border ${
                item._saleStatus === 'مباع'
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {item._saleStatus}
            </span>
            <span
              className={`text-xs font-bold px-2 py-1 rounded-full border ${
                item._shippingStatus === 'منقولة'
                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {item._shippingStatus}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm text-slate-600 bg-slate-50 p-3 rounded-lg mb-4 flex-1">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold mb-0.5">
                رقم التصنيع (SN)
              </span>
              <span className="font-mono font-bold text-slate-700 text-sm">
                {item.serialNumber}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold mb-0.5">
                سعر التكلفة
              </span>
              <span className="font-black text-slate-700 text-sm" dir="ltr">
                {formatCurrency(getItemCost(item))}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-slate-400 block text-[10px] uppercase font-bold mb-0.5">
                المواصفات
              </span>
              <ProductSpecsInline
                item={item}
                className="font-medium text-slate-700 text-sm"
                valueClassName=""
                fallback={<span className="font-medium text-slate-400 text-sm">—</span>}
              />
            </div>
            {item.notes && (
              <div className="col-span-2">
                <span className="text-slate-400 block text-[10px] uppercase font-bold mb-0.5">
                  ملاحظات
                </span>
                <span className="text-slate-700 text-sm">{item.notes}</span>
              </div>
            )}

            {item._inv && (
              <div className="col-span-2 pt-2 mt-1 border-t border-slate-200">
                <span className="text-slate-400 block text-[10px] uppercase font-bold mb-0.5">
                  معلومات الفاتورة
                </span>
                <div className="text-xs font-bold text-blue-700">
                  INV: {item._inv.id} - {item._inv.customerName}
                </div>
              </div>
            )}
            {item._so && (
              <div className="col-span-2 pt-2 mt-1 border-t border-slate-200">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    معلومات النقل
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onPrintShippingOrder(item._so)}
                      className="text-[10px] text-blue-600 hover:text-blue-800 bg-blue-50 px-2 py-0.5 rounded font-bold transition-colors cursor-pointer"
                    >
                      طباعة
                    </button>
                    {hasEditPermission && (
                      <button
                        onClick={() => onCancelShippingForProduct(item)}
                        className="text-[10px] text-red-600 hover:text-red-800 bg-red-50 px-2 py-0.5 rounded font-bold transition-colors cursor-pointer"
                      >
                        إلغاء النقل
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-xs font-bold text-purple-700 font-mono">
                  {item._so.id} - {item._so.driver?.name || 'سائق'} ({item._so.destination})
                </div>
              </div>
            )}
            {item._techInvoices && item._techInvoices.length > 0 && (
              <div className="col-span-2 pt-2 mt-1 border-t border-slate-200">
                <span className="text-amber-800 block text-[10px] uppercase font-bold mb-1 flex items-center gap-1">
                  <Wrench className="w-3 h-3 text-amber-600" /> فواتير إنتاجية سابقة (
                  {item._techInvoices.length}):
                </span>
                <div className="flex flex-wrap gap-1">
                  {item._techInvoices.map((ti, i) => (
                    <span
                      key={i}
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                      title={`فاتورة ${ti.id} - الفني: ${ti.technicianName}`}
                    >
                      {ti.specialty}: {ti.technicianName}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-slate-100">
            <div className="flex flex-wrap gap-1.5">
              {hasPrintPermission && (
                <button
                  onClick={() => onPrintWorkOrder(item._wo)}
                  className="bg-slate-100 text-slate-600 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                  title="طباعة للتصنيع"
                >
                  <Printer className="w-4 h-4" />
                </button>
              )}
              {hasDeletePermission && (
                <button
                  onClick={() => onDeleteWorkOrder(item._woId)}
                  className="bg-red-50 text-red-500 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
                  title="إلغاء الأمر"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {hasChangeStatusPermission && (
                <button
                  onClick={() => onToggleStatus(item._woId, item.serialNumber)}
                  className="text-xs px-3 py-1.5 min-h-[38px] rounded-lg bg-white border border-slate-300 hover:bg-slate-100 transition-colors font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-blue-600" />
                  <span>الحالة</span>
                </button>
              )}
              <button
                onClick={() => onOpenMaterials(item)}
                className="text-xs px-3 py-1.5 min-h-[38px] rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold transition-colors shadow-sm cursor-pointer"
              >
                المواد
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
