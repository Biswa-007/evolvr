import "./ts-loader.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const {
  CORE_ATTRIBUTE_KEYS,
  coreGlobalXpForNextLevel,
  coreGlobalLevelFromXp,
  coreAttributeXpForNextLevel,
  coreAttributeLevelFromXp,
  projectLegacyEventsToCoreAttributes,
} = await import("../../src/lib/core-attributes.ts");

test("core attribute curve matches LEVEL_AND_RANK_DESIGN.md thresholds", () => {
  assert.deepEqual(CORE_ATTRIBUTE_KEYS, [
    "strength",
    "endurance",
    "dexterity",
    "intellect",
    "discipline",
  ]);
  assert.equal(coreAttributeXpForNextLevel(1), 60);
  assert.equal(coreAttributeXpForNextLevel(5), 153);
  assert.equal(coreAttributeXpForNextLevel(10), 305);
  assert.equal(coreAttributeXpForNextLevel(25), 1001);
  assert.equal(coreAttributeXpForNextLevel(50), 2961);

  assert.equal(coreAttributeLevelFromXp(0).level, 1);
  assert.equal(coreAttributeLevelFromXp(371).level, 5);
  assert.equal(coreAttributeLevelFromXp(1423).level, 10);
});

test("projectLegacyEventsToCoreAttributes preserves physique/recovery in Legacy Archive and splits study 80/20", () => {
  const nowMs = Date.parse("2026-12-27T12:00:00Z");
  const events = [
    {
      id: "e1",
      statType: "strength",
      amount: 100,
      sourceType: "workout",
      sourceTitle: "Bench Press",
      createdAt: "2026-12-20T12:00:00Z",
    },
    {
      id: "e2",
      statType: "discipline",
      amount: 45,
      sourceType: "study",
      sourceTitle: "Algorithms",
      createdAt: "2026-12-22T12:00:00Z",
    },
    {
      id: "e3",
      statType: "discipline",
      amount: 30,
      sourceType: "task",
      sourceTitle: "Morning Walk Habit",
      createdAt: "2026-11-01T12:00:00Z",
    },
    {
      id: "e4",
      statType: "endurance",
      amount: 50,
      sourceType: "task",
      sourceTitle: "5K Run",
      createdAt: "2026-12-25T12:00:00Z",
    },
    {
      id: "e5",
      statType: "physique",
      amount: 75,
      sourceType: "task",
      sourceTitle: "Legacy Physique Task",
      createdAt: "2026-10-01T12:00:00Z",
    },
    {
      id: "e6",
      statType: "recovery",
      amount: 20,
      sourceType: "task",
      sourceTitle: "Hydration",
      createdAt: "2026-10-02T12:00:00Z",
    },
  ];

  const projected = projectLegacyEventsToCoreAttributes(events, { physique: 75, recovery: 20 }, nowMs);
  assert.equal(projected.totals.strength, 100);
  assert.equal(projected.totals.endurance, 50);
  assert.equal(projected.totals.dexterity, 0, "physique must never auto-map to dexterity");
  assert.equal(projected.totals.intellect, 36, "study 45 * 80% = 36 INT");
  assert.equal(projected.totals.discipline, 39, "study 9 DIS + task 30 DIS = 39 DIS");

  assert.equal(projected.recent30d.strength, 100);
  assert.equal(projected.recent30d.discipline, 9, "old 30 DIS task excluded from 30d window");
  assert.equal(projected.previousTotals.discipline, 30);

  assert.equal(projected.hasHistoricalBaseline, true);
  assert.equal(projected.legacyArchive.physique, 75);
  assert.equal(projected.legacyArchive.recovery, 20);
  assert.equal(projected.contributions.intellect[0].title, "Algorithms");
  assert.match(projected.contributions.intellect[0].provenanceReason, /80% INT/);

  // Recent-only events must NOT fabricate a 30-day historical baseline
  const recentOnly = projectLegacyEventsToCoreAttributes(
    events.filter((e) => Date.parse(e.createdAt) >= nowMs - 10 * 86_400_000),
    undefined,
    nowMs
  );
  assert.equal(recentOnly.hasHistoricalBaseline, false);
});

