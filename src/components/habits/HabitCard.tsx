"use client";

import { useRef, useState } from "react";
import { Check, Flame } from "lucide-react";
import { Task } from "@/lib/types";
import { useEvolvrStore } from "@/lib/store";
import { STAT_COLORS, STAT_LABELS } from "@/lib/xp-engine";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";
import { cn } from "@/lib/utils";

export function HabitCard({ task }: { task: Task }) {
  const completeTask = useEvolvrStore((s) => s.completeTask);
  const ref = useRef<HTMLButtonElement>(null);
  const [submitting, setSubmitting] = useState(false);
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
        "rpg-panel p-4 flex flex-col gap-2.5 transition-colors",
        task.completedToday && "rpg-gold-border"
      )}
    >
      <div className="flex items-center gap-4">
        <button
          ref={ref}
          type="button"
          onClick={handleComplete}
          disabled={task.completedToday || submitting}
          aria-label={task.completedToday ? `${task.title} completed today` : `Complete ${task.title}`}
          className={cn(
            "shrink-0 min-w-[44px] min-h-[44px] w-12 h-12 rounded-xl border flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rpg-gold/60",
            task.completedToday
              ? "bg-status-success/15 border-status-success/50 cursor-default"
              : "bg-[var(--rpg-inset)] border-[var(--rpg-border-muted)] hover:border-rpg-gold/60 cursor-pointer",
            submitting && "opacity-60 cursor-wait"
          )}
          style={
            !task.completedToday
              ? { borderColor: `color-mix(in srgb, ${color} 35%, transparent)` }
              : undefined
          }
        >
          {task.completedToday ? (
            <Check size={18} className="text-status-success" />
          ) : (
            <Flame size={18} style={{ color }} />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <p
                className={cn(
                  "text-sm font-semibold truncate",
                  task.completedToday ? "text-rpg-muted" : "text-rpg-text"
                )}
              >
                {task.title}
              </p>
              {task.completedToday && (
                <span className="hidden shrink-0 rounded border border-status-success/40 bg-status-success/12 px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase text-status-success sm:inline-block">
                  Cleared
                </span>
              )}
            </div>
            <span
              className={cn(
                "font-mono-tabular inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold shrink-0",
                task.completedToday
                  ? "border-status-success/35 bg-status-success/10 text-status-success"
                  : "border-rpg-gold/35 bg-rpg-gold/12 text-rpg-gold"
              )}
            >
              <PixelIcon name="xp-star" size={12} />
              +{task.xpReward} XP
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color }}>
              <PixelIcon name={STAT_PIXEL_ICON[task.statType]} size={14} />
              {STAT_LABELS[task.statType]}
            </span>
            <span className="font-mono-tabular inline-flex items-center gap-1 text-xs text-rpg-muted">
              <Flame size={12} className="text-rpg-gold" aria-hidden="true" />
              Streak: {task.streak ?? 0}d
            </span>
            {task.successRate !== undefined && (
              <span className="font-mono-tabular text-xs text-rpg-dim">
                {task.successRate}% 30d rate
              </span>
            )}
          </div>

          <div className="rpg-inset-well relative h-2 overflow-hidden mt-2 max-w-[220px]">
            <div
              className="h-full transition-all"
              style={{ width: `${Math.min(100, Math.max(0, task.successRate ?? 0))}%`, background: color }}
            />
            <span aria-hidden="true" className="rpg-meter-notches pointer-events-none absolute inset-0" />
          </div>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="text-xs px-3 py-1.5 rounded-md border border-status-danger/40 bg-status-danger/10 text-status-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}
