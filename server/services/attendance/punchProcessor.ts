import type { HRShift, HRSettings } from '../../../src/types/index';
import { parseMinutes } from './helpers';

export interface PeriodDef {
  startTime: string;
  endTime: string;
  startMins: number;
  endMins: number;
  workHours: number;
  lateGrace: number;
  earlyGrace: number;
  name: string;
}

export interface PunchProcessingResult {
  morningIn: string | null;
  morningOut: string | null;
  eveningIn: string | null;
  eveningOut: string | null;
  totalWorkedMinutes: number;
  totalLateMinutes: number;
  totalEarlyMinutes: number;
  p1OvertimeMinutes: number;
  p2OvertimeMinutes: number;
  totalOvertimeMinutes: number;
  missingPunchesCount: number;
}

export function buildDayPeriods(empShifts: HRShift[], primaryShift: HRShift): PeriodDef[] {
  const periods: PeriodDef[] = [];
  if (empShifts.length > 1) {
    for (const s of empShifts) {
      const sMins = parseMinutes(s.startTime || '08:00');
      const eMins = parseMinutes(s.endTime || '17:00');
      const periodSpanHours = Math.max(0, (eMins - sMins) / 60);
      const workHours = (s.workHours && s.workHours <= periodSpanHours) ? Number(s.workHours) : periodSpanHours;
      periods.push({
        startTime: s.startTime || '08:00',
        endTime: s.endTime || '17:00',
        startMins: sMins,
        endMins: eMins,
        workHours,
        lateGrace: s.lateGraceMinutes ?? 10,
        earlyGrace: s.earlyGraceMinutes ?? 10,
        name: s.name,
      });
    }
  } else {
    const s = empShifts[0] || primaryShift;
    if (s.isSplitShift && s.splitBreakStart && s.splitBreakEnd) {
      const p1Start = parseMinutes(s.startTime);
      const p1End = parseMinutes(s.splitBreakStart);
      const p2Start = parseMinutes(s.splitBreakEnd);
      const p2End = parseMinutes(s.endTime);
      periods.push({
        startTime: s.startTime,
        endTime: s.splitBreakStart,
        startMins: p1Start,
        endMins: p1End,
        workHours: Math.max(0, (p1End - p1Start) / 60),
        lateGrace: s.lateGraceMinutes ?? 10,
        earlyGrace: s.earlyGraceMinutes ?? 10,
        name: `${s.name} (الفترة 1)`,
      });
      periods.push({
        startTime: s.splitBreakEnd,
        endTime: s.endTime,
        startMins: p2Start,
        endMins: p2End,
        workHours: Math.max(0, (p2End - p2Start) / 60),
        lateGrace: s.lateGraceMinutes ?? 10,
        earlyGrace: s.earlyGraceMinutes ?? 10,
        name: `${s.name} (الفترة 2)`,
      });
    } else {
      const sMins = parseMinutes(s.startTime || '08:00');
      const eMins = parseMinutes(s.endTime || '17:00');
      const periodSpanHours = Math.max(0, (eMins - sMins) / 60);
      const workHours = (s.workHours && s.workHours <= periodSpanHours) ? Number(s.workHours) : periodSpanHours;
      periods.push({
        startTime: s.startTime || '08:00',
        endTime: s.endTime || '17:00',
        startMins: sMins,
        endMins: eMins,
        workHours,
        lateGrace: s.lateGraceMinutes ?? 10,
        earlyGrace: s.earlyGraceMinutes ?? 10,
        name: s.name,
      });
    }
  }
  return periods;
}

