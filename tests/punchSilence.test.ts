import { describe, expect, it } from 'vitest';
import { hoursWithoutDaysOff, PUNCH_SILENCE_ALERT_HOURS } from '../src/utils/punchSilence';

const at = (iso: string) => new Date(`${iso}+02:00`).getTime();

describe('hoursWithoutDaysOff', () => {
  it('counts plain hours on working days', () => {
    expect(hoursWithoutDaysOff(at('2026-12-21T18:00:00'), at('2026-12-22T09:00:00'), ['Friday'])).toBe(15);
  });

  it('leaves the day off out, by Libya midnight', () => {
    // Thursday 18:00 to Saturday 09:00, Friday off
    const hours = hoursWithoutDaysOff(at('2026-12-24T18:00:00'), at('2026-12-26T09:00:00'), ['Friday']);
    expect(hours).toBe(15);
    expect(hours).toBeLessThan(PUNCH_SILENCE_ALERT_HOURS);
  });

  it('passes the limit after a silent working day', () => {
    expect(
      hoursWithoutDaysOff(at('2026-12-21T18:00:00'), at('2026-12-22T19:00:00'), ['Friday']),
    ).toBeGreaterThan(PUNCH_SILENCE_ALERT_HOURS);
  });

  it('is zero when the last punch is not in the past', () => {
    expect(hoursWithoutDaysOff(at('2026-12-22T09:00:00'), at('2026-12-22T09:00:00'))).toBe(0);
    expect(hoursWithoutDaysOff(at('2026-12-23T09:00:00'), at('2026-12-22T09:00:00'))).toBe(0);
  });
});
