"use client";

import { useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Check, Flame, Loader2, X } from "lucide-react";
import type { Task } from "@/lib/types";
import { useEvolvrStore } from "@/lib/store";
import { STAT_COLORS, STAT_LABELS } from "@/lib/xp-engine";
import { cn } from "@/lib/utils";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";

const DIFFICULTY_PIPS: Record<Task["difficulty"], number> = {
  small: 1,
  medium: 2,
  hard: 3,
  major: 4,
};

const DIFFICULTY_LABEL: Record<Task["difficulty"], string> = {
  small: "SIDE QUEST",
  medium: "QUEST",
  hard: "CHALLENGE",
  major: "EPIC",
};

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function QuestCard({
  task,
  compact = false,
}: {
  task: Task;
  compact?: boolean;
}) {
  const completeTask = useEvolvrStore((s) => s.completeTask);
  const removeTask = useEvolvrStore((s) => s.removeTask);
  const ref = useRef<HTMLButtonElement>(null);
  const color = STAT_COLORS[task.statType];
  const prefersReducedMotion = useReducedMotion();

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);

  const isOneTimeCompleted = task.type === "quest" && Boolean(task.completedAt);
  const isCompleted = isOneTimeCompleted || task.completedToday;
  const completedDateLabel = formatShortDate(task.completedAt);
  const createdDateLabel = formatShortDate(task.createdAt);

  async function handleComplete() {
    if (isCompleted || completing) return;
    setCompleting(true);
    setCompletionError(null);

    const rect = ref.current?.getBoundingClientRect();
    const origin = rect
      ? {
          x: ((rect.left + rect.width / 2) / window.innerWidth) * 100,
          y: (rect.top / window.innerHeight) * 100,
        }
      : undefined;

    try {
      const ok: boolean | void = await completeTask(task.id, origin);
      if (ok === false) {
        setCompletionError("Could not record completion. Tap to retry.");
      }
    } catch {
      setCompletionError("Could not record completion. Tap to retry.");
    } finally {
      setCompleting(false);
    }
  }

  return (
    <div
      className={cn(
        "group flex flex-col gap-2 rounded-md border transition-colors",
        compact ? "px-3 py-2.5" : "px-3.5 py-3 sm:px-4",
        isCompleted
          ? "border-[var(--status-success)]/30 bg-[var(--rpg-inset)]/80"
          : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] hover:border-[var(--rpg-gold)]/45 hover:bg-[var(--rpg-panel-raised)]/90"
      )}
    >
      <div className="flex items-center gap-3">
        <button
          ref={ref}
          type="button"
          onClick={handleComplete}
          aria-label={isCompleted ? `${task.title} completed` : `Complete ${task.title}`}
          disabled={isCompleted || completing}
          className={cn(
            "flex shrink-0 items-center justify-center rounded-md border transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
            compact ? "h-10 w-10" : "h-11 w-11",
            isCompleted
              ? "cursor-default border-[var(--status-success)]/50 bg-[var(--status-success)]/15 text-[var(--status-success)]"
              : "border-[var(--rpg-border)] bg-[var(--rpg-bg-deep)] text-[var(--rpg-dim)] hover:border-[var(--rpg-gold)]/70 hover:text-[var(--rpg-gold)] disabled:opacity-60"
          )}
        >
          {isCompleted ? (
            <Check size={17} aria-hidden="true" />
          ) : completing ? (
            <Loader2 size={16} className="animate-spin text-[var(--rpg-gold)]" aria-hidden="true" />
          ) : (
            <motion.span
              whileTap={prefersReducedMotion ? undefined : { scale: 0.82 }}
              className="h-3 w-3 rounded-[2px]"
              style={{
                background: color,
                boxShadow: `0 0 9px color-mix(in srgb, ${color} 40%, transparent)`,
              }}
            />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <p
              className={cn(
                "truncate text-xs font-semibold sm:text-sm",
                isCompleted ? "text-[var(--rpg-muted)]" : "text-[var(--rpg-text)]"
              )}
            >
              {task.title}
            </p>
            {isCompleted && (
              <span className="hidden shrink-0 rounded border border-[var(--status-success)]/35 bg-[var(--status-success)]/12 px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase text-[var(--status-success)] sm:inline-block">
                {isOneTimeCompleted ? "Completed" : "Cleared"}
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span
              className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider uppercase"
              style={{ color }}
            >
              <PixelIcon name={STAT_PIXEL_ICON[task.statType]} size={13} />
              {STAT_LABELS[task.statType]}
            </span>
            <span className="text-[10px] font-medium tracking-wide text-[var(--rpg-dim)]">
              {DIFFICULTY_LABEL[task.difficulty]}
            </span>
            <span className="flex gap-[3px]" aria-hidden="true">
              {Array.from({ length: 4 }, (_, i) => (
                <i
                  key={i}
                  className="h-1.5 w-1.5 rounded-[1px]"
                  style={{
                    background:
                      i < DIFFICULTY_PIPS[task.difficulty] ? color : "var(--rpg-border-muted)",
                  }}
                />
              ))}
            </span>
            {task.type === "habit" && task.streak !== undefined && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--rpg-gold)]">
                <Flame size={11} aria-hidden="true" />
                {task.streak}d
              </span>
            )}
            {!compact && task.type === "quest" && isOneTimeCompleted && completedDateLabel && (
              <span
                className="text-[10px] font-medium text-[var(--status-success)]"
                suppressHydrationWarning
              >
                Done {completedDateLabel}
              </span>
            )}
            {!compact && task.type === "quest" && !isOneTimeCompleted && createdDateLabel && (
              <span className="text-[10px] text-[var(--rpg-dim)]" suppressHydrationWarning>
                Added {createdDateLabel}
              </span>
            )}
          </div>
        </div>

        <span
          className={cn(
            "font-mono-tabular inline-flex min-w-[82px] shrink-0 items-center justify-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold",
            isCompleted
              ? "border-[var(--status-success)]/35 bg-[var(--status-success)]/10 text-[var(--status-success)]"
              : "border-[var(--rpg-gold)]/35 bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
          )}
        >
          <PixelIcon name="xp-star" size={12} />
          +{task.xpReward} XP
        </span>

        {!compact && !isOneTimeCompleted &&
          (confirmingDelete ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => removeTask(task.id)}
                className="min-h-[36px] rounded px-2 py-1 text-[11px] font-semibold text-[var(--status-danger)] hover:bg-[var(--status-danger)]/10 focus-visible:outline-2 focus-visible:outline-[var(--rpg-gold)]"
              >
                Remove
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="min-h-[36px] rounded px-2 py-1 text-[11px] text-[var(--rpg-muted)] hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[var(--rpg-gold)]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-md text-[var(--rpg-dim)] opacity-100 transition-opacity hover:text-[var(--status-danger)] focus:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--rpg-gold)] sm:opacity-0 sm:group-hover:opacity-100"
              aria-label={`Remove ${task.title}`}
            >
              <X size={14} aria-hidden="true" />
            </button>
          ))}
      </div>

      {completionError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-md border border-[var(--status-danger)]/35 bg-[var(--status-danger)]/10 px-2.5 py-1.5 text-[11px] text-[var(--status-danger)]"
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
            {completionError}
          </span>
          <button
            type="button"
            onClick={handleComplete}
            className="shrink-0 rounded border border-[var(--status-danger)]/40 px-2 py-0.5 text-[10px] font-semibold hover:bg-[var(--status-danger)]/15"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
