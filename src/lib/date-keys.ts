const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Parses and validates a YYYY-MM-DD calendar date key.
 * Rejects malformed strings and impossible calendar dates (e.g. 2024-02-30).
 */
export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const match = DATE_KEY_PATTERN.exec(dateKey.trim());
  if (!match) {
    throw new Error(`Invalid date key "${dateKey}": expected YYYY-MM-DD`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${dateKey}"`);
  }
  return { year, month, day };
}

/**
 * Formats a Date as a local calendar YYYY-MM-DD key without UTC ISO drift.
 * When an IANA `timeZone` is supplied, uses Intl.DateTimeFormat("en-CA", ...).
 */
export function formatLocalDateKey(date: Date = new Date(), timeZone?: string): string {
  const tz = timeZone?.trim();
  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(date);
      const getPart = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((item) => item.type === type)?.value;
      const year = getPart("year");
      const month = getPart("month");
      const day = getPart("day");
      if (year && month && day) {
        return `${year}-${month}-${day}`;
      }
    } catch {
      // Fall back to system-local date when an unrecognized timezone is provided.
    }
  }
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Returns today's local YYYY-MM-DD key for the given IANA timezone (or local runtime timezone). */
export function todayLocalDateKey(timeZone?: string): string {
  return formatLocalDateKey(new Date(), timeZone);
}

/**
 * Shifts a YYYY-MM-DD key by `deltaDays` using pure calendar arithmetic
 * so daylight-saving transitions never cause off-by-one drift.
 */
export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const shifted = new Date(Date.UTC(year, month - 1, day + Math.trunc(deltaDays)));
  return `${String(shifted.getUTCFullYear()).padStart(4, "0")}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

/** Returns the signed number of calendar days from `fromKey` to `toKey`. */
export function diffCalendarDays(fromKey: string, toKey: string): number {
  const from = parseDateKey(fromKey);
  const to = parseDateKey(toKey);
  const fromUtc = Date.UTC(from.year, from.month - 1, from.day);
  const toUtc = Date.UTC(to.year, to.month - 1, to.day);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}