export function processStandardPunches(
  punches: string[],
  periods: PeriodDef[],
  hrSettings: HRSettings,
  scheduledHours: number
): PunchProcessingResult {
  let morningIn: string | null = null;
  let morningOut: string | null = null;
  let eveningIn: string | null = null;
  let eveningOut: string | null = null;

  let totalWorkedMinutes = 0;
  let totalLateMinutes = 0;
  let totalEarlyMinutes = 0;
  let totalOvertimeMinutes = 0;
  let p1OvertimeMinutes = 0;
  let p2OvertimeMinutes = 0;
  let missingPunchesCount = 0;

  const firstIn = punches[0];
  const lastOut = punches.length > 1 ? punches[punches.length - 1] : null;

  if (periods.length === 1) {
    const p = periods[0];
    morningIn = firstIn;
    morningOut = lastOut;
    const firstInMins = parseMinutes(firstIn);

    if (firstInMins > p.startMins + p.lateGrace) {
      totalLateMinutes = firstInMins - p.startMins;
    }
    if (lastOut) {
      const lastOutMins = parseMinutes(lastOut);
      totalWorkedMinutes = Math.max(0, lastOutMins - firstInMins);
      if (lastOutMins < p.endMins - p.earlyGrace) totalEarlyMinutes = p.endMins - lastOutMins;
      if (firstInMins < p.startMins) totalOvertimeMinutes += (p.startMins - firstInMins);
      if (lastOutMins > p.endMins) totalOvertimeMinutes += (lastOutMins - p.endMins);
    } else {
      missingPunchesCount = 1;
      totalWorkedMinutes = (p.workHours * 60) / 2;
    }
  } else {
    const p1 = periods[0];
    const p2 = periods[1];
    const midPointMins = Math.round((p1.endMins + p2.startMins) / 2);

    let mPunches: string[] = [];
    let ePunches: string[] = [];
    if (punches.length === 4) {
      mPunches = [punches[0], punches[1]];
      ePunches = [punches[2], punches[3]];
    } else {
      mPunches = punches.filter(t => parseMinutes(t) <= midPointMins);
      ePunches = punches.filter(t => parseMinutes(t) > midPointMins);
    }

    if (punches.length === 1) {
      missingPunchesCount = 1;
      const singleMins = parseMinutes(punches[0]);
      if (singleMins <= midPointMins) {
        morningIn = punches[0];
        if (singleMins > p1.startMins + p1.lateGrace) totalLateMinutes = singleMins - p1.startMins;
      } else {
        eveningIn = punches[0];
        if (singleMins > p2.startMins + p2.lateGrace) totalLateMinutes = singleMins - p2.startMins;
      }
      totalWorkedMinutes = (scheduledHours * 60) / 2;
    } else if (mPunches.length === 1 && ePunches.length === 1) {
      if (hrSettings.missingPunchIncludeBreakPunches) missingPunchesCount = 2;
      morningIn = mPunches[0];
      eveningOut = ePunches[0];
      const mInMins = parseMinutes(morningIn);
      const eOutMins = parseMinutes(eveningOut);
      const breakMins = Math.max(0, p2.startMins - p1.endMins);
      totalWorkedMinutes = Math.max(0, (eOutMins - mInMins) - breakMins);
      if (mInMins > p1.startMins + p1.lateGrace) totalLateMinutes += mInMins - p1.startMins;
      else if (mInMins < p1.startMins) p1OvertimeMinutes += (p1.startMins - mInMins);
      if (eOutMins < p2.endMins - p2.earlyGrace) totalEarlyMinutes += p2.endMins - eOutMins;
      else if (eOutMins > p2.endMins) p2OvertimeMinutes += (eOutMins - p2.endMins);
    } else {
      if (mPunches.length > 0) {
        morningIn = mPunches[0];
        morningOut = mPunches.length > 1 ? mPunches[mPunches.length - 1] : null;
        const mInMins = parseMinutes(morningIn);
        if (mInMins > p1.startMins + p1.lateGrace) totalLateMinutes += mInMins - p1.startMins;
        else if (mInMins < p1.startMins) p1OvertimeMinutes += (p1.startMins - mInMins);
        if (morningOut) {
          const mOutMins = parseMinutes(morningOut);
          totalWorkedMinutes += Math.max(0, mOutMins - mInMins);
          if (mOutMins < p1.endMins - p1.earlyGrace) totalEarlyMinutes += p1.endMins - mOutMins;
          else if (mOutMins > p1.endMins) p1OvertimeMinutes += (mOutMins - p1.endMins);
        } else {
          missingPunchesCount += 1;
          totalWorkedMinutes += p1.workHours * 60;
        }
      }
      if (ePunches.length > 0) {
        if (ePunches.length === 1 && mPunches.length > 0) {
          missingPunchesCount += 1;
          eveningIn = null;
          eveningOut = ePunches[0];
          const eOutMins = parseMinutes(eveningOut);
          totalWorkedMinutes += Math.max(0, eOutMins - p2.startMins);
          if (eOutMins < p2.endMins - p2.earlyGrace) totalEarlyMinutes += p2.endMins - eOutMins;
          else if (eOutMins > p2.endMins) p2OvertimeMinutes += (eOutMins - p2.endMins);
        } else {
          eveningIn = ePunches[0];
          eveningOut = ePunches.length > 1 ? ePunches[ePunches.length - 1] : ePunches[0];
          const eInMins = parseMinutes(eveningIn);
          if (eInMins > p2.startMins + p2.lateGrace) totalLateMinutes += eInMins - p2.startMins;
          else if (eInMins < p2.startMins) p2OvertimeMinutes += (p2.startMins - eInMins);
          if (eveningOut && eveningOut !== eveningIn) {
            const eOutMins = parseMinutes(eveningOut);
            totalWorkedMinutes += Math.max(0, eOutMins - eInMins);
            if (eOutMins < p2.endMins - p2.earlyGrace) totalEarlyMinutes += p2.endMins - eOutMins;
            else if (eOutMins > p2.endMins) p2OvertimeMinutes += (eOutMins - p2.endMins);
          } else {
            missingPunchesCount += 1;
            totalWorkedMinutes += (p2.workHours * 60) / 2;
          }
        }
      }
    }
  }

  return {
    morningIn,
    morningOut,
    eveningIn,
    eveningOut,
    totalWorkedMinutes,
    totalLateMinutes,
    totalEarlyMinutes,
    p1OvertimeMinutes,
    p2OvertimeMinutes,
    totalOvertimeMinutes,
    missingPunchesCount,
  };
}
