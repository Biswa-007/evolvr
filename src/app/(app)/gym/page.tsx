"use client";

import { useState } from "react";
import { useEvolvrStore } from "@/lib/store";
import { WorkoutCard } from "@/components/gym/WorkoutCard";
import { WorkoutEditor } from "@/components/gym/WorkoutEditor";
import { MuscleHeatmap } from "@/components/gym/MuscleHeatmap";
import { LadderRankCard } from "@/components/progression/LadderRankCard";
import { PixelIcon } from "@/components/ui/PixelIcon";
import { MUSCLE_VOLUME } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { Info, Plus } from "lucide-react";

const TABS = ["Workouts", "Exercise ranks", "Body"] as const;
type Tab = (typeof TABS)[number];

export default function GymPage() {
  const [tab, setTab] = useState<Tab>("Workouts");
  const [editorOpen, setEditorOpen] = useState(false);
  const workouts = useEvolvrStore((s) => s.workouts);
  const prs = useEvolvrStore((s) => s.prs);
  const exerciseRanks = useEvolvrStore((s) => s.exerciseRanks);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg bg-[var(--rpg-inset)] border border-[var(--rpg-border)] flex items-center justify-center shrink-0">
            <PixelIcon name="strength" size={24} />
          </div>
          <div>
            <h1 className="rpg-title font-bold text-2xl text-rpg-text">Gym</h1>
            <p className="text-xs sm:text-sm text-rpg-muted">
              Training logs, exercise rank ladders, and strength records.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEditorOpen(true)}
          className="rpg-btn-gold min-h-[44px] flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-md border bg-rpg-gold text-[var(--rpg-bg-deep)] hover:opacity-95 active:translate-y-px transition-all cursor-pointer"
        >
          <Plus size={15} />
          Log a workout
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Gym views"
        className="flex flex-wrap gap-1 border-b border-[var(--rpg-border-muted)]"
      >
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "min-h-[44px] px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors cursor-pointer",
              tab === t
                ? "border-rpg-gold text-rpg-gold"
                : "border-transparent text-rpg-muted hover:text-rpg-text"
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "Workouts" && (
        workouts.length === 0 ? (
          <div className="rpg-panel p-6 sm:p-8 flex flex-col items-start gap-3">
            <div className="flex items-center gap-2.5 text-rpg-gold">
              <PixelIcon name="strength" size={22} />
              <h2 className="rpg-title font-bold text-base text-rpg-text">No workouts logged yet</h2>
            </div>
            <p className="text-sm text-rpg-muted max-w-md">
              Log a training session to earn Strength XP, unlock exercise ladders, and track personal records.
            </p>
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="min-h-[44px] mt-1 inline-flex items-center gap-1.5 text-sm font-medium px-4 py-2 rounded-lg bg-rpg-gold/12 text-[var(--rpg-gold-light)] border border-rpg-gold/50 hover:bg-rpg-gold/20 transition-colors cursor-pointer"
            >
              <Plus size={15} />
              Log a workout
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {workouts.map((w) => (
              <WorkoutCard key={w.id} workout={w} />
            ))}
          </div>
        )
      )}

      {tab === "Exercise ranks" && (
        <div className="flex flex-col gap-6">
          <p className="text-sm text-rpg-muted -mt-2">
            Each lift climbs its own ladder — Wood through Olympian — independent of your overall Strength stat.
            Logging a workout with a matching exercise name advances that ladder.
          </p>

          {exerciseRanks.length === 0 ? (
            <div className="rpg-panel p-6 flex items-center gap-3">
              <PixelIcon name="trophy" size={22} />
              <p className="text-sm text-rpg-muted">
                No exercise ranks yet. Log a workout with named exercises to place on a ladder.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-4">
              {exerciseRanks.map((r) => (
                <LadderRankCard
                  key={r.exerciseName}
                  name={r.exerciseName}
                  tier={r.tier}
                  division={r.division}
                  lp={r.lp}
                  subtitle={r.bestEstimated1RM != null ? `${r.bestEstimated1RM}kg best` : "No weighted PR yet"}
                  icon={<PixelIcon name="strength" size={24} />}
                />
              ))}
            </div>
          )}

          <div>
            <h2 className="rpg-title font-bold text-lg text-rpg-text mb-3">Personal records</h2>
            {prs.length === 0 ? (
              <div className="rpg-panel p-5">
                <p className="text-sm text-rpg-muted">
                  No personal records yet. Weighted exercise sets will automatically track your best lifts here.
                </p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {prs.map((pr) => (
                  <div
                    key={pr.exerciseName}
                    className="rpg-panel px-4 py-3 flex items-center justify-between"
                  >
                    <span className="text-sm text-rpg-text">{pr.exerciseName}</span>
                    <span className="font-mono-tabular text-sm text-rpg-gold font-medium">
                      {pr.value}
                      {pr.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "Body" && (
        <div className="rpg-panel p-6 flex flex-col gap-5">
          <div className="flex items-start gap-2.5 rounded-lg bg-[var(--rpg-inset)] border border-[var(--rpg-border-muted)] px-3.5 py-2.5">
            <Info size={16} className="text-rpg-gold shrink-0 mt-0.5" />
            <p className="text-xs text-rpg-muted leading-relaxed">
              <span className="font-medium text-rpg-text">Preview data:</span> Rolling 4-week muscle volume below uses
              illustrative baseline percentages until exercise-to-muscle mapping is connected.
            </p>
          </div>
          <MuscleHeatmap volume={MUSCLE_VOLUME} />
        </div>
      )}

      <WorkoutEditor open={editorOpen} onClose={() => setEditorOpen(false)} />
    </div>
  );
}
