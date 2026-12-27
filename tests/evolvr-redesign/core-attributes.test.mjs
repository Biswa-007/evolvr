import "./ts-loader.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const {
  CORE_ATTRIBUTE_KEYS,
  ACTIVITY_XP_SPLITS,
  generalTaskSplit,
  allocateCoreAttributeXp,
  coreGlobalXpForNextLevel,
  coreGlobalLevelFromXp,
} = await import("../../src/lib/core-attributes.ts");

function sumAllocated(map) {
  return Object.values(map).reduce((acc, value) => acc + value, 0);
}

test("CORE_ATTRIBUTE_KEYS defines the 5 planned core attributes", () => {
  assert.deepEqual(CORE_ATTRIBUTE_KEYS, [
    "strength",
    "endurance",
    "dexterity",
    "intellect",
    "discipline",
  ]);
});

test("ACTIVITY_XP_SPLITS and generalTaskSplit match planned allocations", () => {
  assert.deepEqual(ACTIVITY_XP_SPLITS.strength, {
    strength: 80,
    discipline: 20,
  });
  assert.deepEqual(ACTIVITY_XP_SPLITS.cardio, {
    endurance: 80,
    discipline: 20,
  });
  assert.deepEqual(ACTIVITY_XP_SPLITS.sport, {
    dexterity: 70,
    endurance: 30,
  });
  assert.deepEqual(ACTIVITY_XP_SPLITS.study, {
    intellect: 80,
    discipline: 20,
  });
  assert.deepEqual(ACTIVITY_XP_SPLITS.discipline, {
    discipline: 100,
  });
  assert.deepEqual(generalTaskSplit("intellect"), {
    intellect: 80,
    discipline: 20,
  });
  assert.deepEqual(generalTaskSplit("discipline"), {
    discipline: 100,
  });
});

test("allocateCoreAttributeXp handles exact splits and zero XP cleanly", () => {
  assert.deepEqual(allocateCoreAttributeXp(100, ACTIVITY_XP_SPLITS.strength), {
    strength: 80,
    endurance: 0,
    dexterity: 0,
    intellect: 0,
    discipline: 20,
  });
  assert.deepEqual(allocateCoreAttributeXp(100, ACTIVITY_XP_SPLITS.sport), {
    strength: 0,
    endurance: 30,
    dexterity: 70,
    intellect: 0,
    discipline: 0,
  });
  assert.deepEqual(allocateCoreAttributeXp(0, ACTIVITY_XP_SPLITS.study), {
    strength: 0,
    endurance: 0,
    dexterity: 0,
    intellect: 0,
    discipline: 0,
  });
});

test("allocateCoreAttributeXp assigns odd remainders deterministically and preserves total sum", () => {
  // 7 * 80% = 5.6, 7 * 20% = 1.4 -> 6 STR, 1 DIS
  const split7 = allocateCoreAttributeXp(7, ACTIVITY_XP_SPLITS.strength);
  assert.deepEqual(split7, {
    strength: 6,
    endurance: 0,
    dexterity: 0,
    intellect: 0,
    discipline: 1,
  });
  assert.equal(sumAllocated(split7), 7);

  // 1 XP across 80/20 goes to the larger share
  const split1 = allocateCoreAttributeXp(1, ACTIVITY_XP_SPLITS.cardio);
  assert.equal(split1.endurance, 1);
  assert.equal(split1.discipline, 0);
  assert.equal(sumAllocated(split1), 1);

  // Equal 3-way split on 10 XP breaks ties deterministically by CORE_ATTRIBUTE_KEYS order
  const threeWay = allocateCoreAttributeXp(10, {
    strength: 1,
    endurance: 1,
    dexterity: 1,
  });
  assert.deepEqual(threeWay, {
    strength: 4,
    endurance: 3,
    dexterity: 3,
    intellect: 0,
    discipline: 0,
  });
  assert.equal(sumAllocated(threeWay), 10);

  // Fuzz every total from 0..103 across all presets + fractional weights (e.g. 0.29 / 0.71)
  const presets = [
    ...Object.values(ACTIVITY_XP_SPLITS),
    { strength: 0.29, discipline: 0.71 },
    { strength: 3, endurance: 5, dexterity: 7, intellect: 11, discipline: 13 },
  ];
  for (const weights of presets) {
    for (let total = 0; total <= 103; total += 1) {
      const allocated = allocateCoreAttributeXp(total, weights);
      assert.equal(sumAllocated(allocated), total);
      for (const key of CORE_ATTRIBUTE_KEYS) {
        assert.ok(Number.isInteger(allocated[key]) && allocated[key] >= 0);
      }
    }
  }
});

