"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useEvolvrStore } from "@/lib/store";
import { PixelIcon, type PixelIconName } from "@/components/ui/PixelIcon";

const PIXEL_ICONS: Record<string, PixelIconName> = {
  dumbbell: "strength",
  flame: "discipline",
  "trending-up": "xp-star",
  shield: "shield",
  crown: "trophy",
  scale: "quest-scroll",
};

export function AchievementToast() {
  const event = useEvolvrStore((s) => s.achievementUnlockEvent);
  const hasLadderToast = useEvolvrStore((s) => Boolean(s.ladderPromotionEvent));
  const dismiss = useEvolvrStore((s) => s.dismissAchievementUnlock);
  const prefersReducedMotion = useReducedMotion();

  const iconName: PixelIconName = event ? PIXEL_ICONS[event.icon] ?? "trophy" : "trophy";

  return (
    <AnimatePresence>
      {event && (
        <motion.div
          role="status"
          aria-live="polite"
          className={`fixed ${hasLadderToast ? "top-36" : "top-20"} inset-x-0 z-[65] flex justify-center px-4 pointer-events-none`}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.35, ease: "easeOut" }}
        >
          <div
            className="rpg-panel rpg-gold-border pointer-events-auto flex items-center gap-3 pl-3 pr-2 py-2"
            style={{
              boxShadow: "0 0 24px rgba(240, 184, 77, 0.2), 0 8px 24px rgba(0, 0, 0, 0.35)",
            }}
          >
            <div className="w-9 h-9 rounded-lg border border-rpg-gold/40 bg-[var(--rpg-inset)] flex items-center justify-center shrink-0">
              <PixelIcon name={iconName} size={18} />
            </div>
            <div>
              <p className="text-xs text-rpg-muted leading-none mb-1">Achievement unlocked</p>
              <p className="rpg-title font-bold text-sm leading-none text-rpg-gold">{event.title}</p>
            </div>
            <button
              type="button"
              onClick={dismiss}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-rpg-dim hover:text-rpg-text hover:bg-[var(--rpg-panel-raised)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rpg-gold/60 cursor-pointer"
              aria-label="Dismiss"
            >
              <X size={15} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
