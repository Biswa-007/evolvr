import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const migrationsDir = path.join(repoRoot, "supabase", "migrations");

const MIGRATIONS = [
  "0001_ladder_tiers.sql",
  "0002_tables.sql",
  "0003_math_functions.sql",
  "0004_streaks.sql",
  "0005_rls.sql",
  "0006_triggers_and_seed.sql",
  "0007_rpc_functions.sql",
  "0008_ranking_overhaul.sql",
  "0009_analytics.sql",
  "0010_task_xp_integrity.sql",
  "0011_daily_presence.sql",
  "0012_security_timezone_hardening.sql",
];

const USER_A_ID = "11111111-1111-4111-8111-111111111111";
const USER_B_ID = "22222222-2222-4222-8222-222222222222";

async function createHardenedDb() {
  const db = new PGlite({ extensions: { pgcrypto, uuid_ossp } });

  // Supabase-compatible auth schema, roles, and JWT claim accessors for local PostgreSQL testing.
  await db.exec(`
    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin bypassrls;
      end if;
    end $$;

    create schema if not exists auth;
    grant usage on schema auth to authenticated, anon, service_role;
    grant usage on schema public to authenticated, anon, service_role;

    create table if not exists auth.users (
      id uuid primary key,
      email text unique not null,
      raw_user_meta_data jsonb default '{}'::jsonb,
      created_at timestamptz default now()
    );

    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;

    create or replace function auth.role()
    returns text
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.role', true), '');
    $$;

    grant execute on function auth.uid() to authenticated, anon, service_role;
    grant execute on function auth.role() to authenticated, anon, service_role;
  `);

  for (const file of MIGRATIONS) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    try {
      await db.exec(sql);
    } catch (err) {
      throw new Error(`Migration ${file} failed: ${err.message}`);
    }
  }

  await db.query(
    `insert into auth.users (id, email, raw_user_meta_data)
     values
       ($1::uuid, 'usera@example.com', '{"full_name":"User A"}'::jsonb),
       ($2::uuid, 'userb@example.com', '{"full_name":"User B"}'::jsonb)`,
    [USER_A_ID, USER_B_ID]
  );

  return db;
}

async function asRole(db, role, userId, fn) {
  await db.exec("begin");
  try {
    await db.exec(`set local role ${role}`);
    await db.query("select set_config('request.jwt.claim.role', $1, true)", [role]);
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
    const res = await fn();
    await db.exec("commit");
    return res;
  } catch (err) {
    await db.exec("rollback");
    throw err;
  }
}

async function asUser(db, userId, fn) {
  return asRole(db, "authenticated", userId, fn);
}

async function asAnon(db, fn) {
  return asRole(db, "anon", null, fn);
}