test("0013_core_attributes_ledger.sql enforces RLS, idempotent backfill, and SQL/TS curve parity in PGlite", async () => {
  const db = new PGlite();

  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema if not exists auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
    create or replace function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    create or replace function auth.role() returns text language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user);
    $$;
  `);

  const migrationDir = path.resolve(process.cwd(), "supabase/migrations");
  const files = fs
    .readdirSync(migrationDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const raw = fs.readFileSync(path.join(migrationDir, file), "utf8");
    const sql = raw.replace(/create\s+extension\s+if\s+not\s+exists\s+pgcrypto\s*;/gi, "");
    await db.exec(sql);
  }

  // Re-apply 0013 to prove idempotent safety
  const sql0013 = fs.readFileSync(path.join(migrationDir, "0013_core_attributes_ledger.sql"), "utf8");
  await db.exec(sql0013);

  const userId = "11111111-1111-4111-8111-111111111111";
  const userBId = "22222222-2222-4222-8222-222222222222";
  await db.exec(`
    insert into auth.users (id, email) values
      ('${userId}', 'hero@evolvr.test'),
      ('${userBId}', 'other@evolvr.test');
  `);
  await db.exec(`
    insert into public.xp_events (user_id, stat_type, amount, source_type, created_at) values
      ('${userId}', 'strength', 120, 'workout', now() - interval '2 days'),
      ('${userId}', 'strength', -40, 'adjustment', now() - interval '1 day'),
      ('${userId}', 'strength', 0, 'adjustment', now()),
      ('${userId}', 'discipline', 50, 'study', now()),
      ('${userId}', 'discipline', 30, 'task', now()),
      ('${userId}', 'physique', 80, 'task', now()),
      ('${userId}', 'recovery', 25, 'task', now());
    update public.stats set xp = 80 where user_id = '${userId}' and stat_type = 'physique';
    update public.stats set xp = 25 where user_id = '${userId}' and stat_type = 'recovery';
  `);

  // Run backfill twice to verify zero duplicate rows & idempotency
  const firstRun = await db.query(`select public.backfill_core_attributes_from_legacy('${userId}') as res;`);
  const secondRun = await db.query(`select public.backfill_core_attributes_from_legacy('${userId}') as res;`);
  assert.ok(Number(firstRun.rows[0].res.insertedEvents) > 0);
  assert.equal(Number(secondRun.rows[0].res.insertedEvents), 0, "second backfill run must insert 0 rows");

  const attrsRes = await db.query(
    `select attribute_key, xp from public.core_attributes where user_id = '${userId}' order by attribute_key;`
  );
  const byKey = Object.fromEntries(attrsRes.rows.map((r) => [r.attribute_key, Number(r.xp)]));
  assert.equal(byKey.strength, 80, "120 workout minus 40 reversal adjustment = 80 STR");
  assert.equal(byKey.endurance, 0);
  assert.equal(byKey.dexterity, 0);
  assert.equal(byKey.intellect, 40);
  assert.equal(byKey.discipline, 40); // 10 from study + 30 from task

  // Verify reversal row exists and zero-XP row was skipped
  const reversalRes = await db.query(
    `select source_kind, xp_amount from public.core_attribute_xp_events where user_id = '${userId}' and xp_amount < 0;`
  );
  assert.equal(reversalRes.rows.length, 1);
  assert.equal(reversalRes.rows[0].source_kind, "reversal");
  assert.equal(Number(reversalRes.rows[0].xp_amount), -40);

  const zeroRes = await db.query(
    `select count(*)::int as cnt from public.core_attribute_xp_events where user_id = '${userId}' and xp_amount = 0;`
  );
  assert.equal(zeroRes.rows[0].cnt, 0, "zero-XP adjustment must not clutter ledger");

  // Verify daily_attribute_snapshots cumulatively matches final core_attributes totals
  const snapRes = await db.query(
    `select str_xp, end_xp, dex_xp, int_xp, dis_xp from public.daily_attribute_snapshots where user_id = '${userId}' order by snapshot_date desc limit 1;`
  );
  assert.equal(Number(snapRes.rows[0].str_xp), 80);
  assert.equal(Number(snapRes.rows[0].int_xp), 40);
  assert.equal(Number(snapRes.rows[0].dis_xp), 40);

  // Verify failed transaction rollback leaves no partial state
  await db.exec(`begin;`);
  await db.exec(`insert into public.core_attribute_xp_events (user_id, event_key, source_kind, attribute_key, xp_amount, event_date_local) values ('${userId}', 'rollback-test', 'legacy_seed', 'strength', 500, current_date);`);
  await db.exec(`rollback;`);
  const rbCheck = await db.query(`select count(*)::int as cnt from public.core_attribute_xp_events where event_key = 'rollback-test';`);
  assert.equal(rbCheck.rows[0].cnt, 0, "rolled-back event must not persist");

  // Verify SQL <-> TS dual-curve parity across levels 1, 5, 10, 25, 50, and 51
  const parityLevels = [1, 5, 10, 25, 50, 51];
  const expectedGlobal = new Map([
    [1, 100],
    [5, 264],
    [10, 537],
    [25, 1804],
    [50, 5417],
    [51, 5600],
  ]);
  for (const lvl of parityLevels) {
    const parityRes = await db.query(
      `select public.core_attribute_xp_for_level(${lvl}) as attr_xp, public.core_global_xp_for_level(${lvl}) as global_xp;`
    );
    const sqlAttr = Number(parityRes.rows[0].attr_xp);
    const sqlGlobal = Number(parityRes.rows[0].global_xp);
    assert.equal(sqlAttr, coreAttributeXpForNextLevel(lvl), `attribute curve mismatch at level ${lvl}`);
    assert.equal(sqlGlobal, coreGlobalXpForNextLevel(lvl), `global curve mismatch at level ${lvl}`);
    assert.equal(sqlGlobal, expectedGlobal.get(lvl), `global curve doc mismatch at level ${lvl}`);
  }
  assert.equal(coreGlobalLevelFromXp(0).level, 1);
  assert.equal(coreGlobalLevelFromXp(632).level, 5);
  assert.equal(coreGlobalLevelFromXp(2468).level, 10);
  assert.equal(coreGlobalLevelFromXp(18552).level, 25);
  assert.equal(coreGlobalLevelFromXp(103108).level, 50);
  assert.equal(coreGlobalLevelFromXp(108525).level, 51);

  // Verify exact integer Hamilton 80/20 split parity across amounts 1..50 (zero float drift)
  const { allocateCoreAttributeXp, ACTIVITY_XP_SPLITS } = await import("../../src/lib/core-attributes.ts");
  for (let amount = 1; amount <= 50; amount++) {
    const expected = allocateCoreAttributeXp(amount, ACTIVITY_XP_SPLITS.study);
    const sqlRes = await db.query(`
      select
        case
          when ((${amount} * 80) / 100) + ((${amount} * 20) / 100) < ${amount}
           and ((${amount} * 80) % 100) > ((${amount} * 20) % 100)
          then ((${amount} * 80) / 100) + 1
          else (${amount} * 80) / 100
        end as int_xp;
    `);
    const sqlInt = Number(sqlRes.rows[0].int_xp);
    const sqlDis = amount - sqlInt;
    assert.equal(sqlInt, expected.intellect, `INT mismatch for amount=${amount}`);
    assert.equal(sqlDis, expected.discipline, `DIS mismatch for amount=${amount}`);
    assert.equal(sqlInt + sqlDis, amount);
  }

  // Verify authenticated user A can read legacy summary & CANNOT write core_attributes directly
  await db.exec(`grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
  await db.exec(`set role authenticated; set "request.jwt.claim.sub" = '${userId}'; set "request.jwt.claim.role" = 'authenticated';`);
  const legacyRes = await db.query(`select public.get_legacy_build_summary() as summary;`);
  assert.deepEqual(legacyRes.rows[0].summary, { physique: 80, recovery: 25 });

  await assert.rejects(
    db.exec(`update public.core_attributes set xp = 99999 where user_id = '${userId}' and attribute_key = 'strength';`),
    /permission denied/i
  );

  // Verify authenticated user cannot execute privileged backfill helper
  await assert.rejects(
    db.query(`select public.backfill_core_attributes_from_legacy('${userId}');`),
    /permission denied/i
  );

  // Verify two-user isolation: User B sees ZERO rows belonging to User A
  await db.exec(`set "request.jwt.claim.sub" = '${userBId}';`);
  const crossAttr = await db.query(`select count(*)::int as cnt from public.core_attributes where user_id = '${userId}';`);
  const crossEvt = await db.query(`select count(*)::int as cnt from public.core_attribute_xp_events where user_id = '${userId}';`);
  const crossSnap = await db.query(`select count(*)::int as cnt from public.daily_attribute_snapshots where user_id = '${userId}';`);
  assert.equal(crossAttr.rows[0].cnt, 0);
  assert.equal(crossEvt.rows[0].cnt, 0);
  assert.equal(crossSnap.rows[0].cnt, 0);
  await db.exec(`reset role;`);

  // Verify anon cannot access canonical tables or privileged functions
  await db.exec(`set role anon;`);
  await assert.rejects(db.query(`select count(*) from public.core_attributes;`), /permission denied/i);
  await assert.rejects(db.query(`select count(*) from public.core_attribute_xp_events;`), /permission denied/i);
  await assert.rejects(db.query(`select count(*) from public.daily_attribute_snapshots;`), /permission denied/i);
  await assert.rejects(db.query(`select public.get_legacy_build_summary();`), /permission denied/i);
  await assert.rejects(db.query(`select public.backfill_core_attributes_from_legacy('${userId}');`), /permission denied/i);
  await db.exec(`reset role;`);

  await db.close();
});
