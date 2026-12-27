"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronRight,
  Compass,
  Plus,
  ScrollText,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { HeroCard } from "@/components/dashboard/HeroCard";
import { QuestCard } from "@/components/dashboard/QuestCard";
import { TaskEditor } from "@/components/dashboard/TaskEditor";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";
import { useEvolvrStore } from "@/lib/store";
import { fetchRecentActivity, type RecentActivityItem } from "@/lib/supabase/queries";
import { levelFromXp, RANK_TIERS, STAT_COLORS } from "@/lib/xp-engine";
import type { Achievement, StatType, StudySession, Task, Workout } from "@/lib/types";

const MAX_PREVIEW_QUESTS = 3;
const MAX_RECENT_ACTIVITIES = 5;

function formatRelativeTime(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return isoDate;

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function activityIconName(category: RecentActivityItem["category"], statType: StatType) {
  if (category === "Workout") return "strength" as const;
  if (category === "Study") return "focus" as const;
  return STAT_PIXEL_ICON[statType];
}

interface AchievementProgress {
  title: string;
  currentLabel: string;
  remainingLabel: string;
  pct: number;
}

function getNextLockedAchievement(params: {
  achievements: Achievement[];
  characterLevel: number;
  currentStreak: number;
  tasks: Task[];
  workouts: Workout[];
}): AchievementProgress | null {
  const { achievements, characterLevel, currentStreak, tasks, workouts } = params;
  const lockedByTitle = new Set(
    achievements.filter((a) => !a.unlocked).map((a) => a.title.trim().toLowerCase())
  );
  if (lockedByTitle.size === 0) return null;

  const bestHabitStreak = tasks
    .filter((t) => t.type === "habit")
    .reduce((max, t) => Math.max(max, t.streak ?? 0), 0);

  const candidates: (AchievementProgress & { score: number })[] = [];

  if (lockedByTitle.has("first workout") && workouts.length === 0) {
    candidates.push({
      title: "First Workout",
      currentLabel: "0 / 1 session logged",
      remainingLabel: "Log 1 workout to unlock",
      pct: 0,
      score: 0.9,
    });
  }

  if (lockedByTitle.has("7 day streak") && bestHabitStreak < 7) {
    const remaining = 7 - bestHabitStreak;
    candidates.push({
      title: "7 Day Streak",
      currentLabel: `${bestHabitStreak} / 7 days`,
      remainingLabel: `${remaining} ${remaining === 1 ? "day" : "days"} remaining`,
      pct: Math.round((bestHabitStreak / 7) * 100),
      score: bestHabitStreak / 7,
    });
  }

  if (lockedByTitle.has("level 10") && characterLevel < 10) {
    const remaining = 10 - characterLevel;
    candidates.push({
      title: "Level 10",
      currentLabel: `Lv ${characterLevel} / 10`,
      remainingLabel: `${remaining} ${remaining === 1 ? "level" : "levels"} remaining`,
      pct: Math.round((characterLevel / 10) * 100),
      score: characterLevel / 10,
    });
  }

  if (lockedByTitle.has("30 day discipline") && currentStreak < 30) {
    const remaining = 30 - currentStreak;
    candidates.push({
      title: "30 Day Discipline",
      currentLabel: `${currentStreak} / 30 days`,
      remainingLabel: `${remaining} ${remaining === 1 ? "day" : "days"} remaining`,
      pct: Math.round((currentStreak / 30) * 100),
      score: currentStreak / 30,
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];
  return {
    title: top.title,
    currentLabel: top.currentLabel,
    remainingLabel: top.remainingLabel,
    pct: top.pct,
  };
}

function fallbackActivityFromStore(
  workouts: Workout[],
  studySessions: StudySession[]
): { id: string; title: string; category: "Workout" | "Study"; dateLabel: string; statType: StatType }[] {
  const combined = [
    ...workouts.slice(0, MAX_RECENT_ACTIVITIES).map((w) => ({
      id: `w-${w.id}`,
      title: w.name,
      category: "Workout" as const,
      date: w.date,
      statType: "strength" as StatType,
    })),
    ...studySessions.slice(0, MAX_RECENT_ACTIVITIES).map((s) => ({
      id: `s-${s.id}`,
      title: s.subject,
      category: "Study" as const,
      date: s.date,
      statType: "discipline" as StatType,
    })),
  ];

  combined.sort((a, b) => b.date.localeCompare(a.date));
  return combined.slice(0, MAX_RECENT_ACTIVITIES).map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    dateLabel: item.date,
    statType: item.statType,
  }));
}

