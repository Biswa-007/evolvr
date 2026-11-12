import "./ts-loader.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const {
  formatLocalDateKey,
  todayLocalDateKey,
  addDaysToDateKey,
  diffCalendarDays,
  parseDateKey,
} = await import("../../src/lib/date-keys.ts");

test("formatLocalDateKey respects target IANA timezone without UTC ISO drift", () => {
  // 2026-01-01T03:00:00Z is Dec 31, 2025 in New York (UTC-5) and Jan 1, 2026 in Kolkata (UTC+5:30).
  const instant = new Date("2026-01-01T03:00:00.000Z");
  assert.equal(formatLocalDateKey(instant, "UTC"), "2026-01-01");
  assert.equal(formatLocalDateKey(instant, "America/New_York"), "2025-12-31");
  assert.equal(formatLocalDateKey(instant, "Asia/Kolkata"), "2026-01-01");

  // 2026-03-01T20:00:00Z is already March 2 in Tokyo (UTC+9).
  const lateUtc = new Date("2026-03-01T20:00:00.000Z");
  assert.equal(formatLocalDateKey(lateUtc, "Asia/Tokyo"), "2026-03-02");
  assert.equal(formatLocalDateKey(lateUtc, "America/Los_Angeles"), "2026-03-01");
});

test("todayLocalDateKey returns a valid YYYY-MM-DD key", () => {
  const key = todayLocalDateKey("UTC");
  assert.match(key, /^\d{4}-\d{2}-\d{2}$/);
});

test("addDaysToDateKey handles month, year, leap-day, and DST boundaries", () => {
  assert.equal(addDaysToDateKey("2025-12-31", 1), "2026-01-01");
  assert.equal(addDaysToDateKey("2026-01-01", -1), "2025-12-31");
  assert.equal(addDaysToDateKey("2024-02-28", 1), "2024-02-29");
  assert.equal(addDaysToDateKey("2024-02-29", 1), "2024-03-01");
  assert.equal(addDaysToDateKey("2025-02-28", 1), "2025-03-01");
  assert.equal(addDaysToDateKey("2026-03-08", 1), "2026-03-09");
  assert.equal(addDaysToDateKey("2026-11-01", 1), "2026-11-02");
});

test("diffCalendarDays and parseDateKey validate real calendar dates", () => {
  assert.equal(diffCalendarDays("2024-02-28", "2024-03-01"), 2);
  assert.equal(diffCalendarDays("2025-02-28", "2025-03-01"), 1);
  assert.equal(diffCalendarDays("2026-05-10", "2026-05-07"), -3);
  assert.throws(() => parseDateKey("2024-02-30"));
  assert.throws(() => parseDateKey("2025-02-29"));
  assert.throws(() => parseDateKey("2025-2-9"));
});
