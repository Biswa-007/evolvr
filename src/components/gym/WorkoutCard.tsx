"use client";

import { Workout } from "@/lib/types";
import { Clock } from "lucide-react";
import { PixelIcon } from "@/components/ui/PixelIcon";

function formatSet(set: Workout["exercises"][number]["sets"][number]) {
  const weightLabel = set.weightType === "bodyweight" ? "Bodyweight" : `${set.weight}kg`;
  return `${weightLabel}×${set.reps}`;
}

export function WorkoutCard({ workout }: { workout: Workout }) {
  return (
    <div className="rpg-panel p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--rpg-inset)] border border-[var(--rpg-border-muted)] flex items-center justify-center shrink-0">
            <PixelIcon name="strength" size={18} />
          </div>
          <h3 className="rpg-title font-bold text-rpg-text truncate">{workout.name}</h3>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-rpg-muted bg-[var(--rpg-inset)] border border-[var(--rpg-border-muted)] rounded px-2 py-0.5 font-mono-tabular shrink-0">
          <Clock size={12} />
          {workout.durationMinutes}m
        </span>
      </div>

      <div className="flex flex-col gap-2">
        {workout.exercises.map((ex) => (
          <div
            key={ex.name}
            className="rounded-lg bg-[var(--rpg-inset)] border border-[var(--rpg-border-muted)] px-3 py-2"
          >
            <p className="text-sm font-medium text-rpg-text">{ex.name}</p>
            <p className="font-mono-tabular text-xs text-rpg-muted mt-0.5">
              {ex.sets.map(formatSet).join("  ·  ")}
            </p>
          </div>
        ))}
      </div>

      <p className="font-mono-tabular text-[11px] text-rpg-dim">
        {new Date(workout.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
      </p>
    </div>
  );
}
