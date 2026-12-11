import React from 'react';
import { Calendar, CheckCircle2, Layers, RefreshCw, Sparkles, Undo2, Unlock } from 'lucide-react';
import type { HRPayrollRecord } from '../../../../types';
import { formatMonthArabic } from '../utils/payrollCalculations';
import { Card } from '../../../../components/ui/Card';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { controlClasses } from '../../../../components/ui/uiClasses';

export interface PayrollPeriodBarProps {
  selectedMonth: string;
  startDate: string;
  endDate: string;
  isLiveMode: boolean;
  existingFinalized: HRPayrollRecord | null;
  hasPrintPermission: boolean;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onSetLiveMode: (live: boolean) => void;
  onUnfinalize: () => void;
  onApplyPresetFullMonth: () => void;
  onApplyPresetCycle25: () => void;
  onApplyPresetCycle26: () => void;
  onPrintPayslips: () => void;
}

const PRESET_CLASS =
  'min-h-8 rounded-control border border-border-subtle bg-surface-card px-2.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong';

export const PayrollPeriodBar: React.FC<PayrollPeriodBarProps> = ({
  selectedMonth,
  startDate,
  endDate,
  isLiveMode,
  existingFinalized,
  hasPrintPermission,
  onStartDateChange,
  onEndDateChange,
  onSetLiveMode,
  onUnfinalize,
  onApplyPresetFullMonth,
  onApplyPresetCycle25,
  onApplyPresetCycle26,
  onPrintPayslips,
}) => {
  const isApproved = Boolean(existingFinalized) && !isLiveMode;

  return (
    <Card className="space-y-4">
      <div className="flex flex-col justify-between gap-3 border-b border-border-subtle pb-3 lg:flex-row lg:items-center">
        <h2 className="flex flex-wrap items-center gap-2 text-base font-bold text-ink">
          شهر الاستحقاق:
          <Badge tone="brand">
            {formatMonthArabic(selectedMonth)} <span dir="ltr" className="font-mono">({selectedMonth})</span>
          </Badge>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {isApproved ? (
            <>
              <Button
                variant="soft"
                size="sm"
                icon={RefreshCw}
                onClick={() => onSetLiveMode(true)}
                title="إعادة احتساب مسودة جديدة بحسب أحدث السلفيات والخصومات وسجلات البصمة"
              >
                إعادة الاحتساب المباشر (تحديث مع السلف والبصمات)
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={Unlock}
                onClick={onUnfinalize}
                className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                title="إلغاء الاعتماد والعودة لمسودة قابلة للتعديل"
              >
                إلغاء الاعتماد
              </Button>
            </>
          ) : (
            <>
              <span className="flex items-center gap-1 text-xs text-ink-muted">
                <Sparkles className="h-3.5 w-3.5 text-warning-ink" aria-hidden />
                يتم الاحتساب والتحديث لحظياً
              </span>
              {existingFinalized && isLiveMode && (
                <Button variant="secondary" size="sm" icon={Undo2} onClick={() => onSetLiveMode(false)}>
                  العودة للنسخة المعتمدة
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 text-xs md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex items-center gap-1.5 font-bold text-ink">
            <Calendar className="h-4 w-4 text-ink-muted" aria-hidden />
            الفترة الزمنية للاحتساب:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1.5">
              <span className="font-semibold text-ink-muted">من</span>
              <input
                type="date"
                value={startDate}
                onChange={e => onStartDateChange(e.target.value)}
                className={controlClasses({ className: 'w-40 font-mono' })}
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="font-semibold text-ink-muted">إلى</span>
              <input
                type="date"
                value={endDate}
                onChange={e => onEndDateChange(e.target.value)}
                className={controlClasses({ className: 'w-40 font-mono' })}
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="نماذج سريعة للفترة">
          <span className="font-semibold text-ink-muted">نماذج سريعة:</span>
          <button type="button" onClick={onApplyPresetFullMonth} className={PRESET_CLASS}>
            كامل الشهر (1 - النهاية)
          </button>
          <button type="button" onClick={onApplyPresetCycle25} className={PRESET_CLASS}>
            دورة 25 إلى 24
          </button>
          <button type="button" onClick={onApplyPresetCycle26} className={PRESET_CLASS}>
            دورة 26 إلى 25
          </button>
        </div>
      </div>

      {existingFinalized && isApproved && (
        <div className="flex flex-col justify-between gap-3 rounded-control bg-success-soft p-3 text-xs text-success-ink sm:flex-row sm:items-center">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div>
              <span className="font-bold">سجل معتمد رسمياً: </span>
              <span>
                تم الاعتماد بواسطة ({existingFinalized.approvedBy || 'المسؤول'}) بتاريخ{' '}
                {new Date(existingFinalized.approvedAt || existingFinalized.generatedAt).toLocaleString('ar-LY')}.
              </span>
              {existingFinalized.notes && (
                <div className="mt-0.5 font-bold">الملاحظات: &quot;{existingFinalized.notes}&quot;</div>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {existingFinalized.paymentMethod && (
              <Badge tone="neutral">طريقة الصرف: {existingFinalized.paymentMethod}</Badge>
            )}
            {hasPrintPermission && (
              <Button
                variant="secondary"
                size="sm"
                icon={Layers}
                onClick={onPrintPayslips}
                title="طباعة قسيمة منفصلة لكل موظف مع كشف الحضور"
              >
                طباعة قسائم الرواتب (ورقة لكل موظف)
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
};
