import React from 'react';
import { ArrowRightLeft, Edit2, Trash2, Users } from 'lucide-react';
import type { HRShift } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';

interface ShiftCardProps {
  shift: HRShift;
  employeeCount: number;
  canEdit: boolean;
  canDelete: boolean;
  onAssign: (shift: HRShift) => void;
  onEdit: (shift: HRShift) => void;
  onDelete: (shift: HRShift) => void;
}

const Row: React.FC<{ label: string; children: React.ReactNode; valueClass?: string }> = ({
  label,
  children,
  valueClass = 'text-ink',
}) => (
  <div className="flex items-center justify-between gap-2">
    <dt className="text-ink-muted">{label}</dt>
    <dd className={`font-bold tabular-nums ${valueClass}`}>{children}</dd>
  </div>
);

const isSet = (v: number | null | undefined, allowZero = false): v is number =>
  v !== undefined && v !== null && (allowZero ? v >= 0 : v > 0);

/** One work schedule: timings, grace periods, overtime limits, linked employee count and actions. */
export const ShiftCard: React.FC<ShiftCardProps> = ({
  shift,
  employeeCount,
  canEdit,
  canDelete,
  onAssign,
  onEdit,
  onDelete,
}) => (
  <Card as="article" className="flex flex-col justify-between gap-4">
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: shift.color || '#2563eb' }} aria-hidden />
          <h3 className="break-words text-base font-bold text-ink">{shift.name}</h3>
        </div>
        {shift.isDefault && <Badge tone="brand">الافتراضية</Badge>}
      </div>

      <dl className="space-y-2 rounded-control bg-surface-muted p-3 text-xs">
        <Row label="وقت الحضور والانصراف:" valueClass="font-mono text-sm text-ink">
          <span dir="ltr">
            {shift.startTime} - {shift.endTime}
          </span>
        </Row>
        <Row label="ساعات العمل المقررة:">{shift.workHours} ساعات</Row>
        <Row label="فترة السماح بالتأخير:" valueClass="text-warning-ink">
          {shift.lateGraceMinutes} دقيقة
        </Row>
        <Row label="فترة السماح بالانصراف المبكر:">{shift.earlyGraceMinutes} دقيقة</Row>
        {isSet(shift.minOvertimeMinutes) && (
          <Row label="الحد الأدنى للإضافي:" valueClass="text-brand-ink">
            {shift.minOvertimeMinutes} دقيقة
          </Row>
        )}
        {isSet(shift.maxDailyOvertimeHours) && (
          <Row label="الحد الأعلى للإضافي اليومي:" valueClass="text-brand-ink">
            {shift.maxDailyOvertimeHours} ساعة
          </Row>
        )}
        {isSet(shift.missingPunchPenaltyHours, true) && (
          <Row label="خصم البصمة الناقصة:" valueClass="text-danger-ink">
            {shift.missingPunchPenaltyHours} ساعات تأخير
          </Row>
        )}
        {shift.notes && <p className="border-t border-border-subtle pt-1.5 text-ink-muted whitespace-pre-line">{shift.notes}</p>}
      </dl>

      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 text-ink-muted">
          <Users className="h-4 w-4" aria-hidden />
          الموظفون المرتبطون:
        </span>
        <Badge tone="info">
          <span className="tabular-nums">{employeeCount} موظف</span>
        </Badge>
      </div>
    </div>

    {(canEdit || canDelete) && (
      <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
        {canEdit ? (
          <Button
            size="sm"
            variant="soft"
            icon={ArrowRightLeft}
            onClick={() => onAssign(shift)}
            title="تحديد وتعيين الموظفين التابعين لهذا الجدول"
          >
            تعيين موظفين
          </Button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1">
          {canEdit && (
            <IconButton icon={Edit2} size="sm" label={`تعديل الوردية ${shift.name}`} onClick={() => onEdit(shift)} />
          )}
          {canDelete && !shift.isDefault && (
            <IconButton
              icon={Trash2}
              size="sm"
              label={`حذف الوردية ${shift.name}`}
              className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
              onClick={() => onDelete(shift)}
            />
          )}
        </div>
      </div>
    )}
  </Card>
);
