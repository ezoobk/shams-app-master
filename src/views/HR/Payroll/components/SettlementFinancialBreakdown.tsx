import React from 'react';
import { formatCurrency, numberToArabicWords } from '../../../../utils/formatters';
import type { SettlementPreviewData } from '../types';
import { controlClasses } from '../../../../components/ui/uiClasses';

export interface SettlementFinancialBreakdownProps {
  settlementPreview: SettlementPreviewData;
  settlementStartDate: string;
  settlementEndDate: string;
  settlementDate: string;
  settlementLeavePayout: number;
  settlementGratuity: number;
  settlementOtherDeductions: number;
  onLeavePayoutChange: (val: number) => void;
  onGratuityChange: (val: number) => void;
  onOtherDeductionsChange: (val: number) => void;
}

const Line: React.FC<{ label: React.ReactNode; value: string; className?: string }> = ({
  label,
  value,
  className = 'text-ink',
}) => (
  <div className="flex items-center justify-between gap-2 text-[11px]">
    <span className="text-ink-muted">{label}</span>
    <span dir="ltr" className={`font-mono font-bold ${className}`}>
      {value}
    </span>
  </div>
);

const AmountInput: React.FC<{ label: string; value: number; onChange: (v: number) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-ink">
    {label}
    <input
      type="number"
      min={0}
      step="any"
      inputMode="decimal"
      value={value || ''}
      onChange={e => onChange(parseFloat(e.target.value) || 0)}
      placeholder="0.00"
      className={controlClasses({ className: 'w-28 text-end font-mono font-bold placeholder:font-sans' })}
    />
  </label>
);

export const SettlementFinancialBreakdown: React.FC<SettlementFinancialBreakdownProps> = ({
  settlementPreview,
  settlementStartDate,
  settlementEndDate,
  settlementDate,
  settlementLeavePayout,
  settlementGratuity,
  settlementOtherDeductions,
  onLeavePayoutChange,
  onGratuityChange,
  onOtherDeductionsChange,
}) => {
  const dash = (n: number) => (n > 0 ? `-${formatCurrency(n)} د.ل` : '-');
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-ink">
        <h4>جدول احتساب المستحقات والاستقطاعات الفعلية:</h4>
        <span className="text-[11px] font-normal text-ink-muted">
          الفترة:{' '}
          <span dir="ltr" className="font-mono">
            {settlementStartDate || `${settlementDate.slice(0, 7)}-01`}
          </span>{' '}
          إلى{' '}
          <span dir="ltr" className="font-mono">
            {settlementEndDate || settlementDate}
          </span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
        <div className="space-y-2 rounded-control border border-border-subtle bg-surface-muted p-3">
          <div className="flex justify-between gap-2 border-b border-border-subtle pb-1.5 font-bold text-success-ink">
            <span>المستحقات والإضافات (+)</span>
            <span dir="ltr" className="font-mono font-black">
              +{formatCurrency(settlementPreview.totalAdditions)} د.ل
            </span>
          </div>
          <Line
            label={`أيام العمل الفعلية (${settlementPreview.monthAttendance?.actualWorkDays || 0} يوم):`}
            value={`${formatCurrency(settlementPreview.earnedSalary)} د.ل`}
          />
          <Line
            label={`ساعات الإضافي (${settlementPreview.overtimeHours}س):`}
            value={`+${formatCurrency(settlementPreview.overtimeAmount)} د.ل`}
            className="text-success-ink"
          />
          <Line
            label="المكافآت والبدلات المسجلة:"
            value={`+${formatCurrency(settlementPreview.bonuses + settlementPreview.allowances)} د.ل`}
            className="text-success-ink"
          />
          <div className="space-y-2 border-t border-border-subtle pt-2">
            <AmountInput label="تعويض رصيد الإجازات:" value={settlementLeavePayout} onChange={onLeavePayoutChange} />
            <AmountInput label="مكافأة نهاية الخدمة:" value={settlementGratuity} onChange={onGratuityChange} />
          </div>
        </div>

        <div className="space-y-2 rounded-control border border-border-subtle bg-surface-muted p-3">
          <div className="flex justify-between gap-2 border-b border-border-subtle pb-1.5 font-bold text-danger-ink">
            <span>الاستقطاعات والخصومات (-)</span>
            <span dir="ltr" className="font-mono font-black">
              -{formatCurrency(settlementPreview.totalDeductions)} د.ل
            </span>
          </div>
          <Line
            label={`خصم التأخير والخروج (${settlementPreview.lateMinutes + settlementPreview.earlyMinutes}د):`}
            value={dash(settlementPreview.delayDeduction)}
            className="text-danger-ink"
          />
          <Line
            label="السلفيات المستحقة للشهر:"
            value={dash(settlementPreview.advances)}
            className="text-danger-ink"
          />
          <Line
            label="جزاءات وخصومات أخرى:"
            value={dash(settlementPreview.deductions)}
            className="text-danger-ink"
          />
          <div className="border-t border-border-subtle pt-2">
            <AmountInput
              label="استقطاع تسوية عهدة / أخرى:"
              value={settlementOtherDeductions}
              onChange={onOtherDeductionsChange}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-card border border-warning-ink/30 bg-warning-soft p-4 text-warning-ink sm:flex-row sm:items-center">
        <div>
          <div className="text-xs font-bold">صافي المستحق النهائي للصرف بموجب المخالصة:</div>
          <div className="mt-0.5 text-[11px] font-bold">{numberToArabicWords(settlementPreview.netPayable)}</div>
        </div>
        <div
          dir="ltr"
          className="self-start rounded-control bg-surface-card px-4 py-1.5 font-mono text-2xl font-black text-ink shadow-card sm:self-auto"
        >
          {formatCurrency(settlementPreview.netPayable)} د.ل
        </div>
      </div>
    </section>
  );
};
