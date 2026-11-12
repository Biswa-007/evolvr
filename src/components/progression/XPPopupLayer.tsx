"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEvolvrStore } from "@/lib/store";
import { STAT_COLORS, STAT_LABELS } from "@/lib/xp-engine";
import { PixelIcon } from "@/components/ui/PixelIcon";

export function XPPopupLayer() {
  const popups = useEvolvrStore((s) => s.xpPopups);
  const removeXpPopup = useEvolvrStore((s) => s.removeXpPopup);
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="fixed inset-0 pointer-events-none z-[60]" aria-hidden="true">
      <AnimatePresence>
        {popups.map((p) => {
          const statColor = STAT_COLORS[p.statType];
          return (
            <motion.div
              key={p.id}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 0, scale: 0.85 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: -60, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -90 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.5 }
                  : { duration: 1.1, ease: "easeOut" }
              }
              onAnimationComplete={() => removeXpPopup(p.id)}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              style={{ left: `${p.originX}%`, top: `${p.originY}%` }}
            >
              <span
                className="rpg-title font-bold text-sm px-3 py-1 rounded-lg border inline-flex items-center gap-1.5"
                style={{
                  color: statColor,
                  borderColor: `color-mix(in srgb, ${statColor} 45%, var(--rpg-border))`,
                  background: "var(--rpg-panel)",
                  boxShadow: `0 0 18px color-mix(in srgb, ${statColor} 28%, transparent), 0 6px 16px rgba(0, 0, 0, 0.35)`,
                }}
              >
                <PixelIcon name="xp-star" size={14} />
                +{p.amount} XP
              </span>
              <span className="text-[11px] font-medium text-rpg-text/90 bg-[var(--rpg-bg-deep)]/85 px-1.5 py-0.5 rounded mt-1">
                {STAT_LABELS[p.statType]}
              </span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
