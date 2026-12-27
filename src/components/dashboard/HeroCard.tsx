"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Flame, Sparkles } from "lucide-react";
import { useEvolvrStore } from "@/lib/store";
import { levelFromXp } from "@/lib/xp-engine";
import { useCharacterAvatar } from "@/components/progress/AvatarProvider";
import { HomeWorldHeroBackdrop } from "@/components/three/HomeWorldHero";

export function HeroCard() {
  const characterLevel = useEvolvrStore((s) => s.characterLevel);
  const rank = useEvolvrStore((s) => s.rank);
  const rankColor = useEvolvrStore((s) => s.rankColor);
  const currentStreak = useEvolvrStore((s) => s.currentStreak);
  const displayName = useEvolvrStore((s) => s.displayName);
  const stats = useEvolvrStore((s) => s.stats);
  const { avatar } = useCharacterAvatar();
  const prefersReducedMotion = useReducedMotion();

  const statLevels = Object.values(stats).map((s) => levelFromXp(s.xp).level);
  const averageStatLevel = statLevels.length
    ? statLevels.reduce((a, b) => a + b, 0) / statLevels.length
    : characterLevel;
  // Character level is floor(average stat level); show honest progress toward the next threshold.
  const levelProgress = Math.max(0, Math.min(100, (averageStatLevel - characterLevel) * 100));
  const totalXp = Object.values(stats).reduce((sum, stat) => sum + stat.xp, 0);

  return (
    <section
      aria-label="Player status"
      className="rpg-panel rpg-gold-border relative min-h-[176px] p-4 sm:min-h-[192px] sm:px-6 sm:py-5"
    >
      {/* Living 3D miniature campsite at dusk (lazy-loaded with pixel-art fallback) */}
      <HomeWorldHeroBackdrop variant={avatar} />

      {/* Crisp readability scrim protecting left-side HUD while leaving the campsite open on the right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--rpg-bg-deep)]/95 via-[var(--rpg-bg-deep)]/72 to-[var(--rpg-bg-deep)]/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--rpg-bg-deep)]/55 via-transparent to-[var(--rpg-bg-deep)]/25 sm:hidden"
      />

      <div className="relative z-10 flex h-full flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="min-w-0 max-w-md flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--rpg-gold)]">
              Your journey
            </span>
            <span
              className="rounded border px-2 py-0.5 text-[10px] font-semibold backdrop-blur-[2px]"
              style={{
                borderColor: `color-mix(in srgb, ${rankColor} 45%, transparent)`,
                background: `color-mix(in srgb, ${rankColor} 18%, rgba(9, 12, 19, 0.55))`,
                color: rankColor,
              }}
            >
              {rank} · Lv {characterLevel}
            </span>
          </div>

          <h1 className="rpg-title mt-1 truncate text-xl font-bold text-[var(--rpg-text)] sm:text-2xl">
            Welcome back, {displayName}
          </h1>

          {/* Overall XP Progress */}
          <div className="mt-3 max-w-sm">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-1 font-semibold text-[var(--rpg-gold)]">
                <Sparkles size={12} aria-hidden="true" />
                Level {characterLevel} progress
              </span>
              <span className="font-mono-tabular text-[var(--rpg-text)]/85">
                {Math.round(levelProgress)}% to Lv {characterLevel + 1} ·{" "}
                {totalXp.toLocaleString()} XP
              </span>
            </div>
            <div className="rpg-inset-well relative h-2.5 overflow-hidden bg-[var(--rpg-bg-deep)]/90 p-[1px]">
              <motion.div
                className="h-full rounded-[2px] bg-gradient-to-r from-[var(--rpg-copper)] via-[var(--rpg-gold)] to-[var(--rpg-gold-light)]"
                initial={prefersReducedMotion ? false : { width: 0 }}
                animate={{ width: `${levelProgress}%` }}
                transition={
                  prefersReducedMotion ? { duration: 0 } : { duration: 0.9, ease: [0.16, 1, 0.3, 1] }
                }
              />
              <span
                aria-hidden="true"
                className="rpg-meter-notches pointer-events-none absolute inset-0"
              />
            </div>
          </div>

          {/* Action Streak chip */}
          <div className="mt-3 inline-flex items-center gap-2 rounded-md border border-[var(--rpg-gold)]/35 bg-[var(--rpg-bg-deep)]/80 px-2.5 py-1.5 backdrop-blur-sm">
            <Flame size={14} className="text-[var(--rpg-gold)]" aria-hidden="true" />
            <span className="font-pixel text-sm leading-none text-[var(--rpg-gold)]">
              {currentStreak}
            </span>
            <span className="text-[10px] font-semibold tracking-wider uppercase text-[var(--rpg-muted)]">
              {currentStreak === 1 ? "day" : "days"} action streak
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
