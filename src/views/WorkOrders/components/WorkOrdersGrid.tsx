import React from 'react';
import {
  Printer,
  Trash2,
  Image as ImageIcon,
  CheckCheck,
  Wrench,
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
import { RefText } from '../../../components/ui/RefText';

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
  /** Given while stock is on: takes the product's materials out of it. */
  onIssueMaterials?: (item: FlattenedWorkOrderItem) => void;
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
  onIssueMaterials,
}) => {
  if (paginatedItems.length === 0) {
    return (
      <div className="p-10 text-center text-ink-muted bg-surface-card rounded-card border border-border-subtle shadow-card">
        لا توجد أوامر عمل تطابق البحث.
      </div>
    );
  }

  const label = 'block text-[11px] text-ink-muted mb-0.5';

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-4">
      {paginatedItems.map((item) => {
        const isSelected = selectedItemsForInvoice.includes(item.serialNumber);
        const durationText = getItemCompletionDurationText(item);
        const counts = isBatchLine(item) ? item._counts : undefined;
        return (
          <div
            key={item.serialNumber}
            className={`relative flex flex-col p-4 rounded-card shadow-card border transition-colors ${
              isSelected ? 'border-brand-primary ring-2 ring-brand-primary/40 bg-brand-soft/40' : 'border-border-subtle bg-surface-card'
            }`}
          >
            <div className="mb-3 border-b border-border-subtle pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <span className="font-mono text-xs font-semibold text-ink bg-surface-muted px-2 py-1 rounded-md shrink-0" dir="ltr">
                    {item._woId}
                  </span>
                  {item._woDate && (
                    <span className="text-xs text-ink-muted tabular-nums shrink-0">{new Date(item._woDate).toLocaleDateString('en-GB')}</span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.attachments && item.attachments.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenGallery(item.attachments || [], 0, `مرفقات أمر التصنيع: ${item.desc} (${item.serialNumber})`, item._woId)
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-info-soft text-info-ink hover:brightness-95 rounded-full text-[11px] font-semibold transition"
                      title="عرض وتصفح الصور المرفقة"
                    >
                      <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {item.attachments.length} {item.attachments.length === 1 ? 'صورة' : 'صور'}
                      </span>
                    </button>
                  )}
                  <input
                    type="checkbox"
                    className="w-5 h-5 cursor-pointer rounded accent-[var(--color-brand-primary)]"
                    checked={isSelected}
                    onChange={() => onSelectForInvoice(item.serialNumber)}
                    title="تحديد لإضافته للفاتورة"
                    aria-label={`تحديد المنتج ${item.serialNumber}`}
                  />
                </div>
              </div>
              <h3 className="font-bold text-base text-ink leading-tight whitespace-pre-line">{item.desc}</h3>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mb-4">
              <button
                type="button"
                onClick={() => onToggleStatus(item._woId, item.serialNumber)}
                className="rounded-full hover:brightness-95 transition"
                title="انقر لتعديل وتفصيل حالة الأقسام"
              >
                <Badge tone={item._mfgStatus === 'جاهز' ? 'success' : 'warning'} dot>
                  {counts ? `جاهز ${counts.readyQty} من ${counts.qty}` : item._mfgStatus}
                  {Array.isArray(item.sectionStatuses) && item.sectionStatuses.length > 0 && (
                    <span className="tabular-nums opacity-80">
                      ({item.sectionStatuses.filter((s) => s.isCompleted).length}/{item.sectionStatuses.length})
                    </span>
                  )}
                </Badge>
              </button>
              <Badge tone={item._saleStatus === 'مباع' || (counts && counts.soldQty > 0) ? 'brand' : 'neutral'}>
                {counts ? `مباع ${counts.soldQty} من ${counts.qty}` : item._saleStatus}
              </Badge>
              <Badge tone={item._shippingStatus === 'منقولة' || (counts && counts.shippedQty > 0) ? 'info' : 'neutral'}>
                {counts ? `منقول ${counts.shippedQty} من ${counts.qty}` : item._shippingStatus}
              </Badge>
              {item._mfgStatus === 'جاهز' && durationText && (
                <span className="basis-full text-[11px] text-success-ink">مدة الإنجاز: {durationText}</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm bg-surface-muted p-3 rounded-control mb-4 flex-1">
              <div>
                <span className={label}>{counts ? `رقم الدفعة (${counts.qty} قطعة)` : 'رقم التصنيع (SN)'}</span>
                <span className="font-mono font-semibold text-brand-ink text-sm">{item.serialNumber}</span>
              </div>
              <div>
                <span className={label}>{counts ? `تكلفة الدفعة (للقطعة ${formatCurrency(getItemCost(item))})` : 'سعر التكلفة'}</span>
                <span className="font-bold text-ink text-sm tabular-nums" dir="ltr">
                  {formatCurrency(getItemCost(item) * (counts?.qty ?? 1))}
                </span>
              </div>
              <div className="col-span-2">
                <span className={label}>المواصفات</span>
                <ProductSpecsInline
                  item={item}
                  className="text-ink text-sm"
                  valueClassName=""
                  fallback={<span className="text-ink-muted text-sm">—</span>}
                />
              </div>
              {item.notes && (
                <div className="col-span-2">
                  <span className={label}>ملاحظات</span>
                  <span className="text-ink text-sm whitespace-pre-line">{item.notes}</span>
                </div>
              )}

              {item._invs && item._invs.length > 0 && (
                <div className="col-span-2 pt-2 mt-1 border-t border-border-subtle">
                  <span className={label}>معلومات الفاتورة</span>
                  {item._invs.map((inv) => (
                    <div key={inv.id} className="text-xs font-semibold text-brand-ink">
                      <RefText value={inv.id} className="font-mono" /> — {inv.customerName}
                    </div>
                  ))}
                </div>
              )}
              {(item._sos ?? []).map((so) => (
                <div key={so.id} className="col-span-2 pt-2 mt-1 border-t border-border-subtle">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[11px] text-ink-muted">معلومات النقل</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => onPrintShippingOrder(so)}
                        className="text-[11px] text-brand-ink hover:underline font-semibold"
                      >
                        طباعة
                      </button>
                      {hasEditPermission && (
                        <button
                          type="button"
                          onClick={() => onCancelShippingForProduct({ ...item, _so: so })}
                          className="text-[11px] text-danger-ink hover:underline font-semibold"
                        >
                          إلغاء النقل
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-info-ink font-mono">
                    {so.id} - {so.driver?.name || 'سائق'} ({so.destination})
                  </div>
                </div>
              ))}
              {item._techInvoices && item._techInvoices.length > 0 && (
                <div className="col-span-2 pt-2 mt-1 border-t border-border-subtle">
                  <span className="text-[11px] text-ink-muted mb-1 flex items-center gap-1">
                    <Wrench className="w-3 h-3" aria-hidden="true" /> فواتير إنتاجية سابقة ({item._techInvoices.length}):
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {item._techInvoices.map((ti, i) => (
                      <Badge
                        key={i}
                        tone="info"
                        className="!text-[10px] !px-1.5 !py-0"
                        title={`فاتورة ${ti.id} - الفني: ${ti.technicianName}`}
                      >
                        {ti.specialty}: {ti.technicianName}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-border-subtle">
              <div className="flex flex-wrap gap-0.5">
                {hasPrintPermission && <IconButton icon={Printer} label="طباعة للتصنيع" size="sm" onClick={() => onPrintWorkOrder(item._wo)} />}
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
              <div className="flex flex-wrap gap-1.5">
                {hasChangeStatusPermission && (
                  <Button variant="secondary" size="sm" icon={CheckCheck} onClick={() => onToggleStatus(item._woId, item.serialNumber)}>
                    الحالة
                  </Button>
                )}
                {onIssueMaterials && (item.materials?.length ?? 0) > 0 && (
                  <Button variant="secondary" size="sm" icon={PackageMinus} onClick={() => onIssueMaterials(item)}>
                    صرف المواد
                  </Button>
                )}
                <Button variant="soft" size="sm" onClick={() => onOpenMaterials(item)}>
                  المواد
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
