"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Flame,
  Plus,
  Repeat,
  ScrollText,
  Trophy,
} from "lucide-react";
import { useEvolvrStore } from "@/lib/store";
import { HabitCard } from "@/components/habits/HabitCard";
import { QuestCard } from "@/components/dashboard/QuestCard";
import { TaskEditor } from "@/components/dashboard/TaskEditor";
import { PixelIcon } from "@/components/ui/PixelIcon";
import { cn } from "@/lib/utils";
import type { Task, TaskType } from "@/lib/types";

type QuestFilter = "all" | "habit" | "quest" | "completed";

function isTaskCompleted(task: Task): boolean {
  return task.type === "quest" ? Boolean(task.completedAt) : task.completedToday;
}

export default function QuestsPage() {
  const tasks = useEvolvrStore((s) => s.tasks);
  const currentStreak = useEvolvrStore((s) => s.currentStreak);
  const longestStreak = useEvolvrStore((s) => s.longestStreak);

  const [filter, setFilter] = useState<QuestFilter>("all");
  const [editorOpen, setEditorOpen] = useState(false);

  const habits = useMemo(
    () => tasks.filter((t) => t.type === "habit"),
    [tasks]
  );
  const completedHabitsToday = useMemo(
    () => habits.filter((h) => h.completedToday).length,
    [habits]
  );
  const openQuests = useMemo(
    () => tasks.filter((t) => t.type === "quest" && !t.completedAt),
    [tasks]
  );
  const completedQuests = useMemo(
    () => tasks.filter((t) => t.type === "quest" && Boolean(t.completedAt)),
    [tasks]
  );
  const completedItems = useMemo(
    () => tasks.filter((t) => isTaskCompleted(t)),
    [tasks]
  );

  // Order incomplete items first within each group so actionable entries surface at the top.
  const orderedHabits = useMemo(
    () =>
      [...habits].sort((a, b) => Number(a.completedToday) - Number(b.completedToday)),
    [habits]
  );
  const orderedCompleted = useMemo(
    () =>
      [...completedItems].sort((a, b) => {
        const aTime = a.completedAt ? Date.parse(a.completedAt) : 0;
        const bTime = b.completedAt ? Date.parse(b.completedAt) : 0;
        return bTime - aTime;
      }),
    [completedItems]
  );

  const editorDefaultType: TaskType = filter === "habit" ? "habit" : "quest";

  const filters: { id: QuestFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: tasks.length },
    { id: "habit", label: "Daily Habits", count: habits.length },
    { id: "quest", label: "One-Time Quests", count: openQuests.length },
    { id: "completed", label: "Completed", count: completedItems.length },
  ];

  const activeCount =
    filter === "all"
      ? tasks.length
      : filter === "habit"
        ? habits.length
        : filter === "quest"
          ? openQuests.length
          : completedItems.length;

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link
            href="/"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rpg-muted)] transition-colors hover:text-[var(--rpg-gold)]"
          >
            <ArrowLeft size={13} aria-hidden="true" />
            Home
          </Link>
          <div className="flex items-center gap-3">
            <span className="rpg-inset-well flex h-11 w-11 shrink-0 items-center justify-center border-[var(--rpg-gold)]/40">
              <PixelIcon name="quest-scroll" size={24} />
            </span>
            <div className="min-w-0">
              <h1 className="rpg-title text-2xl font-bold text-[var(--rpg-text)] sm:text-3xl">
                Quests
              </h1>
              <p className="mt-0.5 text-xs text-[var(--rpg-dim)]">
                Your complete journal of recurring daily habits and one-time quests.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditorOpen(true)}
          className="rpg-btn-gold inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md border bg-[var(--rpg-gold)] px-4 py-2 text-xs font-bold text-[var(--rpg-bg-deep)] transition-all hover:opacity-95 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
        >
          <Plus size={15} aria-hidden="true" />
          New Quest
        </button>
      </div>

      {/* Compact Summary Bar */}
      <section
        aria-label="Quest summary"
        className="rpg-panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:gap-4 sm:p-5"
      >
        <div className="rpg-inset-well p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--rpg-muted)]">
            <Repeat size={13} className="shrink-0 text-[var(--attr-endurance)]" aria-hidden="true" />
            <span className="truncate">Daily habits cleared</span>
          </div>
          <p className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-pixel text-2xl leading-none text-[var(--rpg-text)]">
              {completedHabitsToday}/{habits.length}
            </span>
            <span className="text-[11px] font-medium text-[var(--rpg-dim)]">today</span>
          </p>
        </div>

        <div className="rpg-inset-well p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--rpg-muted)]">
            <ScrollText size={13} className="shrink-0 text-[var(--rpg-gold)]" aria-hidden="true" />
            <span className="truncate">Open one-time quests</span>
          </div>
          <p className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-pixel text-2xl leading-none text-[var(--rpg-gold)]">
              {openQuests.length}
            </span>
            <span className="text-[11px] font-medium text-[var(--rpg-dim)]">
              {completedQuests.length > 0 ? `${completedQuests.length} completed` : "active"}
            </span>
          </p>
        </div>

        <div className="rpg-inset-well p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--rpg-muted)]">
            <Flame size={13} className="shrink-0 text-[var(--rpg-gold)]" aria-hidden="true" />
            <span className="truncate">Action streak</span>
          </div>
          <p className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-pixel text-2xl leading-none text-[var(--rpg-gold)]">
              {currentStreak}
            </span>
            <span className="text-[11px] font-medium text-[var(--rpg-dim)]">
              {currentStreak === 1 ? "day" : "days"} · best {longestStreak}d
            </span>
          </p>
        </div>
      </section>

      {/* Quest Journal Panel with Persistent Filters & Scrollable List */}
      <section className="rpg-panel flex min-w-0 flex-col p-4 sm:p-5">
        {/* Category Filters (always visible above scroll area) */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rpg-border-muted)] pb-3.5">
          <div
            role="tablist"
            aria-label="Filter quests"
            className="flex flex-wrap items-center gap-1.5"
          >
            {filters.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item.id)}
                  className={cn(
                    "inline-flex min-h-[38px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                    active
                      ? "border-[var(--rpg-gold)]/55 bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
                      : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] text-[var(--rpg-muted)] hover:border-[var(--rpg-border)] hover:text-[var(--rpg-text)]"
                  )}
                >
                  <span>{item.label}</span>
                  <span
                    className={cn(
                      "font-mono-tabular rounded px-1.5 py-0.5 text-[10px] leading-none",
                      active
                        ? "bg-[var(--rpg-gold)]/20 text-[var(--rpg-gold)]"
                        : "bg-[var(--rpg-bg-deep)] text-[var(--rpg-dim)]"
                    )}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <span className="font-mono-tabular text-[11px] text-[var(--rpg-dim)]">
            Showing {activeCount} {activeCount === 1 ? "entry" : "entries"}
          </span>
        </div>

        {/* Dedicated Scrollable Quest Collection */}
        <div
          tabIndex={0}
          role="region"
          aria-label="Quest journal entries"
          className="rpg-scroll-area flex max-h-[460px] flex-col gap-5 overflow-y-auto overflow-x-hidden overscroll-contain pr-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] sm:max-h-[490px]"
        >
          {/* ALL VIEW */}
          {filter === "all" && (
            <>
              {tasks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 px-4 py-10 text-center">
                  <ScrollText
                    size={26}
                    className="mx-auto mb-2 text-[var(--rpg-dim)]"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-semibold text-[var(--rpg-text)]">
                    Your quest journal is empty
                  </p>
                  <p className="mt-1 text-xs text-[var(--rpg-muted)]">
                    Add a recurring daily habit or a one-time quest to start earning XP.
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditorOpen(true)}
                    className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-[var(--rpg-gold)] px-4 py-2 text-xs font-bold text-[var(--rpg-bg-deep)] transition-opacity hover:opacity-95"
                  >
                    <Plus size={14} aria-hidden="true" />
                    Create First Quest
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Repeat
                          size={14}
                          className="text-[var(--attr-endurance)]"
                          aria-hidden="true"
                        />
                        <h2 className="font-display text-xs font-bold tracking-wider uppercase text-[var(--rpg-text)]">
                          Daily Habits
                        </h2>
                        <span className="font-mono-tabular text-[11px] text-[var(--rpg-dim)]">
                          ({habits.length})
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--rpg-dim)]">Resets daily</span>
                    </div>

                    {orderedHabits.length === 0 ? (
                      <p className="rounded-md border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/50 px-3.5 py-4 text-xs text-[var(--rpg-muted)]">
                        No daily habits yet. Create one to build a recurring streak.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {orderedHabits.map((habit) => (
                          <HabitCard key={habit.id} task={habit} />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ScrollText
                          size={14}
                          className="text-[var(--rpg-gold)]"
                          aria-hidden="true"
                        />
                        <h2 className="font-display text-xs font-bold tracking-wider uppercase text-[var(--rpg-text)]">
                          One-Time Quests
                        </h2>
                        <span className="font-mono-tabular text-[11px] text-[var(--rpg-dim)]">
                          ({openQuests.length} open
                          {completedQuests.length > 0 ? ` · ${completedQuests.length} done` : ""})
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--rpg-dim)]">Cleared once</span>
                    </div>

                    {openQuests.length === 0 && completedQuests.length === 0 ? (
                      <p className="rounded-md border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/50 px-3.5 py-4 text-xs text-[var(--rpg-muted)]">
                        No one-time quests yet. Add an independent task whenever you want a focused
                        challenge.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {openQuests.map((quest) => (
                          <QuestCard key={quest.id} task={quest} />
                        ))}
                        {completedQuests.map((quest) => (
                          <QuestCard key={quest.id} task={quest} />
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {/* DAILY HABITS VIEW */}
          {filter === "habit" &&
            (orderedHabits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 px-4 py-10 text-center">
                <Repeat
                  size={24}
                  className="mx-auto mb-2 text-[var(--rpg-dim)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[var(--rpg-text)]">
                  No daily habits tracked yet
                </p>
                <p className="mt-1 text-xs text-[var(--rpg-muted)]">
                  Recurring actions reset each day and build your streak.
                </p>
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-[var(--rpg-gold)] px-4 py-2 text-xs font-bold text-[var(--rpg-bg-deep)] transition-opacity hover:opacity-95"
                >
                  <Plus size={14} aria-hidden="true" />
                  New Daily Habit
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {orderedHabits.map((habit) => (
                  <HabitCard key={habit.id} task={habit} />
                ))}
              </div>
            ))}

          {/* ONE-TIME QUESTS VIEW */}
          {filter === "quest" &&
            (openQuests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 px-4 py-10 text-center">
                <Trophy
                  size={24}
                  className="mx-auto mb-2 text-[var(--rpg-dim)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[var(--rpg-text)]">
                  No open one-time quests
                </p>
                <p className="mt-1 text-xs text-[var(--rpg-muted)]">
                  {completedQuests.length > 0
                    ? `All ${completedQuests.length} completed one-time quests are saved in the Completed tab.`
                    : "Create an independent quest to tackle a specific goal."}
                </p>
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-[var(--rpg-gold)] px-4 py-2 text-xs font-bold text-[var(--rpg-bg-deep)] transition-opacity hover:opacity-95"
                >
                  <Plus size={14} aria-hidden="true" />
                  New One-Time Quest
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {openQuests.map((quest) => (
                  <QuestCard key={quest.id} task={quest} />
                ))}
              </div>
            ))}

          {/* COMPLETED VIEW */}
          {filter === "completed" &&
            (orderedCompleted.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 px-4 py-10 text-center">
                <CheckCircle2
                  size={24}
                  className="mx-auto mb-2 text-[var(--rpg-dim)]"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-[var(--rpg-text)]">
                  Nothing completed yet
                </p>
                <p className="mt-1 text-xs text-[var(--rpg-muted)]">
                  Completed one-time quests and today&apos;s cleared habits will appear here.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {orderedCompleted.map((item) =>
                  item.type === "habit" ? (
                    <HabitCard key={item.id} task={item} />
                  ) : (
                    <QuestCard key={item.id} task={item} />
                  )
                )}
              </div>
            ))}
        </div>
      </section>

      <TaskEditor
        key={editorDefaultType}
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        defaultType={editorDefaultType}
      />
    </div>
  );
}
