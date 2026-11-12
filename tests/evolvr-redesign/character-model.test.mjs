import "./ts-loader.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const {
  CHARACTER_STAT_ORDER,
  deriveCharacterBuildAnalysis,
  subtractRecentXp,
} = await import("../../src/lib/character-model.ts");

const stats = (values) =>
  Object.fromEntries(Object.entries(values).map(([key, xp]) => [key, { xp }]));
const zeroRecent = {
  strength: 0,
  endurance: 0,
  discipline: 0,
  physique: 0,
  recovery: 0,
};

test("CHARACTER_STAT_ORDER uses fixed radar axis sequence", () => {
  assert.deepEqual(CHARACTER_STAT_ORDER, [
    "strength",
    "endurance",
    "physique",
    "recovery",
    "discipline",
  ]);
});

test("build analysis finds strongest and least-developed recorded attributes", () => {
  const current = stats({
    strength: 450,
    endurance: 180,
    discipline: 320,
    physique: 80,
    recovery: 120,
  });
  const result = deriveCharacterBuildAnalysis(current, zeroRecent);
  assert.equal(result.strongest, "strength");
  assert.equal(result.developmentFocus, "physique");
  assert.equal(result.fastestGrowing, null);
});

test("fastest-growing attribute uses recent XP, not lifetime total", () => {
  const current = stats({
    strength: 900,
    endurance: 200,
    discipline: 500,
    physique: 80,
    recovery: 120,
  });
  const recent = {
    strength: 10,
    endurance: 85,
    discipline: 30,
    physique: 0,
    recovery: 5,
  };
  const result = deriveCharacterBuildAnalysis(current, recent);
  assert.equal(result.strongest, "strength");
  assert.equal(result.fastestGrowing, "endurance");
});

test("subtractRecentXp clamps at zero and never produces negative XP", () => {
  const current = stats({
    strength: 100,
    endurance: 40,
    discipline: 20,
    physique: 0,
    recovery: 5,
  });
  const recent = {
    strength: 30,
    endurance: 60,
    discipline: 10,
    physique: 0,
    recovery: 15,
  };
  const previous = subtractRecentXp(current, recent);
  assert.deepEqual(
    previous,
    stats({
      strength: 70,
      endurance: 0,
      discipline: 10,
      physique: 0,
      recovery: 0,
    }),
  );
});

test("archetype distinguishes balanced builds from stat-led builds", () => {
  const balanced = stats({
    strength: 100,
    endurance: 100,
    discipline: 100,
    physique: 100,
    recovery: 100,
  });
  assert.equal(
    deriveCharacterBuildAnalysis(balanced, zeroRecent).archetype,
    "Balanced Adventurer",
  );

  // Level 5 strength (100+283+520+796 = 1699+) vs Level 1 others -> spread >= 4
  const specialized = stats({
    strength: 2000,
    endurance: 0,
    discipline: 0,
    physique: 0,
    recovery: 0,
  });
  assert.equal(
    deriveCharacterBuildAnalysis(specialized, zeroRecent).archetype,
    "Strength-led Adventurer",
  );
});

test("30-day comparison reports accurate level deltas per attribute", () => {
  const current = stats({
    strength: 500,
    endurance: 100,
    discipline: 200,
    physique: 100,
    recovery: 100,
  });
  const recent = {
    strength: 200,
    endurance: 0,
    discipline: 0,
    physique: 0,
    recovery: 0,
  };
  const previous = subtractRecentXp(current, recent);
  const result = deriveCharacterBuildAnalysis(current, recent, previous);
  assert.equal(result.currentLevel.strength, 3);
  assert.equal(result.previousLevel.strength, 2);
  assert.equal(result.levelDelta.strength, 1);
  assert.equal(result.levelDelta.endurance, 0);
});
