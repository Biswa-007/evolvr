import { levelFromXp, STAT_LABELS } from "./xp-engine";
import type { StatType } from "./types";

export const CHARACTER_STAT_ORDER: StatType[] = [
  "strength",
  "endurance",
  "physique",
  "recovery",
  "discipline",
];

export type StatXpMap = Record<StatType, number>;
export type StatXpSnapshot = Record<StatType, { xp: number }>;

export interface CharacterBuildAnalysis {
  strongest: StatType;
  fastestGrowing: StatType | null;
  developmentFocus: StatType;
  archetype: string;
  currentLevel: Record<StatType, number>;
  previousLevel: Record<StatType, number> | null;
  levelDelta: Record<StatType, number> | null;
}

/** Derive insight labels from recorded XP only; this function never awards XP. */
export function deriveCharacterBuildAnalysis(
  current: StatXpSnapshot,
  recentXp: StatXpMap,
  previous?: StatXpSnapshot,
): CharacterBuildAnalysis {
  const currentLevel = Object.fromEntries(
    CHARACTER_STAT_ORDER.map((stat) => [
      stat,
      levelFromXp(Math.max(0, current[stat]?.xp ?? 0)).level,
    ]),
  ) as Record<StatType, number>;

  const previousLevel = previous
    ? (Object.fromEntries(
        CHARACTER_STAT_ORDER.map((stat) => [
          stat,
          levelFromXp(Math.max(0, previous[stat]?.xp ?? 0)).level,
        ]),
      ) as Record<StatType, number>)
    : null;

  const levelDelta = previousLevel
    ? (Object.fromEntries(
        CHARACTER_STAT_ORDER.map((stat) => [
          stat,
          currentLevel[stat] - previousLevel[stat],
        ]),
      ) as Record<StatType, number>)
    : null;

  const strongest = [...CHARACTER_STAT_ORDER].sort(
    (a, b) =>
      currentLevel[b] - currentLevel[a] ||
      Math.max(0, current[b]?.xp ?? 0) - Math.max(0, current[a]?.xp ?? 0),
  )[0];

  const developmentFocus = [...CHARACTER_STAT_ORDER].sort(
    (a, b) =>
      currentLevel[a] - currentLevel[b] ||
      Math.max(0, current[a]?.xp ?? 0) - Math.max(0, current[b]?.xp ?? 0),
  )[0];

  const recentTotal = CHARACTER_STAT_ORDER.reduce(
    (sum, stat) => sum + Math.max(0, recentXp[stat] ?? 0),
    0,
  );
  const fastestGrowing =
    recentTotal > 0
      ? [...CHARACTER_STAT_ORDER].sort(
          (a, b) => Math.max(0, recentXp[b] ?? 0) - Math.max(0, recentXp[a] ?? 0),
        )[0]
      : null;

  const sortedLevels = CHARACTER_STAT_ORDER.map((stat) => currentLevel[stat]);
  const spread = Math.max(...sortedLevels) - Math.min(...sortedLevels);
  const archetype =
    spread <= 2 ? "Balanced Adventurer" : `${STAT_LABELS[strongest]}-led Adventurer`;

  return {
    strongest,
    fastestGrowing,
    developmentFocus,
    archetype,
    currentLevel,
    previousLevel,
    levelDelta,
  };
}

/** Subtracts non-negative recent XP per attribute from a current snapshot, clamped at 0. */
export function subtractRecentXp(
  current: StatXpSnapshot,
  recentXp: StatXpMap,
): StatXpSnapshot {
  return Object.fromEntries(
    CHARACTER_STAT_ORDER.map((stat) => [
      stat,
      {
        xp: Math.max(
          0,
          Math.max(0, current[stat]?.xp ?? 0) - Math.max(0, recentXp[stat] ?? 0),
        ),
      },
    ]),
  ) as StatXpSnapshot;
}
