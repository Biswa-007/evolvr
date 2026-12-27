"use client";

import { useState } from "react";
import { useEvolvrStore } from "@/lib/store";
import { StudySessionCard } from "@/components/study/StudySessionCard";
import { StudySessionEditor } from "@/components/study/StudySessionEditor";
import { FocusHeatmap } from "@/components/study/FocusHeatmap";
import { LadderRankCard } from "@/components/progression/LadderRankCard";
import { PixelIcon } from "@/components/ui/PixelIcon";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";

const TABS = ["Sessions", "Subject ranks", "Focus"] as const;
type Tab = (typeof TABS)[number];

export default function StudyPage() {
  const [tab, setTab] = useState<Tab>("Sessions");
  const [editorOpen, setEditorOpen] = useState(false);
  const studySessions = useEvolvrStore((s) => s.studySessions);
  const subjectRanks = useEvolvrStore((s) => s.subjectRanks);
  const focusHeatmap = useEvolvrStore((s) => s.focusHeatmap);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg bg-[var(--rpg-inset)] border border-[var(--rpg-border)] flex items-center justify-center shrink-0">
            <PixelIcon name="intellect" size={24} />
          </div>
          <div>
            <h1 className="rpg-title font-bold text-2xl text-rpg-text">Study</h1>
            <p className="text-xs sm:text-sm text-rpg-muted">
              Deep focus blocks, subject mastery ladders, and study cadence.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEditorOpen(true)}
          className="rpg-btn-gold min-h-[44px] flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-md border bg-rpg-gold text-[var(--rpg-bg-deep)] hover:opacity-95 active:translate-y-px transition-all cursor-pointer"
        >
          <Plus size={15} />
          Log a session
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Study views"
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

      {tab === "Sessions" && (
        studySessions.length === 0 ? (
          <div className="rpg-panel p-6 sm:p-8 flex flex-col items-start gap-3">
            <div className="flex items-center gap-2.5 text-rpg-gold">
              <PixelIcon name="focus" size={22} />
              <h2 className="rpg-title font-bold text-base text-rpg-text">No study sessions logged yet</h2>
            </div>
            <p className="text-sm text-rpg-muted max-w-md">
              Log a focus session to earn Discipline XP, track topics covered, and advance subject ladders.
            </p>
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              className="min-h-[44px] mt-1 inline-flex items-center gap-1.5 text-sm font-medium px-4 py-2 rounded-lg bg-rpg-gold/12 text-[var(--rpg-gold-light)] border border-rpg-gold/50 hover:bg-rpg-gold/20 transition-colors cursor-pointer"
            >
              <Plus size={15} />
              Log a session
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {studySessions.map((s) => (
              <StudySessionCard key={s.id} session={s} />
            ))}
          </div>
        )
      )}

      {tab === "Subject ranks" && (
        <div className="flex flex-col gap-6">
          <p className="text-sm text-rpg-muted -mt-2">
            Each subject climbs its own ladder — the same Wood-through-Olympian system as your lifts — independent
            of your overall Discipline stat.
          </p>
          {subjectRanks.length === 0 ? (
            <div className="rpg-panel p-6 flex items-center gap-3">
              <PixelIcon name="intellect" size={22} />
              <p className="text-sm text-rpg-muted">
                No subject ranks yet. Log a study session to start climbing a subject ladder.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-4">
              {subjectRanks.map((r) => (
                <LadderRankCard
                  key={r.subjectName}
                  name={r.subjectName}
                  tier={r.tier}
                  division={r.division}
                  lp={r.lp}
                  subtitle={`${r.totalHours.toFixed(0)}h logged`}
                  icon={<PixelIcon name="intellect" size={24} />}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "Focus" && (
        <div className="rpg-panel p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <PixelIcon name="focus" size={18} />
            <p className="text-sm text-rpg-muted">Daily study minutes over the last 4 weeks.</p>
          </div>
          {focusHeatmap.length === 0 ? (
            <p className="text-sm text-rpg-dim">
              No focus history recorded yet. Logged study minutes will populate this 4-week grid.
            </p>
          ) : (
            <FocusHeatmap data={focusHeatmap} />
          )}
        </div>
      )}

      <StudySessionEditor open={editorOpen} onClose={() => setEditorOpen(false)} />
    </div>
  );
}
