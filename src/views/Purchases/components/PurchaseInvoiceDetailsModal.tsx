import { isLinkedLine } from '../../../config/materialDetails';
import { Badge } from '../../../components/ui/Badge';
import React from 'react';
import { ShoppingBag, Printer, User, Clock, CheckCircle2, Paperclip, FileText } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { isImageAttachment, resolveAttachmentSource } from '../../../api/storageApi';
import { formatCurrency, parseDateSafely } from '../../../utils/formatters';
import type { PurchaseInvoice } from '../../../types';

export interface PurchaseInvoiceDetailsModalProps {
  invoice: PurchaseInvoice | null;
  onClose: () => void;
  onPrint: (inv: PurchaseInvoice) => void;
  onOpenAttachment: (inv: PurchaseInvoice, idx: number) => void;
  hasPrintPermission: boolean;
  /** While the attachment lightbox is open on top, Escape belongs to it. */
  isAttachmentViewerOpen?: boolean;
}

export const PurchaseInvoiceDetailsModal: React.FC<PurchaseInvoiceDetailsModalProps> = ({
  invoice,
  onClose,
  onPrint,
  onOpenAttachment,
  hasPrintPermission,
  isAttachmentViewerOpen = false,
}) => {
  if (!invoice) return null;

  const isDraft = invoice.status === 'draft' || !invoice.items || invoice.items.length === 0;
  const attachments = invoice.attachments || [];

  return (
    <Modal
      isOpen
      onClose={() => {
        if (!isAttachmentViewerOpen) onClose();
      }}
      size="xl"
      title={
        <span className="flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          تفاصيل فاتورة المشتريات
        </span>
      }
      description={<bdi className="font-mono">{invoice.id}</bdi>}
      footer={
        <>
          {hasPrintPermission && (
            <Button variant="secondary" icon={Printer} onClick={() => onPrint(invoice)}>
              طباعة
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-surface-muted p-4 rounded-control text-sm">
          <div>
            <dt className="text-xs text-ink-muted mb-1">المورد</dt>
            <dd className="font-bold text-ink">{invoice.supplierName}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted mb-1">التاريخ</dt>
            <dd className="font-bold text-ink">{parseDateSafely(invoice.date).toLocaleDateString('ar-LY')}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted mb-1">فاتورة المورد</dt>
            <dd className="font-bold font-mono text-ink">{invoice.invoiceNumber || '-'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted mb-1">أنشئت بواسطة</dt>
            <dd className="font-bold text-ink flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              {invoice.createdBy || 'مدير النظام'}
            </dd>
          </div>
        </dl>

        {isDraft ? (
          <p className="bg-warning-soft text-warning-ink rounded-control p-3 flex items-center gap-2 text-sm font-medium">
            <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
            هذه الفاتورة مسودة تحتاج إكمال بنودها التفصيلية.
          </p>
        ) : (
          <p className="bg-success-soft text-success-ink rounded-control p-3 flex items-center gap-2 text-sm font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            فاتورة مكتملة تم إدراج بنودها ومراجعتها.
          </p>
        )}

        <section className="space-y-2">
          <h3 className="font-bold text-sm text-ink">قائمة الأصناف والبنود</h3>
          <div className="relative overflow-x-auto border border-border-subtle rounded-control">
            <table className="w-full min-w-[32rem] text-start text-sm">
              <thead className="bg-surface-muted text-ink-muted text-xs">
                <tr>
                  <th className="p-2.5 text-center w-10">#</th>
                  <th className="p-2.5 text-start">الصنف / المادة</th>
                  <th className="p-2.5 text-center">الكمية</th>
                  <th className="p-2.5 text-center">سعر الوحدة</th>
                  <th className="p-2.5 text-center">الإجمالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {invoice.items && invoice.items.length > 0 ? (
                  invoice.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="p-2.5 text-center text-ink-muted font-mono text-xs">{idx + 1}</td>
                      <td className="p-2.5 font-bold text-ink">
                        {it.itemName}
                        {isLinkedLine(it) && (
                          <Badge tone="neutral" className="ms-2">
                            مادة
                          </Badge>
                        )}
                      </td>
                      <td className="p-2.5 text-center text-ink">
                        {it.qty} {it.unit}
                      </td>
                      <td className="p-2.5 text-center font-mono tabular-nums">{formatCurrency(it.unitPrice)}</td>
                      <td className="p-2.5 text-center font-mono tabular-nums font-bold text-ink">
                        {formatCurrency(it.totalPrice)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-ink-muted text-xs">
                      لا توجد بنود مضافة (تم إرفاق صورة الفاتورة فقط)
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex justify-end">
          <dl className="w-full sm:w-72 bg-surface-muted p-4 rounded-control space-y-2 text-sm">
            <div className="flex justify-between items-center">
              <dt className="text-ink-muted">المجموع</dt>
              <dd className="font-bold font-mono tabular-nums">{formatCurrency(invoice.total)}</dd>
            </div>
            {invoice.discount > 0 && (
              <div className="flex justify-between items-center text-warning-ink">
                <dt>الخصم</dt>
                <dd className="font-bold font-mono tabular-nums" dir="ltr">
                  -{formatCurrency(invoice.discount)}
                </dd>
              </div>
            )}
            <div className="pt-2 border-t border-border-subtle flex justify-between items-center text-base">
              <dt className="font-bold text-ink">الصافي الإجمالي</dt>
              <dd className="font-bold text-brand-ink font-mono tabular-nums">{formatCurrency(invoice.netTotal)}</dd>
            </div>
          </dl>
        </div>

        {invoice.notes && (
          <section className="bg-surface-muted p-4 rounded-control text-sm">
            <h3 className="font-bold text-ink mb-1 text-xs">ملاحظات</h3>
            <p className="text-ink whitespace-pre-wrap">{invoice.notes}</p>
          </section>
        )}

        {attachments.length > 0 && (
          <section className="space-y-3">
            <h3 className="font-bold text-sm text-ink flex items-center gap-1.5">
              <Paperclip className="w-4 h-4 text-brand-ink" aria-hidden="true" />
              المرفقات ({attachments.length})
            </h3>
            <ul className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {attachments.map((att, attIdx) => {
                const resolvedSrc = resolveAttachmentSource(att);
                return (
                  <li key={attIdx}>
                    <button
                      type="button"
                      onClick={() => onOpenAttachment(invoice, attIdx)}
                      aria-label={`عرض ${att.name}`}
                      className="w-full border border-border-subtle rounded-control overflow-hidden hover:border-border-strong aspect-square flex flex-col items-center justify-center p-1 bg-surface-card transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary"
                    >
                      {isImageAttachment(att) && resolvedSrc ? (
                        <img
                          src={resolvedSrc}
                          crossOrigin="anonymous"
                          alt=""
                          className="w-full h-full object-cover rounded"
                        />
                      ) : (
                        <span className="flex flex-col items-center justify-center text-ink-muted">
                          <FileText className="w-8 h-8 text-brand-ink mb-1" aria-hidden="true" />
                          <span className="text-xs truncate max-w-[90px]">{att.name}</span>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  );
};
