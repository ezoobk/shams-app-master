import React from 'react';
import {
  Printer,
  Trash2,
  Image as ImageIcon,
  CheckCheck,
} from 'lucide-react';
import type { WorkOrder } from '../../../types';
import type { FlattenedWorkOrderItem } from '../types';
import { formatCurrency } from '../../../utils/formatters';
import { getItemCost, getItemCompletionDurationText } from '../utils/workOrderHelpers';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';

export interface WorkOrdersTableRowProps {
  item: FlattenedWorkOrderItem;
  isSameWoAsPrev: boolean;
  isSelected: boolean;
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

export const WorkOrdersTableRow: React.FC<WorkOrdersTableRowProps> = ({
  item,
  isSameWoAsPrev,
  isSelected,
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
  return (
    <tr
      className={`border-b border-slate-100 hover:bg-slate-50 transition-colors ${
        isSelected ? 'bg-indigo-50/50' : ''
      }`}
    >
      <td className="p-4 text-center">
        <input
          type="checkbox"
          className="w-4 h-4 cursor-pointer"
          checked={isSelected}
          onChange={() => onSelectForInvoice(item.serialNumber)}
        />
      </td>
      <td className="p-4">
        {!isSameWoAsPrev ? (
          <div className="flex flex-col gap-2">
            <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded inline-block whitespace-nowrap">
              {item._woId}
            </span>
            {item._woDate && (
              <span className="text-xs text-slate-500 font-mono">
                {new Date(item._woDate).toLocaleDateString('en-GB')}
              </span>
            )}
            <div className="flex gap-1">
              {hasPrintPermission && (
                <button
                  onClick={() => onPrintWorkOrder(item._wo)}
                  className="bg-slate-100 text-slate-600 p-1 rounded hover:bg-slate-200 cursor-pointer"
                  title="طباعة للتصنيع"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
              )}
              {hasDeletePermission && (
                <button
                  onClick={() => onDeleteWorkOrder(item._woId)}
                  className="bg-red-50 text-red-500 p-1 rounded hover:bg-red-100 cursor-pointer"
                  title="إلغاء الأمر"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <span className="font-mono text-xs text-slate-300 px-2 py-1 inline-block">
            ↑
          </span>
        )}
      </td>
      <td className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-slate-800">{item.desc}</div>
            <div className="text-xs text-slate-500 mt-1">
              <ProductSpecsInline item={item} valueClassName="" />
            </div>
            {item.notes && (
              <div className="text-xs text-slate-500 mt-1">ملاحظة: {item.notes}</div>
            )}
            {item._techInvoices && item._techInvoices.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {item._techInvoices.map((ti, i) => (
                  <span
                    key={i}
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                    title={`فاتورة إنتاجية ${ti.id} - الفني: ${ti.technicianName}`}
                  >
                    {ti.specialty}: {ti.technicianName}
                  </span>
                ))}
              </div>
            )}
          </div>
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
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/80 rounded-full text-xs font-bold transition-colors cursor-pointer shadow-xs shrink-0"
              title="عرض وتصفح الصور المرفقة"
            >
              <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {item.attachments.length}{' '}
                {item.attachments.length === 1 ? 'صورة' : 'صور'}
              </span>
            </button>
          )}
        </div>
      </td>
      <td className="p-4 text-center font-mono font-bold text-blue-600 bg-blue-50/30">
        {item.serialNumber}
      </td>
      <td className="p-4 text-center font-semibold text-slate-700 dir-ltr">
        {formatCurrency(getItemCost(item))}
      </td>
      <td className="p-4 text-center">
        <button
          type="button"
          onClick={() => onToggleStatus(item._woId, item.serialNumber)}
          className="inline-flex flex-col items-center group cursor-pointer"
          title="انقر لتعديل ومتابعة حالة أقسام التصنيع"
        >
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold transition-transform group-hover:scale-105 ${
              item._mfgStatus === 'جاهز'
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-100 text-amber-700'
            }`}
          >
            {item._mfgStatus}
          </span>
          {Array.isArray(item.sectionStatuses) && item.sectionStatuses.length > 0 && (
            <span className="text-[10px] text-slate-500 font-mono mt-0.5 group-hover:text-blue-600 font-bold">
              ({item.sectionStatuses.filter((s) => s.isCompleted).length}/
              {item.sectionStatuses.length} أقسام)
            </span>
          )}
          {(() => {
            const durationText = getItemCompletionDurationText(item);
            if (item._mfgStatus === 'جاهز' && durationText) {
              return (
                <span className="text-[10px] text-emerald-700 font-bold mt-0.5 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/80 whitespace-nowrap">
                  مدة الإنجاز: {durationText}
                </span>
              );
            }
            return null;
          })()}
        </button>
      </td>
      <td className="p-4 text-center">
        <div className="flex flex-col items-center gap-1.5">
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              item._saleStatus === 'مباع'
                ? 'bg-indigo-100 text-indigo-700'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {item._saleStatus}
          </span>
          {item._inv && (
            <div className="flex flex-col gap-0.5 items-center bg-slate-50 p-1 rounded border border-slate-100 w-full mt-1">
              <span
                className="text-[10px] text-slate-500 font-mono"
                title="رقم الفاتورة"
              >
                {item._inv.id}
              </span>
              <span
                className="text-[10px] text-slate-700 font-bold truncate w-24 text-center"
                title={item._inv.customerName}
              >
                {item._inv.customerName}
              </span>
            </div>
          )}
        </div>
      </td>
      <td className="p-4 text-center">
        <div className="flex flex-col items-center gap-1.5">
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              item._shippingStatus === 'منقولة'
                ? 'bg-blue-100 text-blue-700'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {item._shippingStatus}
          </span>
          {item._so && (
            <div className="mt-1 bg-slate-50 p-1.5 rounded border border-slate-200 w-full flex flex-col items-center gap-1 shadow-xs">
              <span
                className="text-[10px] text-slate-700 font-mono font-bold"
                title="رقم أمر النقل"
              >
                {item._so.id}
              </span>
              <div className="flex gap-1">
                <button
                  onClick={() => onPrintShippingOrder(item._so)}
                  className="text-[10px] text-blue-600 hover:text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded font-bold transition-colors cursor-pointer"
                  title="طباعة أمر النقل"
                >
                  طباعة
                </button>
                {hasEditPermission && (
                  <button
                    onClick={() => onCancelShippingForProduct(item)}
                    className="text-[10px] text-red-600 hover:text-red-800 bg-red-50 px-1.5 py-0.5 rounded font-bold transition-colors cursor-pointer"
                    title="إلغاء النقل وإرجاع المنتج للورشة"
                  >
                    إلغاء النقل
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </td>
      <td className="p-4 text-center">
        <div className="flex gap-2 justify-center">
          {hasChangeStatusPermission && (
            <button
              onClick={() => onToggleStatus(item._woId, item.serialNumber)}
              className="text-sm px-3 py-1.5 rounded bg-white border border-slate-300 hover:bg-slate-100 font-medium flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>تغيير الحالة</span>
            </button>
          )}
          <button
            onClick={() => onOpenMaterials(item)}
            className="text-sm px-3 py-1.5 rounded bg-blue-50 text-blue-600 hover:bg-blue-100 font-medium cursor-pointer"
          >
            المواد والتفاصيل
          </button>
        </div>
      </td>
    </tr>
  );
};
