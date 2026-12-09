import React from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import type { HRDetectedOvertimePeriod } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Field, Textarea } from '../../../../components/ui/Field';

interface OvertimeRejectModalProps {
  period: HRDetectedOvertimePeriod | null;
  reason: string;
  onReasonChange: (val: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Asks for a rejection reason before an overtime period is excluded from payroll. */
export const OvertimeRejectModal: React.FC<OvertimeRejectModalProps> = ({
  period,
  reason,
  onReasonChange,
  onCancel,
  onConfirm,
}) => (
  <Modal
    isOpen={period !== null}
    onClose={onCancel}
    title="تأكيد رفض العمل الإضافي"
    closeOnBackdrop={false}
    footer={
      <>
        <Button variant="secondary" onClick={onCancel}>
          إلغاء
        </Button>
        <Button variant="danger" icon={Check} onClick={onConfirm}>
          تأكيد الرفض والاستبعاد
        </Button>
      </>
    }
  >
    {period && (
      <div className="space-y-4 text-xs">
        <div className="space-y-1 rounded-control bg-danger-soft p-3 text-danger-ink">
          <div className="text-sm font-bold">{period.employee.name}</div>
          <div className="tabular-nums">
            {period.periodLabel} ({period.hours} ساعة - {formatCurrency(period.amount)} د.ل)
          </div>
          <div className="text-[11px] tabular-nums">
            توقيت البصمة: <span dir="ltr">{period.punchRange}</span>
          </div>
        </div>

        <Field label="سبب الرفض (يُحفظ للمراجعة الإدارية والتدقيق)">
          {({ id }) => (
            <Textarea
              id={id}
              data-autofocus
              rows={3}
              value={reason}
              onChange={e => onReasonChange(e.target.value)}
              placeholder="مثال: تواجد الموظف مبكراً دون إذن أو تكليف مسبق / تأخر شخصي بعد انتهاء الوردية..."
            />
          )}
        </Field>

        <div className="rounded-control bg-warning-soft p-3 text-[11px] leading-relaxed text-warning-ink">
          <div className="mb-0.5 flex items-center gap-1 font-bold">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            <span>تأثير هذا الإجراء على الراتب:</span>
          </div>
          سيتم حفظ هذه الفترة في سجل الإضافي كفترة <strong>مرفوضة</strong> للمراجعة،{' '}
          <strong>ولن يتم احتسابها إطلاقاً</strong> في مسير الرواتب الشهري أو بطاقة الحضور.
        </div>
      </div>
    )}
  </Modal>
);
