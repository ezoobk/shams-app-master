import React from 'react';
import { AlertCircle, ArrowLeftRight, Copy, Loader2, Save } from 'lucide-react';
import type { Invoice } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { discountTooLargeMessage, isDiscountTooLarge } from '../../../../config/discounts';
import { Button } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Field';

export interface InvoiceSummaryFooterProps {
  inv: Invoice;
  saveError: string | null;
  serverTafqeet: string;
  isCalculatingTotals: boolean;
  isSaving: boolean;
  onChangeDiscount: (discount: number) => void;
  onSave: (asNewBranch: boolean) => void;
  /** Shown for a saved proforma that still has open lines. */
  onConvertToFinal?: () => void;
}

export const InvoiceSummaryFooter: React.FC<InvoiceSummaryFooterProps> = ({
  inv,
  saveError,
  serverTafqeet,
  isCalculatingTotals,
  isSaving,
  onChangeDiscount,
  onSave,
  onConvertToFinal,
}) => {
  // The subtotal comes back from the server a moment after an edit; judge the discount against a settled one.
  const discountError =
    !isCalculatingTotals && inv.discountType !== 'percent' && isDiscountTooLarge(inv.discount, inv.total)
      ? discountTooLargeMessage(Number(inv.discount), Number(inv.total) || 0)
      : '';
  return (
    <>
      {saveError && (
        <div
          className="mb-4 bg-danger-soft rounded-control p-3 flex flex-wrap items-center gap-3 text-danger-ink text-sm"
          role="alert"
        >
          <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
          <div className="flex-1 font-semibold min-w-0">{saveError}</div>
          <Button variant="danger" size="sm" onClick={() => onSave(false)}>
            إعادة المحاولة
          </Button>
        </div>
      )}

      <div className="bg-surface-muted border border-border-subtle rounded-card p-4 sm:p-5 flex flex-col gap-4">
        <dl className="flex flex-wrap items-start gap-x-8 gap-y-4 min-w-0">
          <div>
            <dt className="text-ink-muted text-xs mb-0.5">المجموع الكلي</dt>
            <dd className="text-lg font-bold text-ink tabular-nums whitespace-nowrap">{formatCurrency(inv.total)}</dd>
          </div>

          <div>
            <dt>
              <label htmlFor="invoice-discount" className="block text-ink-muted text-xs mb-1">
                قيمة التخفيض (د.ل)
              </label>
            </dt>
            <dd className="flex items-center gap-2">
              <Input
                id="invoice-discount"
                type="number"
                min="0"
                step="any"
                dir="ltr"
                className="w-28 text-center font-semibold tabular-nums"
                value={inv.discount || ''}
                onChange={(e) => onChangeDiscount(Number(e.target.value) || 0)}
                placeholder="0"
                invalid={Boolean(discountError)}
                aria-describedby={discountError ? 'invoice-discount-error' : undefined}
              />
              <span className="text-xs text-ink-muted shrink-0">د.ل</span>
            </dd>
            {discountError && (
              <dd id="invoice-discount-error" role="alert" className="text-xs text-danger-ink mt-1 max-w-64">
                {discountError}
              </dd>
            )}
          </div>

          <div className="min-w-0 flex-1 basis-48">
            <dt className="text-ink-muted text-xs mb-0.5 flex items-center gap-1.5">
              <span>الصافي بعد التخفيض</span>
              {isCalculatingTotals && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-label="جاري الاحتساب" />}
            </dt>
            <dd className="text-2xl font-bold text-brand-ink tabular-nums whitespace-nowrap">
              {formatCurrency(inv.netTotal)}
            </dd>
            <dd className="text-xs text-ink-muted mt-1 max-w-sm truncate" title={serverTafqeet}>
              {serverTafqeet || (isCalculatingTotals ? 'جاري الاحتساب عبر الخادم...' : '')}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col sm:flex-row sm:justify-end gap-2 pt-4 border-t border-border-subtle">
          {inv.isDraft ? (
            <Button size="lg" icon={Save} loading={isSaving} onClick={() => onSave(false)}>
              {isSaving ? 'جاري التحقق والحفظ بالخادم...' : 'حفظ الفاتورة'}
            </Button>
          ) : (
            <>
              <Button size="lg" icon={Save} loading={isSaving} onClick={() => onSave(false)}>
                {isSaving ? 'جاري الحفظ بالخادم...' : 'حفظ'}
              </Button>
              <Button
                size="lg"
                variant="secondary"
                icon={Copy}
                disabled={isSaving}
                onClick={() => onSave(true)}
                title="يحفظ نسخة جديدة برقم جديد وتاريخ اليوم (عدا المنتجات ذات الرقم التسلسلي)، وتبقى الفاتورة الأصلية كما هي"
              >
                حفظ كجديد
              </Button>
              {onConvertToFinal && (
                <Button
                  size="lg"
                  variant="soft"
                  icon={ArrowLeftRight}
                  disabled={isSaving}
                  onClick={onConvertToFinal}
                  title="إصدار فاتورة نهائية من هذه المبدئية (كاملة أو جزء منها)"
                >
                  تحويل إلى نهائية
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};
