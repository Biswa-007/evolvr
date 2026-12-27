"use client";

import { useRef, useState } from "react";
import { Check, Flame, Repeat, X } from "lucide-react";
import { Task } from "@/lib/types";
import { useEvolvrStore } from "@/lib/store";
import { STAT_COLORS, STAT_LABELS } from "@/lib/xp-engine";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";
import { cn } from "@/lib/utils";

export function HabitCard({ task }: { task: Task }) {
  const completeTask = useEvolvrStore((s) => s.completeTask);
  const removeTask = useEvolvrStore((s) => s.removeTask);
  const ref = useRef<HTMLButtonElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const color = STAT_COLORS[task.statType];

  async function handleComplete() {
    if (task.completedToday || submitting) return;
    setError(null);
    setSubmitting(true);

    const rect = ref.current?.getBoundingClientRect();
    const origin = rect
      ? { x: ((rect.left + rect.width / 2) / window.innerWidth) * 100, y: (rect.top / window.innerHeight) * 100 }
      : undefined;

    try {
      const ok = await completeTask(task.id, origin);
      if (!ok) {
        setError("Failed to record completion. Tap to retry.");
      }
    } catch {
      setError("Failed to record completion. Tap to retry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={cn(
        "group flex flex-col gap-2 rounded-md border px-3.5 py-3 transition-colors sm:px-4",
        task.completedToday
          ? "border-[var(--status-success)]/30 bg-[var(--rpg-inset)]/80"
          : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] hover:border-[var(--rpg-gold)]/45 hover:bg-[var(--rpg-panel-raised)]/90"
      )}
    >
      <div className="flex items-center gap-3">
        <button
          ref={ref}
          type="button"
          onClick={handleComplete}
          disabled={task.completedToday || submitting}
          aria-label={task.completedToday ? `${task.title} completed today` : `Complete ${task.title}`}
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
            task.completedToday
              ? "cursor-default border-[var(--status-success)]/50 bg-[var(--status-success)]/15"
              : "cursor-pointer border-[var(--rpg-border)] bg-[var(--rpg-bg-deep)] hover:border-[var(--rpg-gold)]/70",
            submitting && "cursor-wait opacity-60"
          )}
          style={
            !task.completedToday
              ? { borderColor: `color-mix(in srgb, ${color} 45%, var(--rpg-border))` }
              : undefined
          }
        >
          {task.completedToday ? (
            <Check size={17} className="text-[var(--status-success)]" aria-hidden="true" />
          ) : (
            <Flame size={17} style={{ color }} aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <p
              className={cn(
                "truncate text-xs font-semibold sm:text-sm",
                task.completedToday ? "text-[var(--rpg-muted)]" : "text-[var(--rpg-text)]"
              )}
            >
              {task.title}
            </p>
            <span className="hidden shrink-0 items-center gap-1 rounded border border-[var(--rpg-border-muted)] bg-[var(--rpg-bg-deep)] px-1.5 py-0.5 text-[9px] font-semibold tracking-wider uppercase text-[var(--rpg-muted)] sm:inline-flex">
              <Repeat size={9} aria-hidden="true" />
              Daily
            </span>
            {task.completedToday && (
              <span className="hidden shrink-0 rounded border border-[var(--status-success)]/35 bg-[var(--status-success)]/12 px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase text-[var(--status-success)] sm:inline-block">
                Cleared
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
            <span className="font-mono-tabular inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--rpg-gold)]">
              <Flame size={11} aria-hidden="true" />
              {task.streak ?? 0}d streak
            </span>
            {task.successRate !== undefined && (
              <span className="font-mono-tabular text-[10px] text-[var(--rpg-dim)]">
                {task.successRate}% 30d
              </span>
            )}
          </div>

          <div className="relative mt-1.5 h-1.5 max-w-[180px] overflow-hidden rounded-[2px] border border-[var(--rpg-border-muted)] bg-[var(--rpg-bg-deep)]">
            <div
              className="h-full transition-all"
              style={{ width: `${Math.min(100, Math.max(0, task.successRate ?? 0))}%`, background: color }}
            />
          </div>
        </div>

        <span
          className={cn(
            "font-mono-tabular inline-flex min-w-[82px] shrink-0 items-center justify-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold",
            task.completedToday
              ? "border-[var(--status-success)]/35 bg-[var(--status-success)]/10 text-[var(--status-success)]"
              : "border-[var(--rpg-gold)]/35 bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
          )}
        >
          <PixelIcon name="xp-star" size={12} />
          +{task.xpReward} XP
        </span>

        {confirmingDelete ? (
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
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-1.5 text-xs text-[var(--status-danger)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