export default function DashboardPage() {
  const isHydrated = useEvolvrStore((s) => s.isHydrated);
  const stats = useEvolvrStore((s) => s.stats);
  const characterLevel = useEvolvrStore((s) => s.characterLevel);
  const rank = useEvolvrStore((s) => s.rank);
  const currentStreak = useEvolvrStore((s) => s.currentStreak);
  const tasks = useEvolvrStore((s) => s.tasks);
  const workouts = useEvolvrStore((s) => s.workouts);
  const studySessions = useEvolvrStore((s) => s.studySessions);
  const achievements = useEvolvrStore((s) => s.achievements);

  const [editorOpen, setEditorOpen] = useState(false);
  const [activity, setActivity] = useState<RecentActivityItem[] | null>(null);
  const [activityError, setActivityError] = useState(false);

  const totalXp = useMemo(
    () => Object.values(stats).reduce((sum, stat) => sum + stat.xp, 0),
    [stats]
  );

  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;

    fetchRecentActivity(MAX_RECENT_ACTIVITIES)
      .then((items) => {
        if (!cancelled) {
          setActivity(items);
          setActivityError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setActivityError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isHydrated, totalXp, workouts.length, studySessions.length]);

  // Only count tasks relevant to TODAY on Home (exclude one-time quests completed on earlier days).
  const todayTasks = useMemo(
    () => tasks.filter((t) => t.type === "habit" || !t.completedAt || t.completedToday),
    [tasks]
  );
  const completedTodayCount = useMemo(
    () => todayTasks.filter((t) => t.completedToday).length,
    [todayTasks]
  );
  const pendingTasks = useMemo(
    () => todayTasks.filter((t) => !t.completedToday),
    [todayTasks]
  );
  const previewQuests = useMemo(
    () => pendingTasks.slice(0, MAX_PREVIEW_QUESTS),
    [pendingTasks]
  );
  const remainingPending = Math.max(0, pendingTasks.length - previewQuests.length);

  // Real progression math for Next Milestone
  const statLevels = useMemo(
    () => Object.values(stats).map((s) => levelFromXp(s.xp).level),
    [stats]
  );
  const sumStatLevels = statLevels.reduce((sum, l) => sum + l, 0);
  const statCount = Math.max(1, statLevels.length);
  const averageStatLevel = sumStatLevels / statCount;
  const levelProgressPct = Math.max(
    0,
    Math.min(100, Math.round((averageStatLevel - characterLevel) * 100))
  );
  const statLevelsNeededForNextGlobal = Math.max(
    1,
    (characterLevel + 1) * statCount - sumStatLevels
  );

  const currentTier = useMemo(
    () => RANK_TIERS.find((t) => characterLevel >= t.min && characterLevel <= t.max) ?? RANK_TIERS[0],
    [characterLevel]
  );
  const nextTier = useMemo(
    () => RANK_TIERS.find((t) => t.min > characterLevel) ?? null,
    [characterLevel]
  );
  const rankLevelsRemaining = nextTier ? nextTier.min - characterLevel : 0;
  const rankProgressPct = nextTier
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(((averageStatLevel - currentTier.min) / (nextTier.min - currentTier.min)) * 100)
        )
      )
    : 100;

  const nextAchievement = useMemo(
    () =>
      getNextLockedAchievement({
        achievements,
        characterLevel,
        currentStreak,
        tasks,
        workouts,
      }),
    [achievements, characterLevel, currentStreak, tasks, workouts]
  );

  const fallbackItems = useMemo(
    () => (activityError ? fallbackActivityFromStore(workouts, studySessions) : []),
    [activityError, workouts, studySessions]
  );

  return (
    <div className="flex flex-col gap-5">
      {/* A. Player Header — Your Journey */}
      <HeroCard />

      {/*
        Aligned 2×2 desktop grid:
        - Row 1: Quest Board (left) & Quick Actions (right) share exact top & bottom edges.
        - Row 2: Recent Activity (left) & Next Milestone (right) share exact top & bottom edges.
        On mobile/tablet (< lg), order keeps Quick Actions thumb-accessible near the top.
      */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]">
        {/* B. Quest Board — Small Preview (Row 1, Left on desktop) */}
        <section
          aria-labelledby="home-quests-heading"
          className="rpg-panel order-2 flex h-full min-w-0 flex-col p-4 sm:p-5 lg:order-1"
        >
          <div className="mb-3.5 flex min-h-[36px] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="rpg-inset-well flex h-8 w-8 shrink-0 items-center justify-center border-[var(--rpg-gold)]/40">
                <PixelIcon name="quest-scroll" size={18} />
              </span>
              <div className="min-w-0">
                <h2
                  id="home-quests-heading"
                  className="font-display text-sm font-bold leading-tight text-[var(--rpg-text)]"
                >
                  Quest board
                </h2>
                <p className="font-mono-tabular mt-0.5 text-[11px] leading-none text-[var(--rpg-dim)]">
                  {todayTasks.length > 0
                    ? `${completedTodayCount}/${todayTasks.length} cleared today`
                    : "Your next objective awaits"}
                </p>
              </div>
            </div>

            {pendingTasks.length > 0 && (
              <span className="font-mono-tabular shrink-0 rounded border border-[var(--rpg-gold)]/30 bg-[var(--rpg-gold)]/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--rpg-gold)]">
                {pendingTasks.length} active
              </span>
            )}
          </div>

          {todayTasks.length > 0 && (
            <div className="rpg-inset-well relative mb-3 h-2 overflow-hidden p-[1px]">
              <div
                className="h-full rounded-[2px] bg-gradient-to-r from-[var(--rpg-copper)] via-[var(--rpg-gold)] to-[var(--rpg-gold-light)] transition-all"
                style={{ width: `${(completedTodayCount / todayTasks.length) * 100}%` }}
              />
              <span
                aria-hidden="true"
                className="rpg-meter-notches pointer-events-none absolute inset-0"
              />
            </div>
          )}

          <div className="flex flex-1 flex-col gap-2">
            {previewQuests.map((task) => (
              <QuestCard key={task.id} task={task} compact />
            ))}

            {todayTasks.length > 0 && previewQuests.length === 0 && (
              <div className="flex flex-1 flex-col items-center justify-center rounded-md border border-[var(--status-success)]/30 bg-[var(--status-success)]/[0.07] px-4 py-6 text-center">
                <p className="text-xs font-semibold text-[var(--status-success)]">
                  All active quests cleared for today
                </p>
                <p className="mt-1 text-[11px] text-[var(--rpg-muted)]">
                  Rest up or add another quest when you&apos;re ready.
                </p>
              </div>
            )}

            {todayTasks.length === 0 && (
              <div className="flex flex-1 flex-col items-center justify-center rounded-md border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 px-4 py-6 text-center">
                <Target
                  size={20}
                  className="mb-1.5 text-[var(--rpg-dim)]"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-[var(--rpg-text)]">
                  No active quests yet
                </p>
                <p className="mt-1 text-[11px] text-[var(--rpg-muted)]">
                  Add one small quest to start earning XP today.
                </p>
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[var(--rpg-gold)]/50 bg-[var(--rpg-gold)] px-3 py-1.5 text-xs font-bold text-[var(--rpg-bg-deep)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
                >
                  <Plus size={13} aria-hidden="true" />
                  New Quest
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--rpg-border-muted)] pt-3">
            <span className="truncate text-[11px] text-[var(--rpg-dim)]">
              {remainingPending > 0
                ? `+${remainingPending} more ${remainingPending === 1 ? "quest" : "quests"} waiting`
                : "Full quest & habit journal"}
            </span>
            <Link
              href="/habits"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--rpg-gold)] transition-colors hover:text-[var(--rpg-gold-light)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              <span>View All Quests</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* C. Quick Actions — Take Action (Row 1, Right on desktop) */}
        <section
          aria-labelledby="home-actions-heading"
          className="rpg-panel order-1 flex h-full min-w-0 flex-col p-4 sm:p-5 lg:order-2"
        >
          <div className="mb-3.5 flex min-h-[36px] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="rpg-inset-well flex h-8 w-8 shrink-0 items-center justify-center border-[var(--rpg-gold)]/40">
                <Compass size={16} className="text-[var(--rpg-gold)]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="home-actions-heading"
                  className="font-display text-sm font-bold leading-tight text-[var(--rpg-text)]"
                >
                  Quick actions
                </h2>
                <p className="mt-0.5 text-[11px] leading-none text-[var(--rpg-dim)]">
                  Jump into your next move
                </p>
              </div>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <Link
              href="/gym"
              className="group flex min-h-[50px] items-center justify-between gap-2.5 rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2 transition-colors hover:border-[var(--rpg-gold)]/55 hover:bg-[var(--rpg-panel-raised)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <PixelIcon name="strength" size={20} />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-[var(--rpg-text)] group-hover:text-[var(--rpg-gold)]">
                    Log Workout
                  </span>
                  <span className="block truncate text-[11px] text-[var(--rpg-dim)]">
                    Strength training &amp; PRs
                  </span>
                </span>
              </span>
              <ChevronRight
                size={15}
                className="shrink-0 text-[var(--rpg-dim)] transition-colors group-hover:text-[var(--rpg-gold)]"
                aria-hidden="true"
              />
            </Link>

            <Link
              href="/study"
              className="group flex min-h-[50px] items-center justify-between gap-2.5 rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2 transition-colors hover:border-[var(--rpg-gold)]/55 hover:bg-[var(--rpg-panel-raised)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <PixelIcon name="focus" size={20} />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-[var(--rpg-text)] group-hover:text-[var(--rpg-gold)]">
                    Start Study Session
                  </span>
                  <span className="block truncate text-[11px] text-[var(--rpg-dim)]">
                    Deep focus &amp; discipline XP
                  </span>
                </span>
              </span>
              <ChevronRight
                size={15}
                className="shrink-0 text-[var(--rpg-dim)] transition-colors group-hover:text-[var(--rpg-gold)]"
                aria-hidden="true"
              />
            </Link>

            <Link
              href="/habits"
              className="group flex min-h-[50px] items-center justify-between gap-2.5 rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2 transition-colors hover:border-[var(--rpg-gold)]/55 hover:bg-[var(--rpg-panel-raised)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <PixelIcon name="quest-scroll" size={20} />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-[var(--rpg-text)] group-hover:text-[var(--rpg-gold)]">
                    View Quests
                  </span>
                  <span className="block truncate text-[11px] text-[var(--rpg-dim)]">
                    Habits &amp; one-time quests
                  </span>
                </span>
              </span>
              <ChevronRight
                size={15}
                className="shrink-0 text-[var(--rpg-dim)] transition-colors group-hover:text-[var(--rpg-gold)]"
                aria-hidden="true"
              />
            </Link>

            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="group flex min-h-[50px] w-full items-center justify-between gap-2.5 rounded-md border border-[var(--rpg-gold)]/40 bg-[var(--rpg-gold)]/10 px-3 py-2 text-left transition-colors hover:bg-[var(--rpg-gold)]/16 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--rpg-gold)]/50 bg-[var(--rpg-bg-deep)] text-[var(--rpg-gold)]">
                  <Plus size={13} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-[var(--rpg-gold)]">
                    New Quest
                  </span>
                  <span className="block truncate text-[11px] text-[var(--rpg-muted)]">
                    Add a habit or one-time quest
                  </span>
                </span>
              </span>
              <ChevronRight
                size={15}
                className="shrink-0 text-[var(--rpg-gold)]"
                aria-hidden="true"
              />
            </button>
          </div>
        </section>

        {/* D. Recent Activity — Your Latest Feats (Row 2, Left on desktop) */}
        <section
          aria-labelledby="home-activity-heading"
          className="rpg-panel order-4 flex h-full min-w-0 flex-col p-4 sm:p-5 lg:order-3"
        >
          <div className="mb-3.5 flex min-h-[36px] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="rpg-inset-well flex h-8 w-8 shrink-0 items-center justify-center border-[var(--rpg-gold)]/40">
                <ScrollText size={16} className="text-[var(--rpg-gold)]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="home-activity-heading"
                  className="font-display text-sm font-bold leading-tight text-[var(--rpg-text)]"
                >
                  Recent activity
                </h2>
                <p className="mt-0.5 text-[11px] leading-none text-[var(--rpg-dim)]">
                  Your latest recorded feats
                </p>
              </div>
            </div>
            <span className="shrink-0 text-[10px] font-semibold tracking-wider uppercase text-[var(--rpg-dim)]">
              Ledger
            </span>
          </div>

          <div className="flex flex-1 flex-col">
            {activity === null && !activityError ? (
              <div className="flex flex-col gap-1.5">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-11 animate-pulse rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]"
                  />
                ))}
              </div>
            ) : activityError ? (
              fallbackItems.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-md border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 px-4 py-5 text-center">
                  <p className="text-xs text-[var(--rpg-muted)]">
                    Your latest workouts, study sessions, and completed quests will appear here.
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {fallbackItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex min-h-[44px] items-center justify-between gap-3 rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PixelIcon
                          name={item.category === "Workout" ? "strength" : "focus"}
                          size={18}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--rpg-text)]">
                            {item.title}
                          </p>
                          <p className="truncate text-[11px] text-[var(--rpg-dim)]">
                            {item.category} · {item.dateLabel}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )
            ) : activity && activity.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-md border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 px-4 py-6 text-center">
                <p className="text-xs font-semibold text-[var(--rpg-text)]">
                  Your chronicle begins today
                </p>
                <p className="mt-1 text-[11px] text-[var(--rpg-muted)]">
                  Complete a quest, log a workout, or finish a study session to record your first
                  feat.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {activity?.map((item) => (
                  <li
                    key={item.id}
                    className="flex min-h-[44px] items-center justify-between gap-3 rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PixelIcon
                        name={activityIconName(item.category, item.statType)}
                        size={18}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--rpg-text)]">
                          {item.title}
                        </p>
                        <p
                          className="truncate text-[11px] text-[var(--rpg-dim)]"
                          suppressHydrationWarning
                        >
                          <span style={{ color: STAT_COLORS[item.statType] }}>
                            {item.category}
                          </span>
                          {" · "}
                          {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-tabular inline-flex min-w-[82px] shrink-0 items-center justify-center gap-1 rounded border border-[var(--rpg-gold)]/30 bg-[var(--rpg-gold)]/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--rpg-gold)]">
                      <PixelIcon name="xp-star" size={12} />
                      +{item.xpEarned} XP
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--rpg-border-muted)] pt-3">
            <span className="truncate text-[11px] text-[var(--rpg-dim)]">
              Full history &amp; heatmap
            </span>
            <Link
              href="/analytics"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--rpg-gold)] transition-colors hover:text-[var(--rpg-gold-light)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              <span>View Journey</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* E. Next Milestone — What's Ahead (Row 2, Right on desktop) */}
        <section
          aria-labelledby="home-milestone-heading"
          className="rpg-panel order-3 flex h-full min-w-0 flex-col p-4 sm:p-5 lg:order-4"
        >
          <div className="mb-3.5 flex min-h-[36px] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="rpg-inset-well flex h-8 w-8 shrink-0 items-center justify-center border-[var(--rpg-gold)]/40">
                <Trophy size={16} className="text-[var(--rpg-gold)]" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="home-milestone-heading"
                  className="font-display text-sm font-bold leading-tight text-[var(--rpg-text)]"
                >
                  Next milestone
                </h2>
                <p className="mt-0.5 text-[11px] leading-none text-[var(--rpg-dim)]">
                  What you&apos;re approaching
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-2.5">
            {/* Primary upcoming target: Next Rank Promotion (or Next Level at max rank) */}
            <div className="rpg-inset-well p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold tracking-wider uppercase text-[var(--rpg-dim)]">
                    {nextTier ? "Rank promotion" : "Global level"}
                  </p>
                  <p
                    className="mt-0.5 truncate text-sm font-bold"
                    style={{ color: nextTier ? nextTier.color : "var(--rpg-gold)" }}
                  >
                    {nextTier ? nextTier.rank : `Level ${characterLevel + 1}`}
                  </p>
                </div>
                <span className="font-mono-tabular shrink-0 rounded border border-[var(--rpg-border-muted)] bg-[var(--rpg-panel)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rpg-text)]">
                  {nextTier ? `Lv ${nextTier.min}` : `${levelProgressPct}%`}
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[var(--rpg-muted)]">
                <span className="font-mono-tabular">
                  {nextTier
                    ? `Lv ${characterLevel} → Lv ${nextTier.min}`
                    : `${rank} · Max rank`}
                </span>
                <span className="font-mono-tabular">
                  {nextTier
                    ? `${rankLevelsRemaining} ${rankLevelsRemaining === 1 ? "level" : "levels"} left`
                    : `${statLevelsNeededForNextGlobal} stat ${statLevelsNeededForNextGlobal === 1 ? "level-up" : "level-ups"}`}
                </span>
              </div>

              <div className="relative mt-1.5 h-2 overflow-hidden rounded-[3px] border border-[var(--rpg-border-muted)] bg-[var(--rpg-bg-deep)] p-[1px]">
                <div
                  className="h-full rounded-[2px] transition-all"
                  style={{
                    width: `${nextTier ? rankProgressPct : levelProgressPct}%`,
                    background: nextTier ? nextTier.color : "var(--rpg-gold)",
                  }}
                />
              </div>

              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--rpg-dim)]">
                <Sparkles size={12} className="shrink-0 text-[var(--rpg-gold)]" aria-hidden="true" />
                <span>
                  Next global level in {statLevelsNeededForNextGlobal} attribute{" "}
                  {statLevelsNeededForNextGlobal === 1 ? "level-up" : "level-ups"}
                </span>
              </p>
            </div>

            {/* Secondary real locked achievement, when available */}
            {nextAchievement && (
              <div className="rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/75 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <PixelIcon name="trophy" size={16} />
                    <p className="truncate text-xs font-semibold text-[var(--rpg-text)]">
                      {nextAchievement.title}
                    </p>
                  </div>
                  <span className="font-mono-tabular shrink-0 text-[11px] font-semibold text-[var(--rpg-gold)]">
                    {nextAchievement.pct}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-[2px] bg-[var(--rpg-bg-deep)]">
                  <div
                    className="h-full rounded-[2px] bg-[var(--rpg-gold)] transition-all"
                    style={{ width: `${nextAchievement.pct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[var(--rpg-dim)]">
                  <span className="font-mono-tabular truncate">{nextAchievement.currentLabel}</span>
                  <span className="shrink-0">{nextAchievement.remainingLabel}</span>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--rpg-border-muted)] pt-3">
            <span className="truncate text-[11px] text-[var(--rpg-dim)]">
              Attributes &amp; achievements
            </span>
            <Link
              href="/profile"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--rpg-gold)] transition-colors hover:text-[var(--rpg-gold-light)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              <span>View Character</span>
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      <TaskEditor open={editorOpen} onClose={() => setEditorOpen(false)} defaultType="quest" />
    </div>
  );
}
