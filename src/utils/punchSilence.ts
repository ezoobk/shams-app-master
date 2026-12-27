/** Working hours without a new fingerprint punch before the company admin is told. */
export const PUNCH_SILENCE_ALERT_HOURS = 24;

const HOUR_MS = 60 * 60 * 1000;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Libya has no daylight saving time. */
const LIBYA_OFFSET_MS = 2 * HOUR_MS;

/** Hours between two moments, leaving out the company's days off (Libya time). */
export function hoursWithoutDaysOff(fromMs: number, toMs: number, weekendDays: readonly string[] = []): number {
  if (!(toMs > fromMs)) return 0;
  const daysOff = new Set(weekendDays);
  // More than two months of silence is an alert whatever the days off are.
  let cursor = Math.max(fromMs, toMs - 60 * 24 * HOUR_MS);
  let total = 0;
  while (cursor < toMs) {
    const local = new Date(cursor + LIBYA_OFFSET_MS);
    const nextMidnight =
      Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) - LIBYA_OFFSET_MS;
    const end = Math.min(nextMidnight, toMs);
    if (!daysOff.has(DAY_NAMES[local.getUTCDay()])) total += end - cursor;
    cursor = end;
  }
  return total / HOUR_MS;
}
