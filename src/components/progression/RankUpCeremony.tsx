"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEvolvrStore } from "@/lib/store";
import { Crown } from "lucide-react";
import { STAT_LABELS, STAT_COLORS, levelFromXp } from "@/lib/xp-engine";
import { PixelIcon } from "@/components/ui/PixelIcon";

const PARTICLE_COUNT = 24;

export function RankUpCeremony() {
  const event = useEvolvrStore((s) => s.rankUpEvent);
  const dismiss = useEvolvrStore((s) => s.dismissRankUp);

  return <AnimatePresence>{event && <CeremonyContent event={event} onDismiss={dismiss} />}</AnimatePresence>;
}

function CeremonyContent({ event, onDismiss }: { event: RankUpEventLike; onDismiss: () => void }) {
  const stats = useEvolvrStore((s) => s.stats);
  const prefersReducedMotion = useReducedMotion();
  const [delayElapsed, setDelayElapsed] = useState(false);
  const canSkip = delayElapsed || Boolean(prefersReducedMotion);
  const titleId = useId();
  const continueRef = useRef<HTMLButtonElement>(null);
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (prefersReducedMotion) {
      return;
    }
    const t = setTimeout(() => setDelayElapsed(true), 1000);
    return () => clearTimeout(t);
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (!canSkip) return;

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
  }, [canSkip]);

  const particles = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => {
        const angle = (i / PARTICLE_COUNT) * Math.PI * 2;
        return {
          id: i,
          dx: Math.cos(angle) * (120 + (i % 3) * 30),
          dy: Math.sin(angle) * (120 + (i % 3) * 30),
          delay: 0.3 + (i % 4) * 0.04,
        };
      }),
    []
  );

  const rankName = event.rank;
  const letters = rankName.split("");

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center px-4"
      style={{ background: "rgba(9, 12, 19, 0.94)" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={prefersReducedMotion ? { duration: 0 } : undefined}
      onClick={() => canSkip && onDismiss()}
    >
      {/* charge: radial glow pulse */}
      {!prefersReducedMotion && (
        <motion.div
          className="absolute rounded-full pointer-events-none"
          style={{
            width: 10,
            height: 10,
            background: event.color,
          }}
          initial={{ scale: 1, opacity: 0.8 }}
          animate={{ scale: 60, opacity: 0 }}
          transition={{ duration: 0.9, delay: 0.3, ease: "easeOut" }}
        />
      )}

      {/* particle burst on reveal */}
      {!prefersReducedMotion &&
        particles.map((p) => (
          <motion.div
            key={p.id}
            className="absolute w-1.5 h-1.5 rounded-full pointer-events-none"
            style={{ background: event.color }}
            initial={{ x: 0, y: 0, opacity: 1 }}
            animate={{ x: p.dx, y: p.dy, opacity: 0 }}
            transition={{ duration: 0.9, delay: p.delay, ease: "easeOut" }}
          />
        ))}

      {/* badge reveal */}
      <motion.div
        initial={prefersReducedMotion ? { scale: 1, rotate: 0 } : { scale: 0, rotate: -10 }}
        animate={prefersReducedMotion ? { scale: 1, rotate: 0 } : { scale: [0, 1.15, 1], rotate: 0 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.7, delay: 1.0, times: [0, 0.7, 1], ease: "easeOut" }
        }
        className="relative mb-6"
        style={{
          filter: `drop-shadow(0 0 28px color-mix(in srgb, ${event.color} 65%, transparent))`,
        }}
      >
        <svg viewBox="0 0 100 110" width={120} height={132} aria-hidden="true">
          <polygon
            points="50,2 95,27 95,82 50,108 5,82 5,27"
            fill="var(--rpg-panel)"
            stroke={event.color}
            strokeWidth="3"
          />
          <polygon
            points="50,12 87,32 87,78 50,98 13,78 13,32"
            fill="none"
            stroke={event.color}
            strokeWidth="1"
            opacity="0.5"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center" style={{ color: event.color }}>
          <Crown size={40} />
        </div>
      </motion.div>

      {/* rank name, letter by letter */}
      <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.3em] text-rpg-gold mb-2">
        <PixelIcon name="xp-star" size={14} />
        <span>Rank up</span>
      </div>
      <h1 id={titleId} className="rpg-title font-bold text-3xl md:text-4xl flex mb-6" style={{ color: event.color }}>
        {letters.map((l, i) => (
          <motion.span
            key={i}
            initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={prefersReducedMotion ? { duration: 0 } : { delay: 1.5 + i * 0.045 }}
          >
            {l === " " ? "\u00A0" : l}
          </motion.span>
        ))}
      </h1>

      {/* stat snapshot */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={prefersReducedMotion ? { duration: 0 } : { delay: 2.2 }}
        className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 mb-8 text-sm text-rpg-muted"
      >
        {(Object.keys(stats) as Array<keyof typeof stats>).map((key) => (
          <span key={key} className="font-mono-tabular">
            <span style={{ color: STAT_COLORS[key] }}>{STAT_LABELS[key]}</span> {levelFromXp(stats[key].xp).level}
          </span>
        ))}
      </motion.div>

      <motion.button
        ref={continueRef}
        type="button"
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
        animate={{ opacity: canSkip ? 1 : 0 }}
        transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.3 }}
        onClick={onDismiss}
        disabled={!canSkip}
        className="min-h-[44px] px-6 py-2.5 rounded-lg text-sm font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rpg-gold/60 cursor-pointer disabled:cursor-default"
        style={{
          borderColor: `color-mix(in srgb, ${event.color} 45%, transparent)`,
          color: event.color,
          background: `color-mix(in srgb, ${event.color} 10%, var(--rpg-panel))`,
        }}
      >
        Continue
      </motion.button>
    </motion.div>
  );
}

type RankUpEventLike = { rank: string; color: string };
