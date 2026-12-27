"use client";

import { StudySession } from "@/lib/types";
import { Clock } from "lucide-react";
import { PixelIcon } from "@/components/ui/PixelIcon";

export function StudySessionCard({ session }: { session: StudySession }) {
  return (
    <div className="rpg-panel p-4 flex flex-col gap-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--rpg-inset)] border border-[var(--rpg-border-muted)] flex items-center justify-center shrink-0">
            <PixelIcon name="intellect" size={18} />
          </div>
          <h3 className="rpg-title font-bold text-rpg-text truncate">{session.subject}</h3>
        </div>
        <span className="inline-flex items-center gap-1 text-xs text-rpg-muted bg-[var(--rpg-inset)] border border-[var(--rpg-border-muted)] rounded px-2 py-0.5 font-mono-tabular shrink-0">
          <Clock size={12} />
          {session.durationMinutes}m
        </span>
      </div>

      {session.topics.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg bg-[var(--rpg-inset)] border border-[var(--rpg-border-muted)] px-3 py-2">
          <PixelIcon name="focus" size={14} className="mt-0.5" />
          <p className="text-sm text-rpg-text">{session.topics.join(", ")}</p>
        </div>
      )}

      {session.notes && (
        <p className="text-xs text-rpg-muted leading-relaxed">{session.notes}</p>
      )}

      <p className="font-mono-tabular text-[11px] text-rpg-dim">
        {new Date(session.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
      </p>
    </div>
  );
}
