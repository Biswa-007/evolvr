"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Flame, Plus, Repeat, Trophy } from "lucide-react";
import { useEvolvrStore } from "@/lib/store";
import { HabitCard } from "@/components/habits/HabitCard";
import { TaskEditor } from "@/components/dashboard/TaskEditor";
import { PixelIcon } from "@/components/ui/PixelIcon";

export default function HabitsPage() {
  const tasks = useEvolvrStore((s) => s.tasks);
  const currentStreak = useEvolvrStore((s) => s.currentStreak);
  const longestStreak = useEvolvrStore((s) => s.longestStreak);
  const [editorOpen, setEditorOpen] = useState(false);

  const habits = tasks.filter((t) => t.type === "habit");
  const completedToday = habits.filter((h) => h.completedToday).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rpg-muted)] transition-colors hover:text-[var(--rpg-gold)]"
          >
            <ArrowLeft size={13} aria-hidden="true" />
            Quest board
          </Link>
          <div className="flex items-center gap-3">
            <span className="rpg-inset-well flex h-11 w-11 shrink-0 items-center justify-center border-[var(--rpg-gold)]/40">
              <PixelIcon name="quest-scroll" size={24} />
            </span>
            <div>
              <h1 className="rpg-title text-2xl font-bold text-[var(--rpg-text)] sm:text-3xl">
                Daily Habits
              </h1>
              <p className="mt-0.5 text-xs text-[var(--rpg-dim)]">
                {habits.length > 0
                  ? `${completedToday}/${habits.length} habits cleared today`
                  : "Recurring daily actions that build your streak."}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditorOpen(true)}
          className="rpg-btn-gold inline-flex min-h-[44px] items-center gap-1.5 rounded-md border bg-[var(--rpg-gold)] px-4 py-2 text-xs font-bold text-[var(--rpg-bg-deep)] transition-all hover:opacity-95 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
        >
          <Plus size={15} aria-hidden="true" />
          New habit
        </button>
      </div>

      {/* Streak summary panel */}
      <section className="rpg-panel grid grid-cols-2 gap-3 p-4 sm:gap-4 sm:p-5">
        <div className="rpg-inset-well p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--rpg-muted)]">
            <Flame size={14} className="text-[var(--rpg-gold)]" aria-hidden="true" />
            <span>Current action streak</span>
          </div>
          <p className="mt-1.5 flex items-baseline gap-1">
            <span className="font-pixel text-2xl text-[var(--rpg-gold)]">{currentStreak}</span>
            <span className="text-xs font-medium text-[var(--rpg-muted)]">
              {currentStreak === 1 ? "day" : "days"}
            </span>
          </p>
        </div>

        <div className="rpg-inset-well p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--rpg-muted)]">
            <Trophy size={14} className="text-[var(--rpg-text)]" aria-hidden="true" />
            <span>Longest action streak</span>
          </div>
          <p className="mt-1.5 flex items-baseline gap-1">
            <span className="font-pixel text-2xl text-[var(--rpg-text)]">{longestStreak}</span>
            <span className="text-xs font-medium text-[var(--rpg-muted)]">
              {longestStreak === 1 ? "day" : "days"}
            </span>
          </p>
        </div>
      </section>

      {/* Habits list / empty state */}
      <section className="rpg-panel p-4 sm:p-5">
        {habits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 px-4 py-10 text-center">
            <Repeat
              size={26}
              className="mx-auto mb-2 text-[var(--rpg-dim)]"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-[var(--rpg-text)]">No habits tracked yet</p>
            <p className="mt-1 text-xs text-[var(--rpg-muted)]">
              Create one small daily habit to start building consistency and attribute XP.
            </p>
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--rpg-gold)] px-4 py-2 text-xs font-bold text-[var(--rpg-bg-deep)] transition-opacity hover:opacity-95"
            >
              <Plus size={14} aria-hidden="true" />
              Create first habit
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {habits.map((h) => (
              <HabitCard key={h.id} task={h} />
            ))}
          </div>
        )}
      </section>

      <TaskEditor open={editorOpen} onClose={() => setEditorOpen(false)} defaultType="habit" />
    </div>
  );
}
