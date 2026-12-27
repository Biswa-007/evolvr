"use client";

import { useEffect, useId, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEvolvrStore } from "@/lib/store";
import { STAT_COLORS, STAT_LABELS } from "@/lib/xp-engine";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";

export function LevelUpModal() {
  const event = useEvolvrStore((s) => s.levelUpEvent);
  const dismiss = useEvolvrStore((s) => s.dismissLevelUp);
  const titleId = useId();
  const continueRef = useRef<HTMLButtonElement>(null);
  const dismissRef = useRef(dismiss);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    dismissRef.current = dismiss;
  }, [dismiss]);

  useEffect(() => {
    if (!event) return;

    const rafId = window.requestAnimationFrame(() => {
      continueRef.current?.focus();
    });

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        dismissRef.current();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [event]);

  const statColor = event ? STAT_COLORS[event.statType] : "var(--rpg-gold)";

  return (
    <AnimatePresence>
      {event && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[var(--rpg-bg-deep)]/80 backdrop-blur-sm px-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.18 }}
          onClick={dismiss}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="rpg-panel rpg-gold-border relative px-8 py-8 flex flex-col items-center text-center max-w-sm w-full"
            style={{
              borderColor: `color-mix(in srgb, ${statColor} 45%, var(--rpg-border))`,
            }}
            initial={prefersReducedMotion ? { opacity: 1 } : { scale: 0.88, opacity: 0, y: 18 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.92, opacity: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 260, damping: 20 }
            }
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="w-16 h-16 rounded-xl border flex items-center justify-center mb-4 bg-[var(--rpg-inset)]"
              style={{
                borderColor: `color-mix(in srgb, ${statColor} 45%, transparent)`,
                boxShadow: `0 0 24px color-mix(in srgb, ${statColor} 32%, transparent)`,
              }}
            >
              <PixelIcon name={STAT_PIXEL_ICON[event.statType]} size={32} />
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-rpg-gold mb-1.5">
              <PixelIcon name="xp-star" size={14} />
              <span>Level up</span>
            </div>

            <h2 id={titleId} className="rpg-title font-bold text-2xl text-rpg-text mb-1.5">
              {STAT_LABELS[event.statType]} reached level {event.newLevel}
            </h2>
            <p className="text-sm text-rpg-muted mb-6">Keep stacking consistent wins.</p>

            <button
              ref={continueRef}
              type="button"
              onClick={dismiss}
              className="min-h-[44px] px-6 py-2 rounded-lg text-sm font-medium bg-rpg-gold/15 text-[var(--rpg-gold-light)] border border-rpg-gold/55 hover:bg-rpg-gold/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rpg-gold/60 cursor-pointer"
            >
              Continue
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
