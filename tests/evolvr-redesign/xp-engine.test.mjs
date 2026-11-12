import "./ts-loader.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const {
  xpRequiredForLevel,
  levelFromXp,
  characterLevelFromStats,
  rankFromLevel,
  XP_REWARDS,
  countConsecutiveSlackDays,
  slackSeverity,
} = await import("../../src/lib/xp-engine.ts");

test("xpRequiredForLevel matches round(100 * level^1.5)", () => {
  assert.equal(xpRequiredForLevel(1), 100);
  assert.equal(xpRequiredForLevel(2), 283);
  assert.equal(xpRequiredForLevel(3), 520);
  assert.equal(xpRequiredForLevel(5), 1118);
  assert.equal(xpRequiredForLevel(10), 3162);
});

test("levelFromXp handles exact level boundaries", () => {
  assert.deepEqual(levelFromXp(0), { level: 1, xpIntoLevel: 0, xpForNextLevel: 100 });
  assert.deepEqual(levelFromXp(99), { level: 1, xpIntoLevel: 99, xpForNextLevel: 100 });
  assert.deepEqual(levelFromXp(100), { level: 2, xpIntoLevel: 0, xpForNextLevel: 283 });
  assert.deepEqual(levelFromXp(382), { level: 2, xpIntoLevel: 282, xpForNextLevel: 283 });
  assert.deepEqual(levelFromXp(383), { level: 3, xpIntoLevel: 0, xpForNextLevel: 520 });
});

test("characterLevelFromStats floors average and enforces minimum level 1", () => {
  assert.equal(characterLevelFromStats([]), 1);
  assert.equal(characterLevelFromStats([1, 1, 1, 1, 1]), 1);
  assert.equal(characterLevelFromStats([5, 6, 6, 6, 6]), 5);
  assert.equal(characterLevelFromStats([6, 6, 6, 6, 6]), 6);
});

test("rankFromLevel maps all tier boundaries accurately", () => {
  assert.equal(rankFromLevel(1).rank, "Novice");
  assert.equal(rankFromLevel(5).rank, "Novice");
  assert.equal(rankFromLevel(6).rank, "Iron Disciple");
  assert.equal(rankFromLevel(10).rank, "Iron Disciple");
  assert.equal(rankFromLevel(11).rank, "Bronze Hunter");
  assert.equal(rankFromLevel(20).rank, "Bronze Hunter");
  assert.equal(rankFromLevel(21).rank, "Silver Warrior");
  assert.equal(rankFromLevel(35).rank, "Silver Warrior");
  assert.equal(rankFromLevel(36).rank, "Gold Titan");
  assert.equal(rankFromLevel(50).rank, "Gold Titan");
  assert.equal(rankFromLevel(51).rank, "Ascended Alpha");
});

test("task XP rewards and slack thresholds remain consistent", () => {
  assert.deepEqual(XP_REWARDS, { small: 10, medium: 30, hard: 75, major: 150 });
  assert.equal(
    countConsecutiveSlackDays([
      { date: "2026-05-01", xp: 60 },
      { date: "2026-05-02", xp: 20 },
      { date: "2026-05-03", xp: 0 },
    ]),
    2,
  );
  assert.equal(slackSeverity(1), "none");
  assert.equal(slackSeverity(2), "caution");
  assert.equal(slackSeverity(3), "danger");
});
