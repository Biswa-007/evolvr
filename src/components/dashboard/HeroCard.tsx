"use client";

import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { Flame, Sparkles } from "lucide-react";
import { useEvolvrStore } from "@/lib/store";
import { levelFromXp } from "@/lib/xp-engine";
import { useCharacterAvatar } from "@/components/progress/AvatarProvider";

function HeroHeaderMeta({
  rank,
  rankColor,
  displayName,
  headingClassName,
}: {
  rank: string;
  rankColor: string;
  displayName: string;
  headingClassName: string;
}) {
  return (
    <>
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <span className="text-[10px] font-bold tracking-[0.22em] uppercase text-[var(--rpg-gold)]">
          Your journey continues
        </span>
        <span
          className="rounded border px-2 py-0.5 text-[10px] font-semibold"
          style={{
            borderColor: `color-mix(in srgb, ${rankColor} 35%, transparent)`,
            background: `color-mix(in srgb, ${rankColor} 12%, transparent)`,
            color: rankColor,
          }}
        >
          {rank}
        </span>
      </div>
      <h2 className={headingClassName}>Welcome back, {displayName}</h2>
    </>
  );
}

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
    <section className="rpg-panel rpg-gold-border min-h-[190px] p-4 sm:p-6">
      <div className="pointer-events-none absolute inset-0">
        <Image
          src="/scenes/journey-dusk.webp"
          alt=""
          fill
          priority
          unoptimized
          sizes="100vw"
          className="object-cover object-center opacity-45"
        />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--rpg-bg-deep)]/95 via-[var(--rpg-bg-deep)]/82 to-[var(--rpg-bg-deep)]/55" />
      <div
        className="pointer-events-none absolute inset-0 opacity-75"
        style={{
          background:
            "radial-gradient(ellipse at 78% 48%, rgba(95, 116, 147, 0.22), transparent 43%), linear-gradient(105deg, rgba(240, 184, 77, 0.08), transparent 52%)",
        }}
      />

      <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex items-center gap-4 sm:contents">
          <div
            className="relative flex h-24 w-20 shrink-0 items-end justify-center overflow-hidden rounded-md border bg-[var(--rpg-panel-raised)] sm:h-36 sm:w-32"
            style={{
              borderColor: `color-mix(in srgb, ${rankColor} 55%, var(--rpg-gold))`,
              boxShadow: `inset 0 0 22px color-mix(in srgb, ${rankColor} 16%, transparent)`,
            }}
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(240,184,77,0.22),transparent_58%)]" />
            <Image
              src={`/characters/adventurer-${avatar}.svg`}
              alt="Pixel adventurer avatar"
              width={96}
              height={128}
              priority
              unoptimized
              className="pixel-crisp relative z-10 h-[94%] w-auto object-contain"
            />
            <span className="font-pixel absolute right-1 bottom-1 z-20 rounded border border-[var(--rpg-gold)]/55 bg-[var(--rpg-bg-deep)]/95 px-1.5 py-0.5 text-[11px] leading-none text-[var(--rpg-gold)]">
              LV {characterLevel}
            </span>
          </div>

          <div className="min-w-0 flex-1 sm:hidden">
            <HeroHeaderMeta
              rank={rank}
              rankColor={rankColor}
              displayName={displayName}
              headingClassName="rpg-title truncate text-xl font-bold text-[var(--rpg-text)]"
            />
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[var(--rpg-gold)]/30 bg-[var(--rpg-bg-deep)]/85 px-2.5 py-1 text-xs">
              <Flame size={14} className="text-[var(--rpg-gold)]" aria-hidden="true" />
              <span className="font-mono-tabular font-bold text-[var(--rpg-gold)]">
                {currentStreak}d
              </span>
              <span className="text-[10px] uppercase tracking-wider text-[var(--rpg-muted)]">
                Action streak
              </span>
            </div>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="hidden sm:block">
            <HeroHeaderMeta
              rank={rank}
              rankColor={rankColor}
              displayName={displayName}
              headingClassName="rpg-title truncate text-2xl font-bold text-[var(--rpg-text)] sm:text-3xl"
            />
            <p className="mt-1 text-xs text-[var(--rpg-muted)] sm:text-sm">
              Every quest completed writes another line in your story.
            </p>
          </div>

          <div className="max-w-xl sm:mt-5">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="flex items-center gap-1.5 font-semibold text-[var(--rpg-gold)]">
                <Sparkles size={13} aria-hidden="true" />
                LEVEL {characterLevel} PROGRESS
              </span>
              <span className="font-mono-tabular text-[var(--rpg-muted)]">
                {Math.round(levelProgress)}% to Level {characterLevel + 1} ·{" "}
                {totalXp.toLocaleString()} total XP
              </span>
            </div>
            <div className="rpg-inset-well relative h-3 overflow-hidden p-[2px]">
              <motion.div
                className="h-full rounded-[2px] bg-gradient-to-r from-[var(--rpg-copper)] via-[var(--rpg-gold)] to-[var(--rpg-gold-light)]"
                initial={prefersReducedMotion ? false : { width: 0 }}
                animate={{ width: `${levelProgress}%` }}
                transition={
                  prefersReducedMotion ? { duration: 0 } : { duration: 1.0, ease: [0.16, 1, 0.3, 1] }
                }
              />
              <span
                aria-hidden="true"
                className="rpg-meter-notches pointer-events-none absolute inset-0"
              />
            </div>
          </div>
        </div>

        <div className="rpg-inset-well hidden shrink-0 flex-col items-center gap-1 border-[var(--rpg-gold)]/35 px-5 py-4 sm:flex">
          <Flame size={22} className="text-[var(--rpg-gold)]" aria-hidden="true" />
          <span className="font-pixel text-3xl leading-none text-[var(--rpg-gold)]">
            {currentStreak}
          </span>
          <span className="text-[10px] tracking-wider uppercase text-[var(--rpg-muted)]">
            Action streak
          </span>
        </div>
      </div>
    </section>
  );
}
