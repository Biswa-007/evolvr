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
 * Canonical global level curve (matching `LEVEL_AND_RANK_DESIGN.md` and
 * `supabase/migrations/0013_core_attributes_ledger.sql`):
 * XP needed to advance from `level` to `level + 1` equals
 * `round(100 + 35 * d + 1.5 * d^2)` where `d = level - 1`.
 */
export function coreGlobalXpForNextLevel(level: number): number {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`level must be an integer >= 1, received ${String(level)}`);
  }
  const d = level - 1;
  return Math.round(100 + 35 * d + 1.5 * d * d);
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

/* ---------------- Canonical 5-Attribute Metadata & Dual-Curve Math ---------------- */

export interface CoreAttributeMeta {
  key: CoreAttributeKey;
  code: "STR" | "END" | "DEX" | "INT" | "DIS";
  label: string;
  color: string;
  pixelIcon: "strength" | "endurance" | "dexterity" | "intellect" | "discipline";
  domain: string;
}

/**
 * Clockwise pentagon axis arrangement:
 * STR (top) -> END (upper-right) -> DEX (lower-right) -> INT (lower-left) -> DIS (upper-left)
 */
export const CORE_ATTRIBUTE_META: Record<CoreAttributeKey, CoreAttributeMeta> = {
  strength: {
    key: "strength",
    code: "STR",
    label: "Strength",
    color: "var(--attr-strength)",
    pixelIcon: "strength",
    domain: "Resistance training, calisthenics and physical strength",
  },
  endurance: {
    key: "endurance",
    code: "END",
    label: "Endurance",
    color: "var(--attr-endurance)",
    pixelIcon: "endurance",
    domain: "Running, cycling, walking and cardiovascular endurance",
  },
  dexterity: {
    key: "dexterity",
    code: "DEX",
    label: "Dexterity",
    color: "var(--attr-dexterity)",
    pixelIcon: "dexterity",
    domain: "Football, sports, agility, coordination and mobility",
  },
  intellect: {
    key: "intellect",
    code: "INT",
    label: "Intellect",
    color: "var(--attr-intellect)",
    pixelIcon: "intellect",
    domain: "Studying, reading, learning and knowledge",
  },
  discipline: {
    key: "discipline",
    code: "DIS",
    label: "Discipline",
    color: "var(--attr-discipline)",
    pixelIcon: "discipline",
    domain: "Habits, consistency and meaningful commitments",
  },
};

/**
 * Individual Attribute Level curve from LEVEL_AND_RANK_DESIGN.md:
 * XP needed from A -> A + 1 = round(60 + 20*(A - 1) + 0.8*(A - 1)^2).
 */
export function coreAttributeXpForNextLevel(level: number): number {
  if (!Number.isInteger(level) || level < 1) {
    throw new RangeError(`level must be an integer >= 1, received ${String(level)}`);
  }
  const d = level - 1;
  return Math.round(60 + 20 * d + 0.8 * d * d);
}

/** Derives individual attribute level + progress within that level from total attribute XP. */
export function coreAttributeLevelFromXp(totalXp: number): {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
} {
  if (typeof totalXp !== "number" || !Number.isFinite(totalXp) || totalXp < 0) {
    throw new RangeError(`totalXp must be a finite non-negative number, received ${String(totalXp)}`);
  }

  let level = 1;
  let remaining = Math.floor(totalXp);
  let needed = coreAttributeXpForNextLevel(level);

  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = coreAttributeXpForNextLevel(level);
  }

  return { level, xpIntoLevel: remaining, xpForNextLevel: needed };
}

export interface LegacyLedgerEventInput {
  id: string;
  statType: string;
  amount: number;
  sourceType: "task" | "workout" | "study" | "adjustment";
  sourceTitle: string;
  createdAt: string;
}

export interface CoreContributionEntry {
  id: string;
  title: string;
  sourceType: "task" | "workout" | "study" | "adjustment";
  xpAllocated: number;
  provenanceReason: string;
  createdAt: string;
}

export interface ProjectedCanonicalBuild {
  totals: CoreAttributeMap;
  recent30d: CoreAttributeMap;
  previousTotals: CoreAttributeMap;
  /** True ONLY when at least one real recorded event predates the 30-day cutoff. */
  hasHistoricalBaseline: boolean;
  contributions: Record<CoreAttributeKey, CoreContributionEntry[]>;
  legacyArchive: { physique: number; recovery: number };
}

