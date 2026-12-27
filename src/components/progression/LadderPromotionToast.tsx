"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEvolvrStore } from "@/lib/store";
import { divisionLabel } from "@/lib/xp-engine";
import { PixelIcon } from "@/components/ui/PixelIcon";
import { X } from "lucide-react";

export function LadderPromotionToast() {
  const event = useEvolvrStore((s) => s.ladderPromotionEvent);
  const dismiss = useEvolvrStore((s) => s.dismissLadderPromotion);
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {event && (
        <motion.div
          role="status"
          aria-live="polite"
          className="fixed top-20 inset-x-0 z-[65] flex justify-center px-4 pointer-events-none"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.35, ease: "easeOut" }}
        >
          <div
            className="rpg-panel pointer-events-auto flex items-center gap-3 pl-3 pr-2 py-2"
            style={{
              borderColor: `color-mix(in srgb, ${event.color} 45%, var(--rpg-border))`,
              boxShadow: `0 0 24px color-mix(in srgb, ${event.color} 22%, transparent), 0 8px 24px rgba(0, 0, 0, 0.35)`,
            }}
          >
            <div
              className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 bg-[var(--rpg-inset)]"
              style={{
                borderColor: `color-mix(in srgb, ${event.color} 40%, transparent)`,
              }}
            >
              <PixelIcon name="trophy" size={18} />
            </div>
            <div>
              <p className="text-xs text-rpg-muted leading-none mb-1">{event.name} promoted</p>
              <p className="rpg-title font-bold text-sm leading-none" style={{ color: event.color }}>
                {event.tier} {divisionLabel(event.division)}
              </p>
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
