import React from 'react';
import { CheckCircle2, FileText, History, Sparkles } from 'lucide-react';
import type { HRPayrollRecord } from '../../../../types';
import { formatMonthArabic } from '../utils/payrollCalculations';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Button } from '../../../../components/ui/Button';

export interface PayrollEmptyStateProps {
  currentYearMonth: string;
  payrollRecords: HRPayrollRecord[];
  onSelectMonth: (month: string) => void;
  onOpenHistoryModal: () => void;
}

export const PayrollEmptyState: React.FC<PayrollEmptyStateProps> = ({
  currentYearMonth,
  payrollRecords,
  onSelectMonth,
  onOpenHistoryModal,
}) => (
  <EmptyState
    icon={FileText}
    title="اختر شهر الاستحقاق لعرض أو إعداد مسير الرواتب"
    description="لحماية البيانات وتجنب الالتباس، لا يتم عرض أي حسابات حتى يتم اختيار الشهر المرغوب. يمكنك البدء باختيار الشهر الحالي مباشرة أو أي شهر سابق من القائمة أعلاه."
    action={
      <div className="space-y-5">
        <div className="flex flex-col items-center justify-center gap-2 sm:flex-row">
          <Button icon={Sparkles} onClick={() => onSelectMonth(currentYearMonth)}>
            عرض مسير شهر {formatMonthArabic(currentYearMonth)} (الشهر الحالي)
          </Button>
          {payrollRecords.length > 0 && (
            <Button variant="secondary" icon={History} onClick={onOpenHistoryModal}>
              استعراض المسيرات المعتمدة ({payrollRecords.length})
            </Button>
          )}
        </div>

        {payrollRecords.length > 0 && (
          <div className="mx-auto max-w-xl border-t border-border-subtle pt-4">
            <div className="mb-2 text-xs font-semibold text-ink-muted">المسيرات المعتمدة المحفوظة مؤخراً:</div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {payrollRecords.slice(0, 6).map(rec => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => onSelectMonth(rec.month)}
                  className="flex min-h-8 items-center gap-1.5 rounded-control border border-border-subtle bg-surface-card px-3 text-xs font-semibold text-ink transition-colors hover:border-brand-primary hover:bg-brand-soft hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-success-ink" aria-hidden />
                  {formatMonthArabic(rec.month)}
                  <span dir="ltr" className="font-mono text-[10px] text-ink-muted">
                    ({rec.month})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    }
  />
);