function emptyCoreMap(): CoreAttributeMap {
  return {
    strength: 0,
    endurance: 0,
    dexterity: 0,
    intellect: 0,
    discipline: 0,
  };
}

/**
 * Deterministic provenance-based projection of real legacy `xp_events` into the
 * canonical five-attribute system (STR / END / DEX / INT / DIS):
 * - `strength` -> 100% STR
 * - `endurance` -> 100% END
 * - `discipline` with `sourceType === 'study'` -> 80% INT / 20% DIS (Hamilton split)
 * - `discipline` with other source types -> 100% DIS
 * - `physique` & `recovery` -> NEVER silently mapped; preserved in `legacyArchive`!
 */
export function projectLegacyEventsToCoreAttributes(
  events: LegacyLedgerEventInput[],
  legacyStats?: { physique?: number; recovery?: number },
  nowMs = Date.now(),
): ProjectedCanonicalBuild {
  const totals = emptyCoreMap();
  const recent30d = emptyCoreMap();
  const contributions: Record<CoreAttributeKey, CoreContributionEntry[]> = {
    strength: [],
    endurance: [],
    dexterity: [],
    intellect: [],
    discipline: [],
  };

  let physiqueSum = 0;
  let recoverySum = 0;
  let hasHistoricalBaseline = false;
  const cutoffMs = nowMs - 30 * 86_400_000;

  for (const event of events) {
    const amount = Math.max(0, Math.floor(Number(event.amount) || 0));
    if (amount <= 0) continue;

    if (event.statType === "physique") {
      physiqueSum += amount;
      continue;
    }
    if (event.statType === "recovery") {
      recoverySum += amount;
      continue;
    }

    let allocation: CoreAttributeMap;
    let provenanceReason: string;
    if (event.statType === "strength") {
      allocation = allocateCoreAttributeXp(amount, { strength: 100 });
      provenanceReason =
        event.sourceType === "workout"
          ? "Explicit resistance workout → 100% STR"
          : "Explicit Strength assignment → 100% STR";
    } else if (event.statType === "endurance") {
      allocation = allocateCoreAttributeXp(amount, { endurance: 100 });
      provenanceReason = "Explicit Endurance assignment → 100% END";
    } else if (event.statType === "discipline" && event.sourceType === "study") {
      allocation = allocateCoreAttributeXp(amount, ACTIVITY_XP_SPLITS.study);
      provenanceReason = "Study session provenance → 80% INT / 20% DIS";
    } else if (event.statType === "discipline") {
      allocation = allocateCoreAttributeXp(amount, { discipline: 100 });
      provenanceReason = "Explicit Discipline assignment → 100% DIS";
    } else {
      continue;
    }

    const eventMs = Date.parse(event.createdAt);
    const isRecent = !Number.isNaN(eventMs) && eventMs >= cutoffMs;
    if (!Number.isNaN(eventMs) && eventMs < cutoffMs) {
      hasHistoricalBaseline = true;
    }

    for (const key of CORE_ATTRIBUTE_KEYS) {
      const slice = allocation[key];
      if (slice <= 0) continue;
      totals[key] += slice;
      if (isRecent) {
        recent30d[key] += slice;
      }
      contributions[key].push({
        id: `${event.id}-${key}`,
        title: event.sourceTitle,
        sourceType: event.sourceType,
        xpAllocated: slice,
        provenanceReason,
        createdAt: event.createdAt,
      });
    }
  }

  const previousTotals = emptyCoreMap();
  for (const key of CORE_ATTRIBUTE_KEYS) {
    previousTotals[key] = Math.max(0, totals[key] - recent30d[key]);
    contributions[key].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  return {
    totals,
    recent30d,
    previousTotals,
    hasHistoricalBaseline,
    contributions,
    legacyArchive: {
      physique: Math.max(physiqueSum, Math.max(0, Math.floor(legacyStats?.physique ?? 0))),
      recovery: Math.max(recoverySum, Math.max(0, Math.floor(legacyStats?.recovery ?? 0))),
    },
  };
}
