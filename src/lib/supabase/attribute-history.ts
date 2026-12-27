import { createClient } from "@/lib/supabase/client";
import type { StatType } from "@/lib/types";

const STAT_TYPES: StatType[] = [
  "strength",
  "endurance",
  "discipline",
  "physique",
  "recovery",
];

/**
 * XP awarded to each existing legacy stat during the last `days` rolling days.
 * Reads the append-only XP ledger; it never mutates stats or creates rewards.
 */
export async function fetchRecentAttributeXp(
  days = 30,
): Promise<Record<StatType, number>> {
  const supabase = createClient();
  const since = new Date();
  since.setDate(since.getDate() - days);

  const { data, error } = await supabase
    .from("xp_events")
    .select("stat_type, amount, created_at")
    .gte("created_at", since.toISOString());

  if (error) throw error;

  const totals = Object.fromEntries(
    STAT_TYPES.map((stat) => [stat, 0]),
  ) as Record<StatType, number>;

  for (const row of data ?? []) {
    const stat = row.stat_type as StatType;
    if (!STAT_TYPES.includes(stat)) continue;
    totals[stat] += Math.max(0, Number(row.amount ?? 0));
  }

  return totals;
}
