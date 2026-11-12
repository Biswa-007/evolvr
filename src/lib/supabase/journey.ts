import { addDaysToDateKey, formatLocalDateKey, todayLocalDateKey } from "@/lib/date-keys";
import { computePresenceStreaks } from "@/lib/journey-model";
import { createClient } from "@/lib/supabase/client";
import type { StatType } from "@/lib/types";

export const JOURNEY_STAT_ORDER: StatType[] = [
  "strength",
  "endurance",
  "physique",
  "recovery",
  "discipline",
];

export interface JourneyDay {
  date: string;
  xp: number;
  events: number;
  presence: boolean;
  byStat: Record<StatType, number>;
}

export interface PresenceMetrics {
  current_streak: number;
  longest_streak: number;
  active_days: number;
}

function emptyStatMap(): Record<StatType, number> {
  return Object.fromEntries(
    JOURNEY_STAT_ORDER.map((stat) => [stat, 0]),
  ) as Record<StatType, number>;
}

/**
 * Fetches every day of `year`, bucketing xp_events in the caller's local IANA
 * timezone and merging daily_presence rows gracefully if migration 0011 is applied.
 */
export async function fetchJourneyDays(year: number): Promise<JourneyDay[]> {
  const supabase = createClient();
  const from = `${year}-01-01`;
  const to = `${year + 1}-01-01`;
  // Fetch a two-day UTC margin so late-evening / early-morning events near Jan 1
  // bucket onto the user's true local calendar date.
  const fromIso = `${year - 1}-12-30T00:00:00.000Z`;
  const toIso = `${year + 1}-01-02T00:00:00.000Z`;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  const [{ data: events, error }, { data: presence, error: presenceError }] =
    await Promise.all([
      supabase
        .from("xp_events")
        .select("stat_type, amount, created_at")
        .gte("created_at", fromIso)
        .lt("created_at", toIso)
        .order("created_at", { ascending: true }),
      supabase
        .from("daily_presence")
        .select("presence_date")
        .gte("presence_date", from)
        .lt("presence_date", to),
    ]);

  if (error) throw error;
  if (presenceError) {
    console.info(
      "Presence-only heatmap tiles will appear after migration 0011 is applied.",
    );
  }

  const buckets = new Map<string, JourneyDay>();
  const makeDay = (date: string): JourneyDay => {
    const existing = buckets.get(date);
    if (existing) return existing;
    const day: JourneyDay = {
      date,
      xp: 0,
      events: 0,
      presence: false,
      byStat: emptyStatMap(),
    };
    buckets.set(date, day);
    return day;
  };

  for (const row of events ?? []) {
    const date = formatLocalDateKey(new Date(String(row.created_at)), timeZone);
    if (!date.startsWith(`${year}-`)) continue;
    const statType = row.stat_type as StatType;
    if (!JOURNEY_STAT_ORDER.includes(statType)) continue;
    const day = makeDay(date);
    const amount = Number(row.amount ?? 0);
    day.xp += amount;
    day.events += 1;
    day.byStat[statType] += amount;
  }

  for (const row of presence ?? []) {
    if (row.presence_date) {
      makeDay(String(row.presence_date)).presence = true;
    }
  }

  const daysInYear = Math.round(
    (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000,
  );
  const jan1Key = `${String(year).padStart(4, "0")}-01-01`;
  const days: JourneyDay[] = [];
  for (let i = 0; i < daysInYear; i += 1) {
    const key = addDaysToDateKey(jan1Key, i);
    days.push(
      buckets.get(key) ?? {
        date: key,
        xp: 0,
        events: 0,
        presence: false,
        byStat: emptyStatMap(),
      },
    );
  }

  return days;
}

/**
 * Computes presence streak metrics from recorded `daily_presence` rows.
 * Returns null gracefully when migration 0011 has not been applied yet.
 */
export async function fetchPresenceMetrics(): Promise<PresenceMetrics | null> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("daily_presence")
      .select("presence_date")
      .order("presence_date", { ascending: true });

    if (error) {
      console.info(
        "Daily presence tracking is not enabled yet. Apply migration 0011 to activate it.",
      );
      return null;
    }

    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    const todayKey = todayLocalDateKey(timeZone);
    const dates = (data ?? []).map((row) => String(row.presence_date));
    return computePresenceStreaks(dates, todayKey);
  } catch {
    return null;
  }
}
