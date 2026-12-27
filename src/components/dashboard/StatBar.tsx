"use client";

import { motion, useReducedMotion } from "framer-motion";
import { levelFromXp, STAT_COLORS, STAT_LABELS } from "@/lib/xp-engine";
import type { StatType } from "@/lib/types";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";

export function StatBar({ statType, xp }: { statType: StatType; xp: number }) {
  const { level, xpIntoLevel, xpForNextLevel } = levelFromXp(xp);
  const pct = Math.min(100, (xpIntoLevel / xpForNextLevel) * 100);
  const color = STAT_COLORS[statType];
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold text-[var(--rpg-text)]">
          <PixelIcon name={STAT_PIXEL_ICON[statType]} size={18} />
          {STAT_LABELS[statType]}
        </span>
        <div className="flex items-baseline gap-2.5">
          <span className="font-mono-tabular text-[11px] text-[var(--rpg-muted)]">
            {xpIntoLevel} / {xpForNextLevel} XP
          </span>
          <span className="font-pixel rounded border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--rpg-text)]">
            LV {level}
          </span>
        </div>
      </div>
      <div className="rpg-inset-well relative h-2.5 overflow-hidden p-[1px]">
        <motion.div
          className="h-full rounded-[2px]"
          style={{
            background: color,
            boxShadow: `0 0 10px color-mix(in srgb, ${color} 35%, transparent)`,
          }}
          initial={prefersReducedMotion ? false : { width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={
            prefersReducedMotion ? { duration: 0 } : { duration: 0.85, ease: [0.16, 1, 0.3, 1] }
          }
        />
        <span aria-hidden="true" className="rpg-meter-notches pointer-events-none absolute inset-0" />
      </div>
    </div>
  );
}
