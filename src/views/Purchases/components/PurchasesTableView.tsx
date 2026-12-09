import React from 'react';
import {
  Building2,
  User,
  Paperclip,
  Clock,
  Check,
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
import { IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { RefText } from '../../../components/ui/RefText';

export interface PurchasesTableViewProps {
  invoices: PurchaseInvoice[];
  currentPage: number;
  rowsPerPage: number;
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

export const PurchasesTableView: React.FC<PurchasesTableViewProps> = ({
  invoices,
  currentPage,
  rowsPerPage,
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
  return (
    <div className="bg-surface-card rounded-card border border-border-subtle shadow-card overflow-hidden mb-4">
      <div className="overflow-x-auto w-full">
        <table className="w-full text-start text-sm">
          <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle text-xs">
            <tr>
              <th scope="col" className="py-3 px-3 w-12 text-center font-semibold">#</th>
              <th scope="col" className="py-3 px-3 w-36 whitespace-nowrap text-start font-semibold">التاريخ / الإشاري</th>
              <th scope="col" className="py-3 px-4 min-w-[180px] text-start font-semibold">المورد</th>
              <th scope="col" className="py-3 px-3 w-32 text-center whitespace-nowrap font-semibold">فاتورة المورد</th>
              <th scope="col" className="py-3 px-3 w-28 text-center whitespace-nowrap font-semibold">الحالة</th>
              <th scope="col" className="py-3 px-4 min-w-[180px] max-w-sm text-start font-semibold">الأصناف والبنود</th>
              <th scope="col" className="py-3 px-4 w-36 text-center whitespace-nowrap font-semibold">المبلغ</th>
              <th scope="col" className="py-3 px-3 w-32 text-center whitespace-nowrap font-semibold">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {invoices.map((inv, idx) => {
              const isDraft = inv.status === 'draft' || !inv.items || inv.items.length === 0;
              const refCode = inv.id ? (inv.id.includes(' - ') ? inv.id.split(' - ')[0] : inv.id) : '-';
              return (
                <tr key={inv.id} className="hover:bg-surface-muted/60 transition-colors">
                  <td className="py-3 px-3 text-center text-ink-muted tabular-nums text-xs">{(currentPage - 1) * rowsPerPage + idx + 1}</td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="font-semibold text-ink text-xs tabular-nums">
                      {parseDateSafely(inv.date || inv.id).toLocaleDateString('ar-LY')}
                    </div>
                    <div className="text-[11px] text-ink-muted font-mono mt-0.5" title={inv.id}>
                      <RefText value={refCode} />
                    </div>
                  </td>

                  <td className="py-3 px-4">
                    <div className="font-semibold text-ink text-sm flex items-center gap-1.5 break-words whitespace-normal leading-snug">
                      <Building2 className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                      <span>{inv.supplierName}</span>
                    </div>
                    {inv.createdBy && (
                      <div className="text-[11px] text-ink-muted flex items-center gap-1 mt-1">
                        <User className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>بواسطة: {inv.createdBy}</span>
                      </div>
                    )}
                  </td>

                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {inv.invoiceNumber ? (
                        <span className="font-mono bg-surface-muted text-ink px-2 py-0.5 rounded-md text-xs font-semibold">{inv.invoiceNumber}</span>
                      ) : (
                        <span className="text-ink-muted/50 text-xs">—</span>
                      )}
                      {inv.attachments && inv.attachments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onViewAttachments(inv)}
                          className="inline-flex items-center gap-0.5 text-info-ink bg-info-soft hover:brightness-95 px-1.5 py-0.5 rounded-full text-[11px] font-semibold transition"
                          title={`عرض المرفقات (${inv.attachments.length})`}
                        >
                          <Paperclip className="w-3 h-3" aria-hidden="true" />
                          <span>{inv.attachments.length}</span>
                        </button>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    {isDraft ? (
                      <Badge tone="warning">
                        <Clock className="w-3 h-3" aria-hidden="true" /> مسودة
                      </Badge>
                    ) : (
                      <Badge tone="success">
                        <Check className="w-3 h-3" aria-hidden="true" /> مكتملة
                      </Badge>
                    )}
                    {!isDraft && (
                      <div className="mt-1">
                        <PaymentStatusBadge netTotal={inv.netTotal} paidAmount={inv.paidAmount} />
                      </div>
                    )}
                  </td>

                  <td className="py-3 px-4">
                    {inv.items && inv.items.length > 0 ? (
                      <div className="text-xs leading-relaxed">
                        <Badge tone="neutral" className="!text-[10px] !py-0 me-1.5 whitespace-nowrap">
                          {inv.items.length} {inv.items.length === 1 ? 'صنف' : 'أصناف'}
                        </Badge>
                        <span className="text-ink line-clamp-1" title={inv.items.map((it) => it.itemName).join('، ')}>
                          {inv.items.map((it) => it.itemName).join('، ')}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-warning-ink">مسودة بدون بنود</span>
                    )}
                  </td>

                  <td className="py-3 px-4 text-center whitespace-nowrap">
                    <div className="font-bold text-ink tabular-nums text-sm" dir="ltr">
                      {formatCurrency(inv.netTotal || inv.total || 0)}
                    </div>
                    {inv.total && inv.netTotal && inv.total !== inv.netTotal && (
                      <div className="text-[11px] text-ink-muted line-through tabular-nums" dir="ltr" title="الإجمالي قبل الخصم">
                        {formatCurrency(inv.total)}
                      </div>
                    )}
                    {!isDraft && remainingAmount(inv.netTotal, inv.paidAmount) > 0 && (inv.paidAmount ?? 0) > 0 && (
                      <div className="text-[11px] font-semibold text-danger-ink tabular-nums" title="المتبقي">
                        متبقٍ <span dir="ltr">{formatCurrency(remainingAmount(inv.netTotal, inv.paidAmount))}</span>
                      </div>
                    )}
                  </td>

                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    <div className="flex justify-center gap-0.5 items-center">
                      <IconButton icon={Eye} label="عرض التفاصيل" size="sm" onClick={() => onViewDetails(inv)} />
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
                  </td>
                </tr>
              );
            })}
            {invoices.length === 0 && (
              <tr>
                <td colSpan={8} className="p-10 text-center text-ink-muted">
                  لا توجد فواتير مشتريات مطابقة.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
