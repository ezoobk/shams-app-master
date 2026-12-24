import React from 'react';
import { Copy, Edit, Paperclip, Printer, ShoppingCart, Trash2 } from 'lucide-react';
import type { Estimate, EstimateCategory } from '../../../types';
import { formatCurrency, parseDateSafely } from '../../../utils/formatters';
import { getEstimateDate } from '../utils/estimatesViewHelpers';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';

interface EstimatesCardsGridProps {
  estimates: Estimate[];
  estimateCategories: EstimateCategory[];
  canPrint: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onAddToCart: (est: Estimate) => void;
  onPrint: (est: Estimate) => void;
  onEdit: (est: Estimate) => void;
  /** Shown when the user may create estimates: a new estimate copied from this one. */
  onCopy?: (est: Estimate) => void;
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
  onCopy,
  onDelete,
  onOpenAttachments,
  onEditDenied,
}) => {
  if (estimates.length === 0) {
    return (
      <div className="bg-surface-card border border-border-subtle rounded-card shadow-card p-12 text-center text-ink-muted mb-4">
        لا توجد تقديرات متاحة.
      </div>
    );
  }

  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 mb-4">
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
          className="bg-surface-card border border-border-subtle rounded-card p-4 sm:p-5 shadow-card hover:border-border-strong transition-colors cursor-pointer flex flex-col justify-between"
        >
          <div>
            <div className="flex flex-wrap justify-between items-start gap-2 mb-3">
              <div className="min-w-0 grow basis-40">
                <h3 className="font-bold text-base text-ink break-words whitespace-pre-line">{est.desc}</h3>
                <div className="text-xs text-ink-muted mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
                  <span>
                    {getEstimateDate(est).toLocaleDateString('ar-LY', { year: 'numeric', month: 'numeric', day: 'numeric' })}
                  </span>
                  {est.lastUpdated && est.date && est.lastUpdated !== est.date && (
                    <span className="text-[11px]">(تحديث: {parseDateSafely(est.lastUpdated).toLocaleDateString('ar-LY')})</span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-0.5 shrink-0" onDoubleClick={(e) => e.stopPropagation()}>
                {canPrint && <IconButton icon={Printer} label="طباعة وعرض سريع" size="sm" onClick={stop(() => onPrint(est))} />}
                {canEdit && <IconButton icon={Edit} label="تعديل" size="sm" onClick={() => onEdit(est)} />}
                {onCopy && <IconButton icon={Copy} label="نسخ إلى تقدير جديد" size="sm" onClick={stop(() => onCopy(est))} />}
                {canDelete && (
                  <IconButton
                    icon={Trash2}
                    label="حذف"
                    size="sm"
                    className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                    onClick={() => onDelete(est)}
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mb-3">
              <Badge tone="neutral">{estimateCategories.find((c) => c.id === est.categoryId)?.name || 'غير مصنف'}</Badge>
              {est.attachments && est.attachments.length > 0 && (
                <button
                  type="button"
                  onClick={stop(() => onOpenAttachments(est))}
                  className="inline-flex items-center gap-1 text-info-ink bg-info-soft px-2 py-0.5 rounded-full hover:brightness-95 transition text-xs font-semibold"
                  title="عرض المرفقات"
                >
                  <Paperclip className="w-3 h-3" aria-hidden="true" />
                  <span className="tabular-nums">{est.attachments.length}</span> مرفقات
                </button>
              )}
            </div>

            <div className="text-sm text-ink-muted mb-4 min-w-0 break-words tabular-nums">
              <ProductSpecsInline item={est} />
            </div>
            {est.notes && (
              <div className="bg-warning-soft text-warning-ink p-2 rounded-control text-xs mb-4 break-words whitespace-pre-line">ملاحظات: {est.notes}</div>
            )}
          </div>

          <div>
            <div className="bg-surface-muted p-3 rounded-control mb-3 flex justify-between items-center">
              <div className="text-xs text-ink-muted">سعر البيع المقترح</div>
              <div className="font-bold text-ink text-lg tabular-nums" dir="ltr">
                {formatCurrency(est.sellPrice)}
              </div>
            </div>
            <Button variant="soft" icon={ShoppingCart} fullWidth onClick={stop(() => onAddToCart(est))} onDoubleClick={(e) => e.stopPropagation()}>
              إضافة للسلة
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
};
