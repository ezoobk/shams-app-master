import React from 'react';
import {
  Printer,
  Trash2,
  Image as ImageIcon,
  CheckCheck,
  PackageMinus,
} from 'lucide-react';
import type { WorkOrder } from '../../../types';
import type { FlattenedWorkOrderItem } from '../types';
import { formatCurrency } from '../../../utils/formatters';
import { getItemCost, getItemCompletionDurationText } from '../utils/workOrderHelpers';
import { isBatchLine } from '../../../config/productionBatch';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';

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
  /** Given while stock is on: takes the product's materials out of it. */
  onIssueMaterials?: (item: FlattenedWorkOrderItem) => void;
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
  onIssueMaterials,
}) => {
  const durationText = getItemCompletionDurationText(item);
  const counts = isBatchLine(item) ? item._counts : undefined;
  return (
    <tr className={`transition-colors ${isSelected ? 'bg-brand-soft/60' : 'hover:bg-surface-muted/60'}`}>
      <td className="px-4 py-3 text-center">
        <input
          type="checkbox"
          aria-label={`تحديد المنتج ${item.serialNumber}`}
          className="w-4 h-4 cursor-pointer accent-[var(--color-brand-primary)]"
          checked={isSelected}
          onChange={() => onSelectForInvoice(item.serialNumber)}
        />
      </td>
      <td className="px-4 py-3">
        {!isSameWoAsPrev ? (
          <div className="flex flex-col gap-1.5 items-start">
            <span className="font-mono text-xs font-semibold text-ink bg-surface-muted px-2 py-1 rounded-md whitespace-nowrap" dir="ltr">
              {item._woId}
            </span>
            {item._woDate && (
              <span className="text-xs text-ink-muted tabular-nums">{new Date(item._woDate).toLocaleDateString('en-GB')}</span>
            )}
            <div className="flex gap-0.5">
              {hasPrintPermission && (
                <IconButton icon={Printer} label="طباعة للتصنيع" size="sm" onClick={() => onPrintWorkOrder(item._wo)} />
              )}
              {hasDeletePermission && (
                <IconButton
                  icon={Trash2}
                  label="إلغاء الأمر"
                  size="sm"
                  className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                  onClick={() => onDeleteWorkOrder(item._woId)}
                />
              )}
            </div>
          </div>
        ) : (
          <span className="text-xs text-ink-muted/40 px-2 py-1 inline-block" aria-label="نفس أمر التصنيع السابق">
            ↑
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-ink whitespace-pre-line">{item.desc}</div>
            <div className="text-xs text-ink-muted mt-1">
              <ProductSpecsInline item={item} valueClassName="" />
            </div>
            {item.notes && <div className="text-xs text-ink-muted mt-1 whitespace-pre-line">ملاحظة: {item.notes}</div>}
            {item._techInvoices && item._techInvoices.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {item._techInvoices.map((ti, i) => (
                  <Badge
                    key={i}
                    tone="info"
                    className="!text-[10px] !px-1.5 !py-0"
                    title={`فاتورة إنتاجية ${ti.id} - الفني: ${ti.technicianName}`}
                  >
                    {ti.specialty}: {ti.technicianName}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          {item.attachments && item.attachments.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onOpenGallery(item.attachments || [], 0, `مرفقات أمر التصنيع: ${item.desc} (${item.serialNumber})`, item._woId)
              }
              className="inline-flex items-center gap-1 px-2 py-0.5 bg-info-soft text-info-ink hover:brightness-95 rounded-full text-[11px] font-semibold transition shrink-0"
              title="عرض وتصفح الصور المرفقة"
            >
              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {item.attachments.length} {item.attachments.length === 1 ? 'صورة' : 'صور'}
              </span>
            </button>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-center font-mono font-semibold text-brand-ink whitespace-nowrap">
        <span dir="ltr">{item.serialNumber}</span>
        {counts && (
          <div className="mt-1 font-sans">
            <Badge tone="brand">دفعة: {counts.qty} قطعة</Badge>
          </div>
        )}
      </td>
      <td className="px-4 py-3 text-center font-semibold text-ink tabular-nums">
        <span dir="ltr">{formatCurrency(getItemCost(item) * (counts?.qty ?? 1))}</span>
        {counts && <div className="text-[11px] font-normal text-ink-muted">للقطعة {formatCurrency(getItemCost(item))}</div>}
      </td>
      <td className="px-4 py-3 text-center">
        <button
          type="button"
          onClick={() => onToggleStatus(item._woId, item.serialNumber)}
          className="inline-flex flex-col items-center gap-1 rounded-control p-1 hover:bg-surface-muted transition-colors"
          title="انقر لتعديل ومتابعة حالة أقسام التصنيع"
        >
          <Badge tone={item._mfgStatus === 'جاهز' ? 'success' : 'warning'} dot>
            {counts ? `جاهز ${counts.readyQty} من ${counts.qty}` : item._mfgStatus}
          </Badge>
          {Array.isArray(item.sectionStatuses) && item.sectionStatuses.length > 0 && (
            <span className="text-[11px] text-ink-muted tabular-nums">
              ({item.sectionStatuses.filter((s) => s.isCompleted).length}/{item.sectionStatuses.length} أقسام)
            </span>
          )}
          {item._mfgStatus === 'جاهز' && durationText && (
            <span className="text-[11px] text-success-ink whitespace-nowrap">مدة الإنجاز: {durationText}</span>
          )}
        </button>
      </td>
      <td className="px-4 py-3 text-center">
        <div className="flex flex-col items-center gap-1.5">
          <Badge tone={item._saleStatus === 'مباع' || (counts && counts.soldQty > 0) ? 'brand' : 'neutral'}>
            {counts ? `مباع ${counts.soldQty} من ${counts.qty}` : item._saleStatus}
          </Badge>
          {(item._invs ?? []).slice(0, 3).map((inv) => (
            <div key={inv.id} className="flex flex-col gap-0.5 items-center bg-surface-muted px-1.5 py-1 rounded-md w-full">
              <span className="text-[10px] text-ink-muted font-mono" title="رقم الفاتورة" dir="ltr">
                {inv.id}
              </span>
              <span className="text-[11px] text-ink font-semibold truncate w-24 text-center" title={inv.customerName}>
                {inv.customerName}
              </span>
            </div>
          ))}
          {(item._invs?.length ?? 0) > 3 && (
            <span className="text-[11px] text-ink-muted">و{item._invs!.length - 3} فواتير أخرى</span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-center">
        <div className="flex flex-col items-center gap-1.5">
          <Badge tone={item._shippingStatus === 'منقولة' || (counts && counts.shippedQty > 0) ? 'info' : 'neutral'}>
            {counts ? `منقول ${counts.shippedQty} من ${counts.qty}` : item._shippingStatus}
          </Badge>
          {(item._sos ?? []).map((so) => (
            <div key={so.id} className="bg-surface-muted px-1.5 py-1 rounded-md w-full flex flex-col items-center gap-1">
              <span className="text-[10px] text-ink font-mono font-semibold" title="رقم أمر النقل" dir="ltr">
                {so.id}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => onPrintShippingOrder(so)}
                  className="text-[11px] text-brand-ink hover:underline font-semibold"
                  title="طباعة أمر النقل"
                >
                  طباعة
                </button>
                {hasEditPermission && (
                  <button
                    type="button"
                    onClick={() => onCancelShippingForProduct({ ...item, _so: so })}
                    className="text-[11px] text-danger-ink hover:underline font-semibold"
                    title="إلغاء النقل وإرجاع المنتج للورشة"
                  >
                    إلغاء النقل
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </td>
      <td className="px-4 py-3 text-center">
        <div className={`flex gap-1.5 justify-center ${onIssueMaterials ? 'flex-wrap max-w-64 mx-auto' : ''}`}>
          {hasChangeStatusPermission && (
            <Button variant="secondary" size="sm" icon={CheckCheck} onClick={() => onToggleStatus(item._woId, item.serialNumber)}>
              تغيير الحالة
            </Button>
          )}
          {onIssueMaterials && (item.materials?.length ?? 0) > 0 && (
            <Button variant="secondary" size="sm" icon={PackageMinus} onClick={() => onIssueMaterials(item)}>
              صرف المواد
            </Button>
          )}
          <Button variant="soft" size="sm" onClick={() => onOpenMaterials(item)}>
            المواد والتفاصيل
          </Button>
        </div>
      </td>
    </tr>
  );
};