test("allocateCoreAttributeXp rejects negative XP, non-integers, and invalid weights", () => {
  assert.throws(() => allocateCoreAttributeXp(-1, ACTIVITY_XP_SPLITS.strength));
  assert.throws(() => allocateCoreAttributeXp(10.5, ACTIVITY_XP_SPLITS.strength));
  assert.throws(() => allocateCoreAttributeXp(Number.NaN, ACTIVITY_XP_SPLITS.strength));
  assert.throws(() => allocateCoreAttributeXp(10, {}));
  assert.throws(() => allocateCoreAttributeXp(10, { strength: 0, discipline: 0 }));
  assert.throws(() => allocateCoreAttributeXp(10, { strength: -10, discipline: 100 }));
  assert.throws(() => allocateCoreAttributeXp(0, {}));
  assert.throws(() => allocateCoreAttributeXp(10, { physique: 100 }));
});

test("coreGlobalXpForNextLevel and coreGlobalLevelFromXp match quadratic curve and exact boundaries", () => {
  // round(100 + 35d + 1.5d^2) where d = level - 1
  assert.equal(coreGlobalXpForNextLevel(1), 100);
  assert.equal(coreGlobalXpForNextLevel(2), 137);
  assert.equal(coreGlobalXpForNextLevel(3), 176);
  assert.equal(coreGlobalXpForNextLevel(5), 264);
  assert.equal(coreGlobalXpForNextLevel(10), 537);
  assert.equal(coreGlobalXpForNextLevel(25), 1804);
  assert.equal(coreGlobalXpForNextLevel(50), 5417);
  assert.equal(coreGlobalXpForNextLevel(51), 5600);

  let prevCost = 0;
  for (let lvl = 1; lvl <= 51; lvl += 1) {
    const cost = coreGlobalXpForNextLevel(lvl);
    assert.ok(cost > prevCost);
    prevCost = cost;
  }

  assert.deepEqual(coreGlobalLevelFromXp(0), {
    level: 1,
    xpIntoLevel: 0,
    xpForNextLevel: 100,
  });
  assert.deepEqual(coreGlobalLevelFromXp(99), {
    level: 1,
    xpIntoLevel: 99,
    xpForNextLevel: 100,
  });
  assert.deepEqual(coreGlobalLevelFromXp(100), {
    level: 2,
    xpIntoLevel: 0,
    xpForNextLevel: 137,
  });
  assert.deepEqual(coreGlobalLevelFromXp(236), {
    level: 2,
    xpIntoLevel: 136,
    xpForNextLevel: 137,
  });
  assert.deepEqual(coreGlobalLevelFromXp(237), {
    level: 3,
    xpIntoLevel: 0,
    xpForNextLevel: 176,
  });

  // Cumulative thresholds from LEVEL_AND_RANK_DESIGN.md
  assert.equal(coreGlobalLevelFromXp(632).level, 5);
  assert.equal(coreGlobalLevelFromXp(2468).level, 10);
  assert.equal(coreGlobalLevelFromXp(18552).level, 25);
  assert.equal(coreGlobalLevelFromXp(103108).level, 50);
  assert.equal(coreGlobalLevelFromXp(108525).level, 51);

  assert.throws(() => coreGlobalXpForNextLevel(0));
  assert.throws(() => coreGlobalLevelFromXp(-5));
});
