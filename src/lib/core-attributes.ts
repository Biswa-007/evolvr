export const CORE_ATTRIBUTE_KEYS = [
  "strength",
  "endurance",
  "dexterity",
  "intellect",
  "discipline",
] as const;

export type CoreAttributeKey = (typeof CORE_ATTRIBUTE_KEYS)[number];
export type CoreAttributeMap = Record<CoreAttributeKey, number>;
export type CoreAttributeWeights = Partial<Record<CoreAttributeKey, number>>;

/**
 * Planned XP split presets for the future 5 core RPG attributes
 * (STR / END / DEX / INT / DIS). Completely independent from legacy `stats`;
 * legacy `physique` and `recovery` rows are never relabeled or overwritten.
 */
export const ACTIVITY_XP_SPLITS = {
  strength: { strength: 80, discipline: 20 },
  cardio: { endurance: 80, discipline: 20 },
  sport: { dexterity: 70, endurance: 30 },
  study: { intellect: 80, discipline: 20 },
  discipline: { discipline: 100 },
} as const satisfies Record<string, CoreAttributeWeights>;

/** Returns the standard 80/20 (or 100% DIS) split for a general task's chosen primary attribute. */
export function generalTaskSplit(primary: CoreAttributeKey): CoreAttributeWeights {
  if (primary === "discipline") {
    return { discipline: 100 };
  }
  return { [primary]: 80, discipline: 20 };
}

const WEIGHT_SCALE = 1_000_000_000;

/**
 * Deterministically allocates an integer `totalXp` across `CORE_ATTRIBUTE_KEYS`
 * using the largest-remainder (Hamilton) method so the allocated integer slices
 * ALWAYS sum strictly to `totalXp`. Ties break by `CORE_ATTRIBUTE_KEYS` order.
 */
export function allocateCoreAttributeXp(
  totalXp: number,
  weights: CoreAttributeWeights,
): CoreAttributeMap {
  if (!Number.isInteger(totalXp) || totalXp < 0) {
    throw new RangeError(`totalXp must be a non-negative integer, received ${String(totalXp)}`);
  }

  if (!weights || typeof weights !== "object") {
    throw new TypeError("weights must be a non-null object");
  }

  const allowedKeys = new Set<string>(CORE_ATTRIBUTE_KEYS);
  for (const key of Object.keys(weights)) {
    if (!allowedKeys.has(key)) {
      throw new RangeError(`Unknown core attribute key "${key}"`);
    }
  }

  const entries: { key: CoreAttributeKey; scaledWeight: bigint }[] = [];
  let totalScaledWeight = BigInt(0);

  for (const key of CORE_ATTRIBUTE_KEYS) {
    const raw = weights[key];
    if (raw === undefined) continue;
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
      throw new RangeError(`Invalid weight for "${key}": ${String(raw)}`);
    }
    if (raw === 0) continue;
    const scaled = BigInt(Math.round(raw * WEIGHT_SCALE));
    if (scaled <= BigInt(0)) {
      throw new RangeError(`Weight for "${key}" is too small to scale deterministically`);
    }
    entries.push({ key, scaledWeight: scaled });
    totalScaledWeight += scaled;
  }

  if (totalScaledWeight <= BigInt(0) || entries.length === 0) {
    throw new RangeError("weights must include at least one positive attribute weight");
  }

  const result: CoreAttributeMap = {
    strength: 0,
    endurance: 0,
    dexterity: 0,
    intellect: 0,
    discipline: 0,
  };

  if (totalXp === 0) {
    return result;
  }

  const totalBig = BigInt(totalXp);
  const remainders: { key: CoreAttributeKey; remainder: bigint; orderIndex: number }[] = [];
  let assignedSum = 0;

  entries.forEach((entry, orderIndex) => {
    const numerator = totalBig * entry.scaledWeight;
    const base = Number(numerator / totalScaledWeight);
    const remainder = numerator % totalScaledWeight;
    result[entry.key] = base;
    assignedSum += base;
    remainders.push({ key: entry.key, remainder, orderIndex });
  });

  const leftover = totalXp - assignedSum;
  remainders.sort((a, b) => {
    if (b.remainder > a.remainder) return 1;
    if (b.remainder < a.remainder) return -1;
    return a.orderIndex - b.orderIndex;
  });

  for (let i = 0; i < leftover; i += 1) {
    const target = remainders[i % remainders.length];
    result[target.key] += 1;
  }

  return result;
}

/**
 * Planned global level curve: XP needed to advance from `level` to `level + 1`
 * equals `100 + 25 * (level - 1)`.
 */
export function coreGlobalXpForNextLevel(level: number): number {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`level must be an integer >= 1, received ${String(level)}`);
  }
  return 100 + 25 * (level - 1);
}

/** Derives global level and progress within that level from total core XP. */
export function coreGlobalLevelFromXp(totalXp: number): {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
} {
  if (typeof totalXp !== "number" || !Number.isFinite(totalXp) || totalXp < 0) {
    throw new RangeError(`totalXp must be a finite non-negative number, received ${String(totalXp)}`);
  }

  let level = 1;
  let remaining = Math.floor(totalXp);
  let needed = coreGlobalXpForNextLevel(level);

  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = coreGlobalXpForNextLevel(level);
  }

  return {
    level,
    xpIntoLevel: remaining,
    xpForNextLevel: needed,
  };
}
