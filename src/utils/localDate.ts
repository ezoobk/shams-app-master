/**
 * Dates in the user's own time zone. `toISOString()` is UTC, so between midnight and 2 am in Libya it
 * gives yesterday's date; document dates must come from these helpers instead.
 */
const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` of `d` in local time (today by default). */
export function localDateISO(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `YYYY-MM` of `d` in local time. */
export function localYearMonth(d: Date = new Date()): string {
  return localDateISO(d).slice(0, 7);
}

/**
 * Local `YYYY-MM-DDTHH:mm:ss` with no zone. For a document date that also keeps the time on screen:
 * the server stores its first 10 characters, which are the local day.
 */
export function localDateTimeISO(d: Date = new Date()): string {
  return `${localDateISO(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Value for `<input type="date">` from a stored date (date only, local, or a UTC timestamp). */
export function toDateInputValue(value: string | null | undefined): string {
  if (!value) return '';
  const s = String(value);
  // A date-only or zone-less value already names the local day.
  if (/^\d{4}-\d{2}-\d{2}/.test(s) && !/(Z|[+-]\d{2}:?\d{2})$/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? '' : localDateISO(d);
}

/** Shifts a `YYYY-MM-DD` date by whole days, in local time. */
export function shiftLocalDate(dateStr: string, deltaDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!m) return localDateISO();
  return localDateISO(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
}
