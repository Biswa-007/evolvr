import { addDaysToDateKey, diffCalendarDays, parseDateKey } from "./date-keys";

export type JourneyStat =
  | "strength"
  | "discipline"
  | "endurance"
  | "physique"
  | "recovery";
export type JourneyFilter = JourneyStat | "all";

export interface CalendarCell {
  date: string;
  inYear: boolean;
}

export interface CalendarModel {
  cells: CalendarCell[];
  monthLabels: { label: string; week: number }[];
  weekCount: number;
}

/** Monday-first contribution-calendar grid, including leap years that need 54 columns. */
export function buildCalendarModel(year: number, locale?: string): CalendarModel {
  const jan1Key = `${String(year).padStart(4, "0")}-01-01`;
  const jan1Utc = new Date(Date.UTC(year, 0, 1));
  const offset = (jan1Utc.getUTCDay() + 6) % 7; // Mon = 0 .. Sun = 6
  const daysInYear = Math.round(
    (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000,
  );
  const weekCount = Math.ceil((offset + daysInYear) / 7);
  const cells: CalendarCell[] = [];

  for (let index = 0; index < weekCount * 7; index += 1) {
    const dateKey = addDaysToDateKey(jan1Key, index - offset);
    const { year: cellYear } = parseDateKey(dateKey);
    cells.push({ date: dateKey, inYear: cellYear === year });
  }

  const monthLabels: CalendarModel["monthLabels"] = [];
  let lastMonth = -1;
  cells.forEach((cell, index) => {
    if (!cell.inYear) return;
    const { year: cellYear, month, day } = parseDateKey(cell.date);
    if (month !== lastMonth && day <= 7) {
      const labelDate = new Date(Date.UTC(cellYear, month - 1, day, 12));
      monthLabels.push({
        label: labelDate.toLocaleDateString(locale, {
          month: "short",
          timeZone: "UTC",
        }),
        week: Math.floor(index / 7),
      });
      lastMonth = month;
    }
  });

  return { cells, monthLabels, weekCount };
}

/**
 * A day tile can show multiple categories at once. Filtering isolates one stat;
 * the unfiltered state splits the tile by each category's share of XP.
 */
export function activityTileBackground(
  byStat: Record<JourneyStat, number>,
  presence: boolean,
  filter: JourneyFilter,
  order: readonly JourneyStat[],
  colors: Record<JourneyStat, string>,
): string {
  const active = order
    .map((stat) => ({ stat, amount: Math.max(0, byStat[stat] ?? 0) }))
    .filter((item) => item.amount > 0);

  if (filter !== "all") {
    const amount = Math.max(0, byStat[filter] ?? 0);
    return amount > 0 ? colors[filter] : presence ? "#343b48" : "#202631";
  }

  if (active.length === 0) return presence ? "#343b48" : "#202631";
  if (active.length === 1) return colors[active[0].stat];

  const total = active.reduce((sum, item) => sum + item.amount, 0);
  let cursor = 0;
  const stops = active.map(({ stat, amount }) => {
    const start = (cursor / total) * 100;
    cursor += amount;
    const end = (cursor / total) * 100;
    return `${colors[stat]} ${start.toFixed(2)}% ${end.toFixed(2)}%`;
  });

  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

/** Counts calendar days that have either recorded XP or a presence login. */
export function countTrackedDays<T extends { xp: number; presence: boolean }>(
  days: T[],
): number {
  return days.filter((day) => day.xp > 0 || day.presence).length;
}

/**
 * Computes presence streaks purely from recorded YYYY-MM-DD presence dates and
 * the caller's local `todayKey`. Never fabricates missing days or awards XP.
 * Current streak stays active if today or yesterday is present.
 */
export function computePresenceStreaks(
  presenceDates: string[],
  todayKey: string,
): { current_streak: number; longest_streak: number; active_days: number } {
  parseDateKey(todayKey);

  const uniqueDates = new Set<string>();
  for (const raw of presenceDates) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim();
    try {
      parseDateKey(trimmed);
      uniqueDates.add(trimmed);
    } catch {
      // Skip malformed date strings rather than failing the calculation.
    }
  }

  if (uniqueDates.size === 0) {
    return { current_streak: 0, longest_streak: 0, active_days: 0 };
  }

  const yesterdayKey = addDaysToDateKey(todayKey, -1);
  let currentStreak = 0;
  let anchor: string | null = null;
  if (uniqueDates.has(todayKey)) {
    anchor = todayKey;
  } else if (uniqueDates.has(yesterdayKey)) {
    anchor = yesterdayKey;
  }

  if (anchor !== null) {
    let cursor = anchor;
    while (uniqueDates.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysToDateKey(cursor, -1);
    }
  }

  const sortedDates = Array.from(uniqueDates).sort();
  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < sortedDates.length; i += 1) {
    if (i === 0) {
      run = 1;
    } else if (diffCalendarDays(sortedDates[i - 1], sortedDates[i]) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) {
      longestStreak = run;
    }
  }

  return {
    current_streak: currentStreak,
    longest_streak: longestStreak,
    active_days: uniqueDates.size,
  };
}
