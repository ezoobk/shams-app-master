import React from 'react';
import { AlertCircle, Check, CheckCircle2, RotateCcw, X, XCircle } from 'lucide-react';
import type { HRDetectedOvertimePeriod } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { Card } from '../../../../components/ui/Card';
import { Badge, type BadgeTone } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';

const PERIOD_TONE: Record<string, BadgeTone> = {
  before_shift: 'info',
  after_shift: 'brand',
  weekend: 'success',
};

interface OvertimePeriodCardProps {
  period: HRDetectedOvertimePeriod;
  index: number;
  onApprove: (period: HRDetectedOvertimePeriod) => void;
  onReject: (period: HRDetectedOvertimePeriod) => void;
  onReset: (period: HRDetectedOvertimePeriod) => void;
}

/** One detected overtime period: employee, punch range, amount formula and the approve/reject decision. */
export const OvertimePeriodCard: React.FC<OvertimePeriodCardProps> = ({ period, index, onApprove, onReject, onReset }) => {
  const isApproved = period.status === 'approved';
  const isRejected = period.status === 'rejected';
  const isPending = period.status === 'pending';

  return (
    <Card
      as="article"
      className={`flex flex-col justify-between gap-4 lg:flex-row lg:items-center ${
        isApproved ? 'border-s-4 border-s-success-ink' : isRejected ? 'border-s-4 border-s-danger-ink' : ''
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control font-mono text-sm font-bold tabular-nums ${
            isApproved
              ? 'bg-success-soft text-success-ink'
              : isRejected
              ? 'bg-danger-soft text-danger-ink'
              : 'bg-surface-muted text-ink'
          }`}
        >
          {index + 1}
        </span>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-ink">{period.employee.name}</span>
            <Badge tone="neutral">
              <span className="font-mono tabular-nums">#{period.employee.badgeNumber || period.employee.id}</span>
            </Badge>
            <span className="text-xs text-ink-muted">
              ({period.employee.deptName || 'عام'} - {period.employee.jobTitle || 'موظف'})
            </span>
            <Badge tone={PERIOD_TONE[period.periodType] ?? 'warning'}>{period.periodLabel}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <span className="font-mono font-bold tabular-nums text-ink" dir="ltr">
              {period.punchRange}
            </span>
            <span aria-hidden>•</span>
            <span className="tabular-nums">الفترة الفعلية: {period.actualMinutes} دقيقة</span>
          </div>

          {period.reason && (
            <div className="text-[11px] text-ink">
              <span className="font-bold text-ink-muted">البيان/المهمة:</span> {period.reason}
            </div>
          )}

          {isRejected && period.rejectionReason && (
            <div className="inline-block rounded-control bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger-ink">
              سبب الرفض: {period.rejectionReason} (مستبعد من الراتب)
            </div>
          )}

          {period.existingRecord?.reviewedBy && (
            <div className="text-[10px] text-ink-muted">
              تمت المراجعة بواسطة: <span className="font-bold text-ink">{period.existingRecord.reviewedBy}</span>
              {period.existingRecord.reviewedAt && (
                <span>
                  {' '}
                  بتاريخ{' '}
                  {new Date(period.existingRecord.reviewedAt).toLocaleTimeString('ar-LY', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-border-subtle pt-3 sm:flex-row sm:items-center sm:justify-end lg:border-t-0 lg:pt-0">
        <div className="rounded-control bg-surface-muted p-2.5 text-center sm:min-w-[13rem] sm:text-end">
          <div className="mb-0.5 text-[10px] font-bold text-ink-muted">معادلة احتساب القيمة</div>
          <div className="flex items-center justify-center gap-1 font-mono text-xs font-bold tabular-nums text-ink sm:justify-end" dir="ltr">
            <span className="text-sm font-black text-brand-ink">{period.hours} س</span>
            <span>×</span>
            <span>{formatCurrency(period.overtimeRate)} د.ل</span>
            <span>=</span>
            <span
              className={`text-base font-black ${
                isApproved ? 'text-success-ink' : isRejected ? 'text-danger-ink line-through' : 'text-info-ink'
              }`}
            >
              {formatCurrency(period.amount)} د.ل
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] tabular-nums text-ink-muted">
            معدل الساعة: {formatCurrency(period.overtimeRate)} د.ل/س
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isApproved && (
            <Badge tone="success">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              معتمد
            </Badge>
          )}
          {isRejected && (
            <Badge tone="danger">
              <XCircle className="h-3.5 w-3.5" aria-hidden />
              مرفوض للمراجعة
            </Badge>
          )}
          {isPending && (
            <Badge tone="warning">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden />
              بانتظار القرار
            </Badge>
          )}

          {(!isApproved || isRejected) && (
            <Button
              size="sm"
              icon={Check}
              onClick={() => onApprove(period)}
              title="قبول واعتماد هذه الفترة لتنزل في مسير الرواتب"
            >
              قبول
            </Button>
          )}
          {(!isRejected || isApproved) && (
            <Button
              size="sm"
              variant="secondary"
              icon={X}
              className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
              onClick={() => onReject(period)}
              title="رفض هذه الفترة واستبعادها من مسير الرواتب وحفظها للمراجعة"
            >
              رفض
            </Button>
          )}
          {(isApproved || isRejected) && (
            <IconButton
              icon={RotateCcw}
              size="sm"
              label={`إعادة فترة ${period.employee.name} إلى قيد الانتظار وإلغاء القرار`}
              onClick={() => onReset(period)}
            />
          )}
        </div>
      </div>
    </Card>
  );
};