describe("Phase 4 PostgreSQL Security & Integrity Hardening (0012)", () => {
  let db;

  before(async () => {
    db = await createHardenedDb();
  });

  it("blocks direct INSERT/UPDATE/DELETE from authenticated users on all authoritative tables", async () => {
    const blockedQueries = [
      {
        label: "UPDATE stats",
        sql: `update public.stats set xp = 999999 where user_id = '${USER_A_ID}'`,
      },
      {
        label: "INSERT stats",
        sql: `insert into public.stats (user_id, stat_type, xp) values ('${USER_A_ID}', 'strength', 500)`,
      },
      {
        label: "DELETE stats",
        sql: `delete from public.stats where user_id = '${USER_A_ID}'`,
      },
      {
        label: "INSERT xp_events",
        sql: `insert into public.xp_events (user_id, stat_type, source_type, amount) values ('${USER_A_ID}', 'strength', 'task', 99999)`,
      },
      {
        label: "UPDATE xp_events",
        sql: `update public.xp_events set amount = 99999 where user_id = '${USER_A_ID}'`,
      },
      {
        label: "DELETE xp_events",
        sql: `delete from public.xp_events where user_id = '${USER_A_ID}'`,
      },
      {
        label: "INSERT tasks direct",
        sql: `insert into public.tasks (user_id, title, type, difficulty, xp_reward, stat_type) values ('${USER_A_ID}', 'Fake', 'quest', 'major', 999999, 'strength')`,
      },
      {
        label: "INSERT task_logs direct",
        sql: `insert into public.task_logs (task_id, user_id, log_date) values (gen_random_uuid(), '${USER_A_ID}', current_date)`,
      },
      {
        label: "INSERT workouts direct",
        sql: `insert into public.workouts (user_id, name, duration_minutes) values ('${USER_A_ID}', 'Fake', 60)`,
      },
      {
        label: "INSERT workout_exercises direct",
        sql: `insert into public.workout_exercises (workout_id, user_id, name, sets) values (gen_random_uuid(), '${USER_A_ID}', 'Bench', '[]'::jsonb)`,
      },
      {
        label: "INSERT study_sessions direct",
        sql: `insert into public.study_sessions (user_id, subject, duration_minutes) values ('${USER_A_ID}', 'Fake', 180)`,
      },
      {
        label: "UPDATE exercise_ranks direct",
        sql: `insert into public.exercise_ranks (user_id, exercise_name, lp) values ('${USER_A_ID}', 'Squat', 99)`,
      },
      {
        label: "UPDATE subject_ranks direct",
        sql: `insert into public.subject_ranks (user_id, subject_name, lp) values ('${USER_A_ID}', 'Math', 99)`,
      },
      {
        label: "INSERT personal_records direct",
        sql: `insert into public.personal_records (user_id, exercise_name, value) values ('${USER_A_ID}', 'Squat', 500)`,
      },
      {
        label: "INSERT user_achievements direct",
        sql: `insert into public.user_achievements (user_id, achievement_id) values ('${USER_A_ID}', gen_random_uuid())`,
      },
      {
        label: "INSERT achievements direct",
        sql: `insert into public.achievements (slug, title, description, icon) values ('hacked', 'Hacked', 'x', '!')`,
      },
      {
        label: "UPDATE ladder_tiers direct",
        sql: `update public.ladder_tiers set tier = 'Hacked'`,
      },
      {
        label: "INSERT daily_presence direct",
        sql: `insert into public.daily_presence (user_id, presence_date) values ('${USER_A_ID}', current_date)`,
      },
      {
        label: "SELECT progression_idempotency direct",
        sql: `select count(*) from public.progression_idempotency`,
      },
    ];

    for (const testCase of blockedQueries) {
      await assert.rejects(
        () => asUser(db, USER_A_ID, () => db.query(testCase.sql)),
        /permission denied|violates row-level security/i,
        `Expected direct DML/query failure for: ${testCase.label}`
      );
    }

    // Profile self-update allows display_name & valid timezone, blocks overwriting id/created_at, and normalizes invalid timezone
    await assert.rejects(
      () =>
        asUser(db, USER_A_ID, () =>
          db.query(`update public.profiles set created_at = '2020-01-01T00:00:00Z' where id = '${USER_A_ID}'`)
        ),
      /permission denied/i
    );

    const profRes = await asUser(db, USER_A_ID, async () => {
      await db.query(
        `update public.profiles set display_name = 'Hero A', timezone = 'Mars/Olympus' where id = $1::uuid`,
        [USER_A_ID]
      );
      return db.query(`select display_name, timezone from public.profiles where id = $1::uuid`, [USER_A_ID]);
    });
    assert.equal(profRes.rows[0].display_name, "Hero A");
    assert.equal(profRes.rows[0].timezone, "UTC");
  });

  it("enforces anonymous rejection and cross-user isolation on tables and RPCs", async () => {
    // Anon cannot read user data or execute privileged RPCs
    await assert.rejects(() => asAnon(db, () => db.query(`select * from public.stats`)), /permission denied/i);
    await assert.rejects(
      () => asAnon(db, () => db.query(`select public.create_task('Hack', 'quest', 'major', 'strength')`)),
      /permission denied|Not authenticated/i
    );
    await assert.rejects(
      () => asAnon(db, () => db.query(`select public.record_daily_presence('UTC')`)),
      /permission denied|Not authenticated/i
    );

    // User A creates a quest and completes a workout
    const createdTask = await asUser(db, USER_A_ID, async () => {
      const r = await db.query(
        `select public.create_task('User A Secret Quest', 'quest', 'major', 'strength') as task`
      );
      return r.rows[0].task;
    });
    assert.equal(createdTask.xpReward, 150);

    const createdWorkout = await asUser(db, USER_A_ID, async () => {
      const r = await db.query(
        `select public.add_workout('Push Day', 45, '[{"name":"Bench Press","sets":[{"weightType":"kg","reps":8,"weight":80}]}]'::jsonb, 'req-iso-w1', 'Asia/Kolkata') as w`
      );
      return r.rows[0].w;
    });
    assert.equal(createdWorkout.xpGained, 40);

    // User B cannot see User A's rows or invoke RPCs targeting User A
    await asUser(db, USER_B_ID, async () => {
      const statsB = await db.query(`select user_id from public.stats`);
      assert.ok(statsB.rows.every((r) => r.user_id === USER_B_ID));

      const tasksB = await db.query(`select id from public.tasks where user_id = $1::uuid`, [USER_A_ID]);
      assert.equal(tasksB.rows.length, 0);

      const workoutsB = await db.query(`select id from public.workouts where user_id = $1::uuid`, [USER_A_ID]);
      assert.equal(workoutsB.rows.length, 0);
    });

    await assert.rejects(
      () =>
        asUser(db, USER_B_ID, () =>
          db.query(`select public.complete_task($1::uuid, 'req-steal-task', 'UTC')`, [createdTask.id])
        ),
      /Task not found/i
    );

    await assert.rejects(
      () =>
        asUser(db, USER_B_ID, () => db.query(`select public.deactivate_task($1::uuid)`, [createdTask.id])),
      /Task not found/i
    );

    await assert.rejects(
      () =>
        asUser(db, USER_B_ID, () => db.query(`select public.profile_current_streak($1::uuid)`, [USER_A_ID])),
      /Forbidden|Not authorized/i
    );

    await assert.rejects(
      () => asUser(db, USER_B_ID, () => db.query(`select public.user_local_date($1::uuid)`, [USER_A_ID])),
      /Forbidden|Not authorized/i
    );

    await assert.rejects(
      () =>
        asUser(db, USER_B_ID, () =>
          db.query(`select public.check_and_unlock_achievements($1::uuid)`, [USER_A_ID])
        ),
      /Forbidden|Not authorized/i
    );
  });

  it("enforces idempotency, one-off quests, zero-effort blocking, bounds validation, and soft archive compensation", async () => {
    // 1. One-off quest idempotency + non-repeatability
    const quest = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(`select public.create_task('Clean Desk', 'quest', 'medium', 'discipline') as t`);
      return r.rows[0].t;
    });

    const firstComplete = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select public.complete_task($1::uuid, 'idem-quest-1', 'Asia/Kolkata') as res`,
        [quest.id]
      );
      return r.rows[0].res;
    });
    assert.equal(firstComplete.xpGained, 30);
    assert.equal(firstComplete.statType, "discipline");

    // Same request_id replay returns cached payload without awarding XP again
    const replayComplete = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select public.complete_task($1::uuid, 'idem-quest-1', 'Asia/Kolkata') as res`,
        [quest.id]
      );
      return r.rows[0].res;
    });
    assert.equal(replayComplete.xpGained, 30);
    assert.equal(replayComplete.statType, "discipline");

    // New request_id on already-completed quest raises even if quest completed yesterday
    await db.query(`update public.tasks set completed_at = now() - interval '2 days' where id = $1::uuid`, [
      quest.id,
    ]);
    await db.query(`update public.task_logs set log_date = current_date - 2 where task_id = $1::uuid`, [
      quest.id,
    ]);
    await assert.rejects(
      () =>
        asUser(db, USER_B_ID, () =>
          db.query(`select public.complete_task($1::uuid, 'idem-quest-2', 'Asia/Kolkata') as res`, [quest.id])
        ),
      /Quest already completed/i
    );

    const discXpAfterQuest = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select xp from public.stats where user_id = $1::uuid and stat_type = 'discipline'`,
        [USER_B_ID]
      );
      return r.rows[0].xp;
    });
    assert.equal(discXpAfterQuest, 30);

    // 2. Zero-effort workout (duration = 0 or 0 valid reps) grants 0 XP and marks counts_as_action = false
    const zeroDurWorkout = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select public.add_workout('Zero Min', 0, '[{"name":"Pushup","sets":[{"weightType":"bodyweight","reps":10,"weight":0}]}]'::jsonb, 'req-w0', 'UTC') as res`
      );
      return r.rows[0].res;
    });
    assert.equal(zeroDurWorkout.xpGained, 0);

    const zeroRepsWorkout = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select public.add_workout('No Reps', 30, '[{"name":"Bench","sets":[{"weightType":"kg","reps":0,"weight":100}]}]'::jsonb, 'req-w0r', 'UTC') as res`
      );
      return r.rows[0].res;
    });
    assert.equal(zeroRepsWorkout.xpGained, 0);

    // Zero-effort study session (< 5 min) grants 0 XP and counts_as_action = false
    const shortStudy = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select public.add_study_session('Algorithms', 3, array['DP'], null, 'req-s0', 'UTC') as res`
      );
      return r.rows[0].res;
    });
    assert.equal(shortStudy.xpGained, 0);

    // Streak must remain 0 because only qualifying quest was 2 days ago and today's zero-effort logs have counts_as_action = false
    const bStreakZero = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(`select public.profile_current_streak($1::uuid) as s`, [USER_B_ID]);
      return r.rows[0].s;
    });
    assert.equal(bStreakZero, 0);

    // 3. Out-of-bounds workout & study inputs fail atomically without leaving partial rows
    const countWorkoutsBefore = (
      await db.query(`select count(*)::int as c from public.workouts where user_id = $1::uuid`, [USER_B_ID])
    ).rows[0].c;

    await assert.rejects(
      () =>
        asUser(db, USER_B_ID, () =>
          db.query(
            `select public.add_workout('Impossible', 700, '[{"name":"Bench","sets":[{"weightType":"kg","reps":8,"weight":80}]}]'::jsonb, 'req-bad', 'UTC')`
          )
        ),
      /between 0 and 600/i
    );
    await assert.rejects(
      () =>
        asUser(db, USER_B_ID, () =>
          db.query(
            `select public.add_workout('Insane Weight', 45, '[{"name":"Squat","sets":[{"weightType":"kg","reps":10,"weight":5000}]}]'::jsonb, 'req-bad2', 'UTC')`
          )
        ),
      /weight must be between/i
    );

    const countWorkoutsAfter = (
      await db.query(`select count(*)::int as c from public.workouts where user_id = $1::uuid`, [USER_B_ID])
    ).rows[0].c;
    assert.equal(countWorkoutsAfter, countWorkoutsBefore);

    // 4. Legitimate workout idempotency + XP cap (300) + soft archive compensation keeping immutable xp_events
    const eighteenSets = JSON.stringify(
      Array.from({ length: 18 }, () => ({ weightType: "kg", reps: 5, weight: 100 }))
    );
    const bigWorkout1 = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select public.add_workout('Heavy Deadlifts', 90, $1::jsonb, 'req-heavy-1', 'UTC') as res`,
        [JSON.stringify([{ name: "Deadlift", sets: JSON.parse(eighteenSets) }])]
      );
      return r.rows[0].res;
    });
    assert.equal(bigWorkout1.xpGained, 300); // capped from 18 * 18 = 324 -> 300

    // Idempotent replay returns identical workoutId & xpGained without inserting another workout or XP
    const bigWorkoutReplay = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select public.add_workout('Heavy Deadlifts', 90, $1::jsonb, 'req-heavy-1', 'UTC') as res`,
        [JSON.stringify([{ name: "Deadlift", sets: JSON.parse(eighteenSets) }])]
      );
      return r.rows[0].res;
    });
    assert.equal(bigWorkoutReplay.workoutId, bigWorkout1.workoutId);
    assert.equal(bigWorkoutReplay.xpGained, 300);

    const strengthXpNow = (
      await asUser(db, USER_B_ID, () =>
        db.query(`select xp from public.stats where user_id = $1::uuid and stat_type = 'strength'`, [
          USER_B_ID,
        ])
      )
    ).rows[0].xp;
    assert.equal(strengthXpNow, 300);

    // Archive recent workout: soft-deletes, records compensating negative adjustment event, preserves positive xp_events row
    const archRes = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(`select public.archive_recent_workout($1::uuid) as res`, [
        bigWorkout1.workoutId,
      ]);
      return r.rows[0].res;
    });
    assert.equal(archRes.archived, true);
    assert.equal(archRes.xpReversed, 300);

    const eventsAfterArchive = await asUser(db, USER_B_ID, () =>
      db.query(
        `select source_type, amount from public.xp_events where user_id = $1::uuid and stat_type = 'strength' order by created_at asc`,
        [USER_B_ID]
      )
    );
    assert.deepEqual(eventsAfterArchive.rows, [
      { source_type: "workout", amount: 300 },
      { source_type: "adjustment", amount: -300 },
    ]);

    // Second archive attempt fails cleanly
    await assert.rejects(
      () =>
        asUser(db, USER_B_ID, () => db.query(`select public.archive_recent_workout($1::uuid)`, [bigWorkout1.workoutId])),
      /Workout not found/i
    );

    // 5. Study session first-log subject_ranks LP bug fix + 180 XP cap + idempotency + soft archive
    const studyRes = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select public.add_study_session('Linear Algebra', 120, array['Eigenvalues'], 'Review', 'req-study-lin', 'UTC') as res`
      );
      return r.rows[0].res;
    });
    assert.equal(studyRes.xpGained, 60); // round(120 / 2.0) = 60 preserving 0007 semantics

    const cappedStudyRes = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(
        `select public.add_study_session('Systems', 480, array['Kernels'], 'Marathon', 'req-study-cap', 'UTC') as res`
      );
      return r.rows[0].res;
    });
    assert.equal(cappedStudyRes.xpGained, 180); // capped at 180 per session

    const subjectRankRow = (
      await asUser(db, USER_B_ID, () =>
        db.query(
          `select tier, division, lp, total_hours from public.subject_ranks where user_id = $1::uuid and subject_name = 'Linear Algebra'`,
          [USER_B_ID]
        )
      )
    ).rows[0];
    assert.ok(
      subjectRankRow.tier !== "Wood" || subjectRankRow.division !== 3 || subjectRankRow.lp > 0,
      "Expected first-log study session to advance subject rank cleanly"
    );

    const studyArchive1 = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(`select public.archive_recent_study_session($1::uuid) as res`, [
        studyRes.sessionId,
      ]);
      return r.rows[0].res;
    });
    assert.equal(studyArchive1.xpReversed, 60);

    const studyArchive2 = await asUser(db, USER_B_ID, async () => {
      const r = await db.query(`select public.archive_recent_study_session($1::uuid) as res`, [
        cappedStudyRes.sessionId,
      ]);
      return r.rows[0].res;
    });
    assert.equal(studyArchive2.xpReversed, 180);
  });

  it("handles IANA timezones, UTC midnight boundaries, DST transitions, and separates presence from action streaks", async () => {
    const tzCheck = await db.query(
      `select
         public.validate_iana_timezone('Asia/Kolkata') as valid_ist,
         public.validate_iana_timezone('America/New_York') as valid_ny,
         public.validate_iana_timezone('Invalid/Zone') as invalid_fb,
         to_char((timestamptz '2026-11-11T19:30:00Z' at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD') as ist_midnight_date,
         to_char((timestamptz '2026-11-11T19:30:00Z' at time zone 'UTC')::date, 'YYYY-MM-DD') as utc_midnight_date,
         to_char((timestamptz '2026-03-08T07:30:00Z' at time zone 'America/New_York'), 'YYYY-MM-DD HH24:MI') as dst_spring_forward,
         to_char((timestamptz '2026-11-01T05:30:00Z' at time zone 'America/New_York'), 'YYYY-MM-DD HH24:MI') as dst_fall_back`
    );
    assert.equal(tzCheck.rows[0].valid_ist, "Asia/Kolkata");
    assert.equal(tzCheck.rows[0].valid_ny, "America/New_York");
    assert.equal(tzCheck.rows[0].invalid_fb, "UTC");
    assert.equal(tzCheck.rows[0].ist_midnight_date, "2026-11-12");
    assert.equal(tzCheck.rows[0].utc_midnight_date, "2026-11-11");
    assert.equal(tzCheck.rows[0].dst_spring_forward, "2026-03-08 03:30");
    assert.equal(tzCheck.rows[0].dst_fall_back, "2026-11-01 01:30");

    // Record daily presence for User A in Asia/Kolkata: grants 0 XP and does NOT inflate action streak beyond today's workout
    const statsBeforePresence = (
      await asUser(db, USER_A_ID, () =>
        db.query(`select coalesce(sum(xp), 0)::int as total from public.stats where user_id = $1::uuid`, [
          USER_A_ID,
        ])
      )
    ).rows[0].total;

    const presenceRow = await asUser(db, USER_A_ID, async () => {
      await db.query(`select public.sync_user_timezone('Asia/Kolkata')`);
      await db.query(`select public.record_daily_presence('Asia/Kolkata')`);
      const r = await db.query(
        `select presence_date::text as d, timezone from public.daily_presence where user_id = $1::uuid`,
        [USER_A_ID]
      );
      return r.rows[0];
    });
    assert.equal(presenceRow.timezone, "Asia/Kolkata");
    assert.match(presenceRow.d, /^\d{4}-\d{2}-\d{2}$/);

    const statsAfterPresence = (
      await asUser(db, USER_A_ID, () =>
        db.query(`select coalesce(sum(xp), 0)::int as total from public.stats where user_id = $1::uuid`, [
          USER_A_ID,
        ])
      )
    ).rows[0].total;
    assert.equal(statsAfterPresence, statsBeforePresence);

    // Presence on consecutive previous days alone does NOT grant action streak for User B
    await db.query(
      `insert into public.daily_presence (user_id, presence_date)
       values ($1::uuid, current_date), ($1::uuid, current_date - 1), ($1::uuid, current_date - 2)
       on conflict do nothing`,
      [USER_B_ID]
    );
    const bStreakWithOnlyPresence = (
      await asUser(db, USER_B_ID, () =>
        db.query(`select public.profile_current_streak($1::uuid) as s`, [USER_B_ID])
      )
    ).rows[0].s;
    assert.equal(bStreakWithOnlyPresence, 0);
  });

  it("passes Phase 4B preflight checks: double-apply safety, overload cleanup, pinned search_path, execute grants, and post-0012 signup trigger", async () => {
    // Re-applying 0011 and 0012 must be safe and idempotent without errors or duplicate policies/overloads.
    const sql0011 = fs.readFileSync(path.join(migrationsDir, "0011_daily_presence.sql"), "utf8");
    const sql0012 = fs.readFileSync(path.join(migrationsDir, "0012_security_timezone_hardening.sql"), "utf8");
    await db.exec(sql0011);
    await db.exec(sql0012);

    // Ensure old pre-0012 RPC overloads were removed (exactly 1 overload per hardened write RPC)
    const overloadCounts = await db.query(`
      select p.proname, count(*)::int as cnt
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in ('complete_task', 'add_workout', 'add_study_session', 'record_daily_presence', 'create_task', 'deactivate_task')
      group by p.proname
    `);
    for (const row of overloadCounts.rows) {
      assert.equal(row.cnt, 1, `Expected 1 overload for ${row.proname}, found ${row.cnt}`);
    }

    // Inspect SECURITY DEFINER functions for pinned search_path and least-privilege grants
    const fnAudit = await db.query(`
      select
        p.proname,
        p.prosecdef,
        coalesce(array_to_string(p.proconfig, ','), '') as config,
        has_function_privilege('anon', p.oid, 'execute') as anon_exec,
        has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in (
          'record_daily_presence', 'user_local_date', 'sync_user_timezone',
          'character_level_for_user', 'is_active_on', 'task_current_streak', 'task_success_rate',
          'profile_current_streak', 'profile_longest_streak', 'check_and_unlock_achievements',
          'xp_growth_weekly', 'workout_frequency_weekly', 'habit_consistency_by_weekday',
          'create_task', 'deactivate_task', 'complete_task', 'add_workout',
          'add_study_session', 'archive_recent_workout', 'archive_recent_study_session'
        )
    `);
    assert.equal(fnAudit.rows.length, 20);
    for (const fn of fnAudit.rows) {
      assert.equal(fn.prosecdef, true, `Expected SECURITY DEFINER on ${fn.proname}`);
      assert.match(fn.config, /search_path=/i, `Expected pinned search_path on ${fn.proname}`);
      assert.equal(fn.anon_exec, false, `Expected anon execute revoked on ${fn.proname}`);
      assert.equal(fn.auth_exec, true, `Expected authenticated execute granted on ${fn.proname}`);
    }

    // Confirm signup trigger handle_new_user() still seeds a brand-new user cleanly after 0012 revocations
    const userC = "33333333-3333-4333-8333-333333333333";
    await db.query(
      `insert into auth.users (id, email, raw_user_meta_data) values ($1::uuid, 'userc@example.com', '{"display_name":"Hero C"}'::jsonb)`,
      [userC]
    );
    const seededStats = await asUser(db, userC, async () => {
      const s = await db.query(`select count(*)::int as c from public.stats where user_id = $1::uuid`, [userC]);
      const t = await db.query(`select count(*)::int as c from public.tasks where user_id = $1::uuid`, [userC]);
      const p = await db.query(`select timezone from public.profiles where id = $1::uuid`, [userC]);
      return { stats: s.rows[0].c, tasks: t.rows[0].c, timezone: p.rows[0].timezone };
    });
    assert.equal(seededStats.stats, 5);
    assert.equal(seededStats.tasks, 3);
    assert.equal(seededStats.timezone, "UTC");
  });
});
