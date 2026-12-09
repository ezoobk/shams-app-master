import React from 'react';
import {
  Building2,
  Clock,
  CheckCircle2,
  Calendar,
  User,
  AlertCircle,
  Paperclip,
  Eye,
  Printer,
  Edit,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatCurrency, parseDateSafely } from '../../../utils/formatters';
import { remainingAmount } from '../../../config/payments';
import { PaymentStatusBadge } from '../../../components/payments';
import type { PurchaseInvoice } from '../../../types';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { RefText } from '../../../components/ui/RefText';

export interface PurchasesCardsViewProps {
  invoices: PurchaseInvoice[];
  onViewDetails: (inv: PurchaseInvoice) => void;
  onPrint: (inv: PurchaseInvoice) => void;
  onEdit: (inv: PurchaseInvoice) => void;
  onDelete: (id: string) => void;
  onViewAttachments: (inv: PurchaseInvoice) => void;
  hasPrintPermission: boolean;
  hasEditPermission: boolean;
  hasDeletePermission: boolean;
  /** Opens the supplier-payments modal; omitted when the user lacks `payments:view`. */
  onPayments?: (inv: PurchaseInvoice) => void;
}

export const PurchasesCardsView: React.FC<PurchasesCardsViewProps> = ({
  invoices,
  onViewDetails,
  onPrint,
  onEdit,
  onDelete,
  onViewAttachments,
  hasPrintPermission,
  hasEditPermission,
  hasDeletePermission,
  onPayments,
}) => {
  if (invoices.length === 0) {
    return (
      <div className="bg-surface-card border border-border-subtle rounded-card shadow-card p-12 text-center text-ink-muted mb-4">
        لا توجد فواتير مشتريات مطابقة.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mb-4">
      {invoices.map((inv) => {
        const isDraft = inv.status === 'draft' || !inv.items || inv.items.length === 0;
        return (
          <div
            key={inv.id}
            className="bg-surface-card rounded-card border border-border-subtle shadow-card flex flex-col justify-between overflow-hidden"
          >
            <div className="p-4 sm:p-5">
              <div className="flex flex-wrap justify-between items-start gap-2 mb-3">
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-ink text-base flex items-center gap-1.5 leading-snug break-words">
                    <Building2 className="w-4 h-4 text-ink-muted flex-shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">{inv.supplierName}</span>
                  </h3>
                  <RefText value={inv.id} className="text-xs text-ink-muted font-mono tabular-nums mt-0.5 break-words" />
                </div>
                {isDraft ? (
                  <Badge tone="warning" className="whitespace-nowrap">
                    <Clock className="w-3 h-3" aria-hidden="true" /> مسودة تحتاج إكمال
                  </Badge>
                ) : (
                  <Badge tone="success" className="whitespace-nowrap">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> مكتملة
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-ink bg-surface-muted p-2.5 rounded-control mb-3">
                <div className="flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" aria-hidden="true" />
                  <span>{parseDateSafely(inv.date || inv.id).toLocaleDateString('ar-LY')}</span>
                </div>
                <div className="flex items-center gap-1 truncate" title={inv.createdBy || 'غير محدد'}>
                  <User className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" aria-hidden="true" />
                  <span className="font-semibold truncate">{inv.createdBy || 'مدير النظام'}</span>
                </div>
                {inv.invoiceNumber && (
                  <div className="col-span-2 flex items-center gap-1 pt-1.5 border-t border-border-subtle">
                    <span className="text-ink-muted">فاتورة المورد:</span>
                    <span className="font-mono font-semibold">{inv.invoiceNumber}</span>
                  </div>
                )}
              </div>

              <div className="mb-3 text-xs">
                {inv.items && inv.items.length > 0 ? (
                  <div>
                    <span className="font-semibold text-ink">الأصناف ({inv.items.length}): </span>
                    <span className="text-ink-muted line-clamp-2">
                      {inv.items.map((it) => `${it.itemName} (${it.qty} ${it.unit})`).join('، ')}
                    </span>
                  </div>
                ) : (
                  <div className="text-warning-ink bg-warning-soft p-2 rounded-control flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                    لم يتم إدراج بنود بعد (تم حفظ المرفق كمسودة)
                  </div>
                )}
              </div>

              {inv.notes && (
                <div className="text-xs text-ink-muted bg-surface-muted p-2 rounded-control mb-3 truncate" title={inv.notes}>
                  <span className="font-semibold text-ink">ملاحظة: </span>
                  {inv.notes}
                </div>
              )}

              <div className="flex justify-between items-end gap-2 pt-3 border-t border-border-subtle">
                <div>
                  <div className="text-[11px] text-ink-muted">الصافي الإجمالي</div>
                  <div className="text-lg font-bold text-ink tabular-nums" dir="ltr">
                    {formatCurrency(inv.netTotal)}
                  </div>
                  {!isDraft && (
                    <div className="flex items-center gap-1.5 mt-1">
                      <PaymentStatusBadge netTotal={inv.netTotal} paidAmount={inv.paidAmount} />
                      {remainingAmount(inv.netTotal, inv.paidAmount) > 0 && (inv.paidAmount ?? 0) > 0 && (
                        <span className="text-[11px] font-semibold text-danger-ink tabular-nums" dir="ltr">
                          {formatCurrency(remainingAmount(inv.netTotal, inv.paidAmount))}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {inv.attachments && inv.attachments.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onViewAttachments(inv)}
                    className="inline-flex items-center gap-1 bg-info-soft text-info-ink hover:brightness-95 px-2.5 py-1 rounded-full text-xs font-semibold transition"
                    title="عرض المرفقات"
                  >
                    <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{inv.attachments.length} مرفقات</span>
                  </button>
                ) : (
                  <span className="text-xs text-ink-muted/60">بدون مرفقات</span>
                )}
              </div>
            </div>

            <div className="bg-surface-muted/60 px-3 py-2.5 border-t border-border-subtle flex flex-wrap items-center justify-between gap-1.5">
              <Button variant="secondary" size="sm" icon={Eye} onClick={() => onViewDetails(inv)} className="flex-1 min-w-[100px]">
                تفاصيل
              </Button>
              <div className="flex gap-0.5">
                {onPayments && !isDraft && (
                  <IconButton
                    icon={Wallet}
                    label="سداد المورد"
                    size="sm"
                    className="text-success-ink hover:bg-success-soft hover:text-success-ink"
                    onClick={() => onPayments(inv)}
                  />
                )}
                {hasPrintPermission && <IconButton icon={Printer} label="طباعة" size="sm" onClick={() => onPrint(inv)} />}
                {hasEditPermission && <IconButton icon={Edit} label="تعديل الفاتورة" size="sm" onClick={() => onEdit(inv)} />}
                {hasDeletePermission && (
                  <IconButton
                    icon={Trash2}
                    label="حذف الفاتورة"
                    size="sm"
                    className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                    onClick={() => onDelete(inv.id)}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
