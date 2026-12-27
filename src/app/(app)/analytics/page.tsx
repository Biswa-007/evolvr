"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Flame, Info, ShieldCheck, Target, Trophy } from "lucide-react";
import { useEvolvrStore } from "@/lib/store";
import { CharacterStatSigil } from "@/components/progress/CharacterStatSigil";
import { JourneyHeatmap } from "@/components/progress/JourneyHeatmap";
import { addDaysToDateKey, todayLocalDateKey } from "@/lib/date-keys";
import { projectLegacyEventsToCoreAttributes } from "@/lib/core-attributes";
import {
  fetchEnrichedXpEvents,
  fetchHabitConsistencyByWeekday,
  fetchWorkoutFrequencyWeekly,
  fetchXpGrowthWeekly,
} from "@/lib/supabase/queries";
import type { WeeklyPoint } from "@/lib/supabase/queries";
import type { JourneyDay, PresenceMetrics } from "@/lib/supabase/journey";

const tooltipStyle = {
  background: "var(--rpg-panel)",
  border: "1px solid var(--rpg-border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--rpg-text)",
};

function formatWeekLabel(weekStart: string) {
  return new Date(`${weekStart}T12:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function ChartCard({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rpg-panel flex flex-col p-4 sm:p-5">
      <div className="mb-3">
        <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">{title}</h2>
        <p className="mt-0.5 text-[11px] text-[var(--rpg-muted)]">{summary}</p>
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  );
}

function ChartSkeleton() {
  return <div className="h-[190px] animate-pulse rounded-lg bg-[var(--rpg-inset)]" />;
}

function ChartError({ message }: { message: string }) {
  return (
    <div className="flex h-[190px] items-center justify-center rounded-lg border border-[var(--status-danger)]/30 bg-[var(--rpg-inset)] px-4 text-center text-xs text-[var(--status-danger)]">
      {message}
    </div>
  );
}

export default function AnalyticsPage() {
  const stats = useEvolvrStore((s) => s.stats);
  const currentActionStreak = useEvolvrStore((s) => s.currentStreak);
  const longestActionStreak = useEvolvrStore((s) => s.longestStreak);

  const [presence, setPresence] = useState<PresenceMetrics | null>(null);
  const [currentYearDays, setCurrentYearDays] = useState<JourneyDay[]>([]);
  const [xpGrowth, setXpGrowth] = useState<WeeklyPoint[] | null>(null);
  const [workoutFrequency, setWorkoutFrequency] = useState<WeeklyPoint[] | null>(null);
  const [habitConsistency, setHabitConsistency] = useState<{ day: string; pct: number }[] | null>(
    null,
  );
  const [ledgerEvents, setLedgerEvents] = useState<
    | {
        id: string;
        statType: string;
        amount: number;
        sourceType: "task" | "workout" | "study" | "adjustment";
        sourceTitle: string;
        createdAt: string;
      }[]
    | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const handleDaysLoaded = useCallback((days: JourneyDay[], year: number) => {
    const activeYear = Number(todayLocalDateKey().slice(0, 4));
    if (year === activeYear) {
      setCurrentYearDays(days);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchXpGrowthWeekly(8),
      fetchWorkoutFrequencyWeekly(6),
      fetchHabitConsistencyByWeekday(28),
      fetchEnrichedXpEvents().catch(() => null),
    ])
      .then(([xp, workouts, habits, enriched]) => {
        if (cancelled) return;
        setXpGrowth(xp);
        setWorkoutFrequency(workouts);
        setHabitConsistency(habits);
        if (enriched) setLedgerEvents(enriched);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load performance trends");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const todayKey = todayLocalDateKey();
  const start30Key = addDaysToDateKey(todayKey, -29);

  const daysInWindow = useMemo(
    () => currentYearDays.filter((day) => day.date >= start30Key && day.date <= todayKey),
    [currentYearDays, start30Key, todayKey],
  );

  const windowSize = daysInWindow.length;
  const activeDaysInWindow = daysInWindow.filter((day) => day.xp > 0).length;
  const consistencyPct =
    windowSize > 0 ? Math.round((activeDaysInWindow / windowSize) * 100) : null;

  const projectedBuild = useMemo(
    () =>
      projectLegacyEventsToCoreAttributes(ledgerEvents ?? [], {
        physique: stats.physique?.xp ?? 0,
        recovery: stats.recovery?.xp ?? 0,
      }),
    [ledgerEvents, stats.physique?.xp, stats.recovery?.xp],
  );

  const xpGrowthData = useMemo(
    () =>
      xpGrowth?.map((point) => ({
        week: formatWeekLabel(point.weekStart),
        xp: point.value,
      })) ?? [],
    [xpGrowth],
  );

  const workoutFrequencyData = useMemo(
    () =>
      workoutFrequency?.map((point) => ({
        week: formatWeekLabel(point.weekStart),
        sessions: point.value,
      })) ?? [],
    [workoutFrequency],
  );

  const xpSummary = useMemo(() => {
    if (error) return "Could not load 8-week XP history.";
    if (!xpGrowth) return "Loading 8-week XP summary…";
    if (xpGrowth.length === 0) return "No XP recorded in the last 8 weeks.";
    const total = xpGrowth.reduce((sum, p) => sum + p.value, 0);
    const latest = xpGrowth[xpGrowth.length - 1]?.value ?? 0;
    return `Latest week: ${latest.toLocaleString()} XP · 8-week total: ${total.toLocaleString()} XP`;
  }, [xpGrowth, error]);

  const workoutSummary = useMemo(() => {
    if (error) return "Could not load 6-week training history.";
    if (!workoutFrequency) return "Loading 6-week training summary…";
    if (workoutFrequency.length === 0) return "No training sessions logged in the last 6 weeks.";
    const total = workoutFrequency.reduce((sum, p) => sum + p.value, 0);
    const latest = workoutFrequency[workoutFrequency.length - 1]?.value ?? 0;
    return `Latest week: ${latest} ${latest === 1 ? "session" : "sessions"} · 6-week total: ${total} ${total === 1 ? "session" : "sessions"}`;
  }, [workoutFrequency, error]);

  const habitSummary = useMemo(() => {
    if (error) return "Could not load 28-day habit consistency.";
    if (!habitConsistency) return "Loading weekday consistency…";
    if (habitConsistency.length === 0) return "No habit logs recorded in the last 28 days.";
    const avg = Math.round(
      habitConsistency.reduce((sum, d) => sum + d.pct, 0) / habitConsistency.length,
    );
    const best = [...habitConsistency].sort((a, b) => b.pct - a.pct)[0];
    return `Strongest day: ${best.day} (${best.pct}%) · 28-day average: ${avg}%`;
  }, [habitConsistency, error]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-[10px] font-bold tracking-[0.24em] uppercase text-[var(--rpg-gold)]">
            Your record of growth
          </p>
          <h1 className="rpg-title text-2xl font-bold text-[var(--rpg-text)] sm:text-3xl">
            Journey Chronicle
          </h1>
          <p className="mt-1 max-w-xl text-xs text-[var(--rpg-muted)]">
            See the pattern behind your progress. Every tile represents a day in your journey.
          </p>
        </div>

        <Link
          href="/profile"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--rpg-border)] bg-[var(--rpg-panel)] px-3.5 py-2 text-xs font-semibold text-[var(--rpg-text)] transition-colors hover:border-[var(--rpg-gold)]/55 hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
        >
          <span>Character build</span>
          <ArrowUpRight size={14} />
        </Link>
      </div>

      {/* Annual Activity & Presence Heatmap */}
      <JourneyHeatmap onPresenceMetrics={setPresence} onDaysLoaded={handleDaysLoaded} />

      {/* Streaks & Consistency + Character Build Radar */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className="rpg-panel min-w-0 p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Flame size={17} className="text-[var(--rpg-gold)]" />
            <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
              Streaks & consistency
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rpg-inset-well p-3">
              <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Presence streak
              </p>
              <p className="mt-1 font-pixel text-3xl text-[var(--rpg-gold)]">
                {presence ? presence.current_streak : "—"}
              </p>
              <p className="mt-1 text-[10px] text-[var(--rpg-muted)]">Days logged in</p>
            </div>

            <div className="rpg-inset-well p-3">
              <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Action streak
              </p>
              <p className="mt-1 font-pixel text-3xl text-[var(--attr-endurance)]">
                {currentActionStreak}
              </p>
              <p className="mt-1 text-[10px] text-[var(--rpg-muted)]">
                Days with meaningful activity
              </p>
            </div>

            <div className="rpg-inset-well p-3">
              <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Longest presence
              </p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[var(--rpg-text)]">
                {presence ? `${presence.longest_streak} days` : "—"}
              </p>
            </div>

            <div className="rpg-inset-well p-3">
              <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Longest action
              </p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[var(--rpg-text)]">
                {longestActionStreak} days
              </p>
            </div>
          </div>

          <div className="rpg-inset-well mt-3 flex items-center justify-between gap-3 p-3">
            <div>
              <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Active days · last 30 days
              </p>
              <p className="mt-1 text-[11px] text-[var(--rpg-muted)]">
                Days with at least one XP-earning action
              </p>
            </div>
            <div className="text-right">
              <p className="font-pixel text-2xl text-[var(--status-success)]">
                {consistencyPct === null ? "—" : `${consistencyPct}%`}
              </p>
              <p className="font-mono-tabular text-[10px] text-[var(--rpg-muted)]">
                {consistencyPct === null
                  ? "Loading 30-day history"
                  : `${activeDaysInWindow}/${windowSize} days`}
              </p>
            </div>
          </div>

          <div className="rpg-inset-well mt-3 flex items-start gap-2 p-3 opacity-90">
            <Info size={14} className="mt-0.5 shrink-0 text-[var(--rpg-muted)]" />
            <p className="text-[11px] leading-relaxed text-[var(--rpg-muted)]">
              Presence streaks count one authenticated visit per calendar day. Action streaks count
              days with a completed quest, workout or focus session. Missing a day never removes XP.
            </p>
          </div>

          {!presence && (
            <p className="mt-3 text-[11px] text-[var(--rpg-gold)]">
              Apply migration 0011_daily_presence.sql to enable login streak tracking. Existing
              action streaks continue working.
            </p>
          )}
        </section>

        <section className="rpg-panel min-w-0 p-4 sm:p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target size={17} className="text-[var(--rpg-gold)]" />
              <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                Character build radar
              </h2>
            </div>
            <span className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
              Current attributes
            </span>
          </div>

          <CharacterStatSigil
            totals={projectedBuild.totals}
            previousTotals={
              ledgerEvents && projectedBuild.hasHistoricalBaseline
                ? projectedBuild.previousTotals
                : undefined
            }
            compact
          />

          <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[var(--rpg-border-muted)] pt-3 text-[11px] text-[var(--rpg-muted)] sm:grid-cols-2">
            <span className="flex items-center gap-1.5">
              <Trophy size={13} className="text-[var(--rpg-gold)]" />
              Your strongest areas emerge over time
            </span>
            <span className="flex items-center gap-1.5 sm:justify-end">
              <ShieldCheck size={13} className="text-[var(--status-success)]" />
              Built from logged XP
            </span>
          </div>
        </section>
      </div>

      {/* Performance Overview Trend Charts */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--rpg-gold)]">
            Performance overview
          </p>
          <h2 className="mt-1 font-display text-base font-bold text-[var(--rpg-text)]">
            Patterns behind your progress
          </h2>
        </div>
        {error && <span className="text-xs font-medium text-[var(--status-danger)]">{error}</span>}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <ChartCard title="XP earned · Last 8 weeks" summary={xpSummary}>
          {error ? (
            <ChartError message={error} />
          ) : xpGrowth === null ? (
            <ChartSkeleton />
          ) : (
            <ResponsiveContainer width="100%" height={190}>
              <AreaChart data={xpGrowthData}>
                <defs>
                  <linearGradient id="journeyXpFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--rpg-gold)" stopOpacity={0.34} />
                    <stop offset="100%" stopColor="var(--rpg-gold)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="week"
                  stroke="var(--rpg-dim)"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis hide />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="xp"
                  stroke="var(--rpg-gold)"
                  strokeWidth={2}
                  fill="url(#journeyXpFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Training sessions · Last 6 weeks" summary={workoutSummary}>
          {error ? (
            <ChartError message={error} />
          ) : workoutFrequency === null ? (
            <ChartSkeleton />
          ) : (
            <ResponsiveContainer width="100%" height={190}>
              <BarChart data={workoutFrequencyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--rpg-border-muted)" vertical={false} />
                <XAxis
                  dataKey="week"
                  stroke="var(--rpg-dim)"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis hide allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="sessions" radius={[4, 4, 0, 0]} fill="var(--stat-strength)" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard title="Habit consistency · By weekday" summary={habitSummary}>
          {error ? (
            <ChartError message={error} />
          ) : habitConsistency === null ? (
            <ChartSkeleton />
          ) : (
            <ResponsiveContainer width="100%" height={190}>
              <BarChart data={habitConsistency}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--rpg-border-muted)" vertical={false} />
                <XAxis
                  dataKey="day"
                  stroke="var(--rpg-dim)"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis hide domain={[0, 100]} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => [`${value}%`, "Completion"]}
                />
                <Bar dataKey="pct" radius={[4, 4, 0, 0]} fill="var(--status-success)" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
    </div>
  );
}
