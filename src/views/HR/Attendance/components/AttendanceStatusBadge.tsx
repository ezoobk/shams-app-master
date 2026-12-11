import React from 'react';
import type { HRDayAttendanceAnalysis } from '../../../../types';
import { Badge, type BadgeTone } from '../../../../components/ui/Badge';

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  present: { label: 'حاضر', tone: 'success' },
  late: { label: 'متأخر', tone: 'warning' },
  single_punch: { label: 'بصمة ناقصة', tone: 'warning' },
  leave: { label: 'إجازة', tone: 'info' },
  weekend: { label: 'عطلة', tone: 'neutral' },
  absent: { label: 'غائب', tone: 'danger' },
};

/** Renders the day's status pill identically across Table and Cards views. */
export const AttendanceStatusBadge: React.FC<{ row: HRDayAttendanceAnalysis }> = ({ row }) => {
  const s = STATUS[row.status] ?? STATUS.absent;
  const penaltyHours = (row.missingPunchPenaltyMinutes || 0) / 60;
  if (row.status === 'single_punch') {
    return (
      <Badge tone={s.tone} dot className="whitespace-nowrap tabular-nums" title="بصمة ناقصة - يطبق خصم تأخير حتى تتم التعبئة السريعة">
        {s.label} {penaltyHours > 0 && `(-${penaltyHours}س)`}
      </Badge>
    );
  }
  return (
    <Badge tone={s.tone} dot className="whitespace-nowrap">
      {s.label}
    </Badge>
  );
};

/** Renders late / missing punch penalty / early exit badges. */
export const AttendancePenaltyBadges: React.FC<{ row: HRDayAttendanceAnalysis }> = ({ row }) => {
  if ((row.lateMinutes || 0) <= 0 && (row.earlyMinutes || 0) <= 0) {
    return <span className="text-ink-muted">—</span>;
  }
  const penalty = row.missingPunchPenaltyMinutes || 0;
  return (
    <div className="flex flex-col items-center gap-0.5">
      {penalty > 0 ? (
        <Badge tone="danger" className="tabular-nums whitespace-nowrap" title={`خصم عدم وجود البصمة (${penalty / 60} ساعة)`}>
          خصم بصمة: {penalty / 60}س
          {row.lateMinutes - penalty > 0 && ` (+${row.lateMinutes - penalty}د)`}
        </Badge>
      ) : (
        (row.lateMinutes || 0) > 0 && (
          <Badge tone="warning" className="tabular-nums whitespace-nowrap" title="دقائق التأخير الصباحي">
            تأخير: {row.lateMinutes} د
          </Badge>
        )
      )}
      {(row.earlyMinutes || 0) > 0 && (
        <Badge tone="warning" className="tabular-nums whitespace-nowrap" title="دقائق الخروج المبكر">
          خروج: {row.earlyMinutes} د
        </Badge>
      )}
    </div>
  );
};
