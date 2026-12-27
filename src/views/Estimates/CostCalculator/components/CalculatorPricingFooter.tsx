import React from 'react';
import { Loader2, Plus, Save } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import { Button } from '../../../../components/ui/Button';
import { Field, Input } from '../../../../components/ui/Field';

export interface CalculatorPricingFooterProps {
  totalCost: number;
  profit: number;
  profitPercentage: number | string;
  sellPrice: number | string;
  isCalculatingEstimate: boolean;
  isSavingEstimate: boolean;
  isProcessingAttachments?: boolean;
  isEditing: boolean;
  isWorkOrderContext: boolean;
  onPercentageChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSellPriceChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSaveClick: (asNew: boolean) => void;
}

export const CalculatorPricingFooter: React.FC<CalculatorPricingFooterProps> = ({
  totalCost,
  profit,
  profitPercentage,
  sellPrice,
  isCalculatingEstimate,
  isSavingEstimate,
  isProcessingAttachments = false,
  isEditing,
  isWorkOrderContext,
  onPercentageChange,
  onSellPriceChange,
  onSaveClick,
}) => {
  const isBusy = isSavingEstimate || isProcessingAttachments;
  const busyLabel = isSavingEstimate
    ? 'جاري التحقق والحفظ...'
    : isProcessingAttachments
      ? 'جاري رفع المرفقات...'
      : null;
  return (
    <div data-guide="calc-pricing" className="bg-surface-muted border border-border-subtle rounded-card p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <div>
            <dt className="text-ink-muted text-xs mb-0.5 flex items-center gap-1.5">
              إجمالي التكلفة
              {isCalculatingEstimate && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-label="جاري الاحتساب" />}
            </dt>
            <dd className="text-xl font-bold text-ink tabular-nums whitespace-nowrap">{formatCurrency(totalCost)}</dd>
          </div>
          <div>
            <dt className="text-ink-muted text-xs mb-0.5">صافي الربح</dt>
            <dd
              className={`text-xl font-bold tabular-nums whitespace-nowrap ${profit < 0 ? 'text-danger-ink' : 'text-success-ink'}`}
            >
              {formatCurrency(profit)}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="نسبة الربح %" className="w-28">
            {({ id }) => (
              <div className="relative">
                <Input
                  id={id}
                  type="number"
                  step="any"
                  dir="ltr"
                  className="text-center font-semibold tabular-nums pr-7"
                  value={profitPercentage}
                  onChange={onPercentageChange}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted text-sm pointer-events-none">
                  %
                </span>
              </div>
            )}
          </Field>
          <Field label="سعر البيع المقترح" className="w-40">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                step="any"
                dir="ltr"
                className="text-center font-bold tabular-nums bg-brand-soft"
                value={sellPrice}
                onChange={onSellPriceChange}
              />
            )}
          </Field>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:justify-end gap-2 pt-4 border-t border-border-subtle">
        {isEditing && !isWorkOrderContext ? (
          <>
            <Button size="lg" icon={Save} loading={isBusy} onClick={() => onSaveClick(false)}>
              {busyLabel ?? 'حفظ'}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              icon={Plus}
              disabled={isBusy}
              onClick={() => onSaveClick(true)}
              title="لتجنب التكرار يرجى تغيير أحد المواصفات أو الوصف أو الملاحظات"
            >
              حفظ كجديد
            </Button>
          </>
        ) : (
          <Button size="lg" icon={Save} loading={isBusy} onClick={() => onSaveClick(false)}>
            {busyLabel ?? (isEditing ? 'حفظ التعديلات' : 'حفظ التقدير')}
          </Button>
        )}
      </div>
    </div>
  );
};
