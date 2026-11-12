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
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold text-[var(--rpg-text)]">
          <PixelIcon name={STAT_PIXEL_ICON[statType]} size={18} />
          {STAT_LABELS[statType]}
        </span>
        <span className="font-mono-tabular text-[11px] font-semibold text-[var(--rpg-muted)]">
          LV {level}
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-sm border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] p-[1px]">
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
      </div>
      <p className="font-mono-tabular text-right text-[10px] text-[var(--rpg-dim)]">
        {xpIntoLevel} / {xpForNextLevel} XP
      </p>
    </div>
  );
}
