"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Dumbbell,
  ListChecks,
  Plus,
  ScrollText,
  Sparkles,
  Swords,
  Target,
  Trophy,
} from "lucide-react";
import { HeroCard } from "@/components/dashboard/HeroCard";
import { StatBar } from "@/components/dashboard/StatBar";
import { QuestCard } from "@/components/dashboard/QuestCard";
import { TaskEditor } from "@/components/dashboard/TaskEditor";
import { BuildRadar } from "@/components/progress/BuildRadar";
import { PixelIcon } from "@/components/ui/PixelIcon";
import { useEvolvrStore } from "@/lib/store";
import type { StatType } from "@/lib/types";

const STAT_ORDER: StatType[] = ["strength", "endurance", "discipline", "physique", "recovery"];

export default function DashboardPage() {
  const stats = useEvolvrStore((s) => s.stats);
  const tasks = useEvolvrStore((s) => s.tasks);
  const workouts = useEvolvrStore((s) => s.workouts);
  const studySessions = useEvolvrStore((s) => s.studySessions);
  const achievements = useEvolvrStore((s) => s.achievements);
  const currentStreak = useEvolvrStore((s) => s.currentStreak);

  const [editorOpen, setEditorOpen] = useState(false);

  const completedCount = tasks.filter((t) => t.completedToday).length;
  const pendingTasks = useMemo(() => tasks.filter((task) => !task.completedToday), [tasks]);
  const unlockedAchievements = useMemo(
    () => achievements.filter((achievement) => achievement.unlocked),
    [achievements]
  );
  const totalXp = Object.values(stats).reduce((sum, stat) => sum + stat.xp, 0);
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-2 text-[10px] font-bold tracking-[0.24em] uppercase text-[var(--rpg-gold)]">
            <Sparkles size={12} aria-hidden="true" />
            Adventurer&apos;s hub
          </p>
          <h1 className="rpg-title text-2xl font-bold text-[var(--rpg-text)] sm:text-3xl">
            Today&apos;s Quests
          </h1>
          <p className="mt-1 text-xs text-[var(--rpg-dim)]" suppressHydrationWarning>
            {today} · Your next chapter starts here.
          </p>
        </div>

        <Link
          href="/analytics"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--rpg-border)] bg-[var(--rpg-panel)] px-3.5 py-2 text-xs font-semibold text-[var(--rpg-muted)] transition-colors hover:border-[var(--rpg-gold)]/50 hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
        >
          Journey Chronicle
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>

      <HeroCard />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(330px,0.85fr)]">
        {/* Left: Quest Board */}
        <section className="rpg-panel flex flex-col p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--rpg-gold)]/35 bg-[var(--rpg-gold)]/10 text-[var(--rpg-gold)]">
                <ScrollText size={18} aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-[var(--rpg-text)]">
                  Quest board
                </h2>
                <p className="text-[11px] text-[var(--rpg-dim)]">
                  Small actions. Real progression.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono-tabular text-xs font-medium text-[var(--rpg-muted)]">
                {completedCount}/{tasks.length} cleared
              </span>
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--rpg-gold)]/45 bg-[var(--rpg-gold)]/12 px-3 py-2 text-xs font-bold text-[var(--rpg-gold)] transition-colors hover:bg-[var(--rpg-gold)]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
              >
                <Plus size={14} aria-hidden="true" />
                New quest
              </button>
            </div>
          </div>

          <div className="mb-4 h-2 overflow-hidden rounded-sm border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]">
            <div
              className="h-full bg-gradient-to-r from-[var(--rpg-copper)] to-[var(--rpg-gold)] transition-all"
              style={{ width: `${tasks.length ? (completedCount / tasks.length) * 100 : 0}%` }}
            />
          </div>

          <div className="flex flex-1 flex-col gap-2.5">
            {tasks.map((task) => (
              <QuestCard key={task.id} task={task} />
            ))}
            {tasks.length === 0 && (
              <div className="rounded-xl border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 px-4 py-10 text-center">
                <Target
                  size={26}
                  className="mx-auto mb-2 text-[var(--rpg-dim)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[var(--rpg-text)]">
                  Your quest board is empty
                </p>
                <p className="mt-1 text-xs text-[var(--rpg-muted)]">
                  Add one small quest to begin today&apos;s run.
                </p>
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--rpg-gold)] px-3.5 py-2 text-xs font-bold text-[var(--rpg-bg-deep)] transition-opacity hover:opacity-95"
                >
                  <Plus size={14} aria-hidden="true" />
                  Create first quest
                </button>
              </div>
            )}
          </div>

          <Link
            href="/habits"
            className="mt-5 flex min-h-[40px] items-center justify-between border-t border-[var(--rpg-border-muted)] pt-3 text-xs font-semibold text-[var(--rpg-gold)] transition-colors hover:text-[var(--rpg-gold-light)]"
          >
            <span>Manage daily habits &amp; streaks</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </section>

        {/* Right: Attributes, Quick Actions, Recent Training, Milestones & Encouragement */}
        <div className="flex flex-col gap-5">
          {/* Character Attributes + Compact Sigil Preview */}
          <section className="rpg-panel p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Swords size={17} className="text-[var(--rpg-gold)]" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                  Character attributes
                </h2>
              </div>
              <span className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Current build
              </span>
            </div>

            <div className="flex flex-col gap-3.5">
              {STAT_ORDER.map((statType) => (
                <StatBar key={statType} statType={statType} xp={stats[statType].xp} />
              ))}
            </div>

            <div className="mt-4 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/70 p-3">
              <BuildRadar stats={stats} compact />
            </div>

            <Link
              href="/profile"
              className="mt-4 flex min-h-[40px] items-center justify-between border-t border-[var(--rpg-border-muted)] pt-3 text-xs font-semibold text-[var(--rpg-gold)] transition-colors hover:text-[var(--rpg-gold-light)]"
            >
              <span>Open character sheet</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </section>

          {/* Quick Actions */}
          <section className="rpg-panel p-4 sm:p-5">
            <h2 className="font-display mb-3 text-sm font-bold text-[var(--rpg-text)]">
              Quick actions
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--rpg-gold)]/40 bg-[var(--rpg-gold)]/10 px-3 py-2 text-left text-xs font-semibold text-[var(--rpg-gold)] transition-colors hover:bg-[var(--rpg-gold)]/18 focus-visible:outline-2 focus-visible:outline-[var(--rpg-gold)]"
              >
                <Plus size={15} aria-hidden="true" />
                <span>New quest</span>
              </button>

              <Link
                href="/gym"
                className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2 text-xs font-semibold text-[var(--rpg-text)] transition-colors hover:border-[var(--rpg-gold)]/45 hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-[var(--rpg-gold)]"
              >
                <Dumbbell size={15} className="text-[var(--stat-strength)]" aria-hidden="true" />
                <span>Log workout</span>
              </Link>

              <Link
                href="/study"
                className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2 text-xs font-semibold text-[var(--rpg-text)] transition-colors hover:border-[var(--rpg-gold)]/45 hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-[var(--rpg-gold)]"
              >
                <BookOpen size={15} className="text-[var(--stat-discipline)]" aria-hidden="true" />
                <span>Focus session</span>
              </Link>

              <Link
                href="/habits"
                className="flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2 text-xs font-semibold text-[var(--rpg-text)] transition-colors hover:border-[var(--rpg-gold)]/45 hover:text-[var(--rpg-gold)] focus-visible:outline-2 focus-visible:outline-[var(--rpg-gold)]"
              >
                <ListChecks size={15} className="text-[var(--stat-endurance)]" aria-hidden="true" />
                <span>Habits</span>
              </Link>
            </div>
          </section>

          {/* Recent Training */}
          <section className="rpg-panel p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <CalendarDays
                size={16}
                className="text-[var(--stat-endurance)]"
                aria-hidden="true"
              />
              <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                Recent training
              </h2>
            </div>

            {workouts.length === 0 && studySessions.length === 0 ? (
              <p className="py-3 text-xs text-[var(--rpg-muted)]">
                Your latest workouts and focus sessions will appear here.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {workouts.slice(0, 2).map((workout) => (
                  <div
                    key={workout.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PixelIcon name="strength" size={20} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--rpg-text)]">
                          {workout.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--rpg-dim)]">
                          {workout.date} · {workout.durationMinutes} min
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-[var(--stat-strength)]/35 bg-[var(--stat-strength)]/12 px-2 py-0.5 text-[10px] font-bold text-[var(--stat-strength)]">
                      STR
                    </span>
                  </div>
                ))}
                {studySessions.slice(0, 2).map((session) => (
                  <div
                    key={session.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PixelIcon name="discipline" size={20} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--rpg-text)]">
                          {session.subject}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--rpg-dim)]">
                          {session.date} · {session.durationMinutes} min
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-[var(--stat-discipline)]/35 bg-[var(--stat-discipline)]/12 px-2 py-0.5 text-[10px] font-bold text-[var(--stat-discipline)]">
                      FOCUS
                    </span>
                  </div>
                ))}
              </div>
            )}

            <Link
              href="/gym"
              className="mt-4 flex min-h-[40px] items-center justify-between border-t border-[var(--rpg-border-muted)] pt-3 text-xs font-semibold text-[var(--rpg-gold)] transition-colors hover:text-[var(--rpg-gold-light)]"
            >
              <span>Log an activity</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </section>

          {/* Unlocked Milestones */}
          <section className="rpg-panel p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy size={16} className="text-[var(--rpg-gold)]" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                  Unlocked milestones
                </h2>
              </div>
              {unlockedAchievements.length > 0 && (
                <span className="font-mono-tabular text-[11px] text-[var(--rpg-muted)]">
                  {unlockedAchievements.length} earned
                </span>
              )}
            </div>

            {unlockedAchievements.length === 0 ? (
              <p className="text-xs leading-relaxed text-[var(--rpg-muted)]">
                No milestones unlocked yet. Complete quests, build streaks, or log sessions to
                earn your first badge.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {unlockedAchievements.map((achievement) => (
                  <div
                    key={achievement.id}
                    className="flex items-center gap-2.5 rounded-lg border border-[var(--rpg-gold)]/25 bg-[var(--rpg-inset)] px-3 py-2"
                  >
                    <PixelIcon name="trophy" size={18} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--rpg-text)]">
                        {achievement.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--rpg-dim)]">
                        {achievement.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Encouraging action-chain inset */}
          <section className="rounded-xl border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2
                size={16}
                className="text-[var(--status-success)]"
                aria-hidden="true"
              />
              <p className="text-xs font-semibold text-[var(--rpg-text)]">Keep the chain alive</p>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--rpg-muted)]">
              You have {pendingTasks.length} open{" "}
              {pendingTasks.length === 1 ? "quest" : "quests"} and a {currentStreak}-day action
              streak. One meaningful action is enough to make today count.
            </p>
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-[var(--rpg-dim)]">
              <span className="font-mono-tabular">{totalXp.toLocaleString()} total XP earned</span>
              <span className="font-mono-tabular">{pendingTasks.length} remaining</span>
            </div>
          </section>
        </div>
      </div>

      <TaskEditor open={editorOpen} onClose={() => setEditorOpen(false)} defaultType="quest" />
    </div>
  );
}
