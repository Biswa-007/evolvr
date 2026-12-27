import "./ts-loader.mjs";
import test from "node:test";
import assert from "node:assert/strict";

const {
  buildCalendarModel,
  activityTileBackground,
  countTrackedDays,
  computePresenceStreaks,
} = await import("../../src/lib/journey-model.ts");

const order = ["strength", "endurance", "physique", "recovery", "discipline"];
const colors = {
  strength: "#EF8651",
  endurance: "#59BFE8",
  physique: "#8BCC68",
  recovery: "#C58ADD",
  discipline: "#E9BC4F",
};

for (const year of [2023, 2024, 2025, 2026]) {
  test(`calendar ${year} includes every date exactly once with valid week grid`, () => {
    const model = buildCalendarModel(year, "en-US");
    const inYear = model.cells.filter((cell) => cell.inYear);
    const daysInYear =
      (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
    assert.equal(inYear.length, daysInYear);
    assert.equal(new Set(inYear.map((cell) => cell.date)).size, daysInYear);
    assert.equal(model.cells.length, model.weekCount * 7);
    assert.ok(model.weekCount >= 52 && model.weekCount <= 54);
    assert.equal(model.monthLabels.length, 12);
  });
}

test("Jan 1 weekday offsets place Jan 1 in the Monday-first row index", () => {
  // 2024-01-01 is Monday (row 0), 2026-01-01 is Thursday (row 3)
  const model2024 = buildCalendarModel(2024, "en-US");
  assert.equal(model2024.cells[0].date, "2024-01-01");
  assert.equal(model2024.cells[0].inYear, true);
  assert.equal(model2024.weekCount, 53);

  const model2026 = buildCalendarModel(2026, "en-US");
  assert.equal(model2026.cells[0].inYear, false);
  assert.equal(model2026.cells[1].inYear, false);
  assert.equal(model2026.cells[2].inYear, false);
  assert.equal(model2026.cells[3].date, "2026-01-01");
  assert.equal(model2026.cells[3].inYear, true);
  assert.equal(model2026.weekCount, 53);
});

test("leap year beginning Sunday uses 54 week columns without dropping Dec 31", () => {
  const model = buildCalendarModel(2012, "en-US");
  assert.equal(model.weekCount, 54);
  assert.equal(model.cells[6].date, "2012-01-01");
  assert.ok(
    model.cells.some((cell) => cell.date === "2012-12-31" && cell.inYear),
  );
});

test("all-activity tile splits by the proportions of recorded XP categories", () => {
  const gradient = activityTileBackground(
    { strength: 60, endurance: 40, physique: 0, recovery: 0, discipline: 0 },
    true,
    "all",
    order,
    colors,
  );
  assert.match(gradient, /^linear-gradient\(90deg,/);
  assert.match(gradient, /#EF8651 0\.00% 60\.00%/);
  assert.match(gradient, /#59BFE8 60\.00% 100\.00%/);
});

test("category filter isolates one stat and distinguishes presence-only vs empty", () => {
  assert.equal(
    activityTileBackground(
      { strength: 1, endurance: 5, physique: 0, recovery: 0, discipline: 0 },
      true,
      "strength",
      order,
      colors,
    ),
    "#EF8651",
  );
  assert.equal(
    activityTileBackground(
      { strength: 0, endurance: 50, physique: 0, recovery: 0, discipline: 0 },
      true,
      "strength",
      order,
      colors,
    ),
    "#343b48",
  );
  assert.equal(
    activityTileBackground(
      { strength: 0, endurance: 50, physique: 0, recovery: 0, discipline: 0 },
      false,
      "strength",
      order,
      colors,
    ),
    "#202631",
  );
  assert.equal(
    activityTileBackground(
      { strength: 0, endurance: 0, physique: 0, recovery: 0, discipline: 0 },
      true,
      "all",
      order,
      colors,
    ),
    "#343b48",
  );
  assert.equal(
    activityTileBackground(
      { strength: 0, endurance: 0, physique: 0, recovery: 0, discipline: 0 },
      false,
      "all",
      order,
      colors,
    ),
    "#202631",
  );
});

test("countTrackedDays includes both activity and presence-only days", () => {
  assert.equal(
    countTrackedDays([
      { xp: 20, presence: true },
      { xp: 0, presence: true },
      { xp: 0, presence: false },
      { xp: 10, presence: false },
    ]),
    3,
  );
});

test("computePresenceStreaks handles empty, today, yesterday, gaps, duplicates, and longest runs", () => {
  assert.deepEqual(computePresenceStreaks([], "2026-05-10"), {
    current_streak: 0,
    longest_streak: 0,
    active_days: 0,
  });

  // Active streak including today across month boundary
  assert.deepEqual(
    computePresenceStreaks(
      ["2026-04-29", "2026-04-30", "2026-05-01", "2026-05-02"],
      "2026-05-02",
    ),
    {
      current_streak: 4,
      longest_streak: 4,
      active_days: 4,
    },
  );

  // Active streak anchored on yesterday when user hasn't opened app today yet
  assert.deepEqual(
    computePresenceStreaks(
      ["2026-05-08", "2026-05-09"],
      "2026-05-10",
    ),
    {
      current_streak: 2,
      longest_streak: 2,
      active_days: 2,
    },
  );

  // Missed yesterday breaks current streak, preserves longest run & active days
  assert.deepEqual(
    computePresenceStreaks(
      [
        "2024-02-28",
        "2024-02-29",
        "2024-03-01",
        "2024-03-02",
        "2026-05-08",
        "2026-05-08",
      ],
      "2026-05-10",
    ),
    {
      current_streak: 0,
      longest_streak: 4,
      active_days: 5,
    },
  );

  // Unsorted dates with an older longer run and a newer 2-day run ending today
  assert.deepEqual(
    computePresenceStreaks(
      [
        "2026-05-10",
        "2025-12-31",
        "2026-01-02",
        "2026-01-01",
        "2026-05-09",
      ],
      "2026-05-10",
    ),
    {
      current_streak: 2,
      longest_streak: 3,
      active_days: 5,
    },
  );
});
