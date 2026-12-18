import { describe, expect, it } from 'vitest';
import {
  localDateISO,
  localDateTimeISO,
  localYearMonth,
  shiftLocalDate,
  toDateInputValue,
} from '../src/utils/localDate';

describe('local dates', () => {
  // 01:30 on 18 December, local time: UTC may still be the 17th.
  const afterMidnight = new Date(2026, 11, 18, 1, 30, 5);

  it("keeps the local day after midnight", () => {
    expect(localDateISO(afterMidnight)).toBe('2026-12-18');
    expect(localYearMonth(new Date(2027, 0, 1, 0, 15))).toBe('2027-01');
  });

  it('gives a zone-less local timestamp whose first 10 characters are the local day', () => {
    const s = localDateTimeISO(afterMidnight);
    expect(s).toBe('2026-12-18T01:30:05');
    expect(s.slice(0, 10)).toBe('2026-12-18');
  });

  it('turns stored dates into date input values', () => {
    expect(toDateInputValue('2026-12-18')).toBe('2026-12-18');
    expect(toDateInputValue('2026-12-18T01:30:05')).toBe('2026-12-18');
    expect(toDateInputValue(afterMidnight.toISOString())).toBe('2026-12-18');
    expect(toDateInputValue('')).toBe('');
    expect(toDateInputValue(null)).toBe('');
  });

  it('shifts across months and years', () => {
    expect(shiftLocalDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftLocalDate('2026-03-01', -1)).toBe('2026-02-28');
  });
});
