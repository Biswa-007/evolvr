"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  Crown,
  Flame,
  KeyRound,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useEvolvrStore } from "@/lib/store";
import { BuildRadar } from "@/components/progress/BuildRadar";
import { useCharacterAvatar } from "@/components/progress/AvatarProvider";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";
import { levelFromXp, STAT_COLORS, STAT_LABELS } from "@/lib/xp-engine";
import {
  CHARACTER_STAT_ORDER,
  deriveCharacterBuildAnalysis,
  subtractRecentXp,
} from "@/lib/character-model";
import { fetchRecentAttributeXp } from "@/lib/supabase/attribute-history";
import type { StatType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  dumbbell: Award,
  flame: Flame,
  "trending-up": TrendingUp,
  shield: Shield,
  crown: Crown,
  scale: Award,
  book: BookOpen,
};

const EMPTY_STAT_XP: Record<StatType, number> = {
  strength: 0,
  endurance: 0,
  discipline: 0,
  physique: 0,
  recovery: 0,
};

function StatGlyph({ stat }: { stat: StatType }) {
  const glyphs: Record<StatType, string> = {
    strength: "STR",
    endurance: "END",
    discipline: "DIS",
    physique: "PHY",
    recovery: "REC",
  };
  return (
    <span className="font-pixel text-[10px] tracking-wider" style={{ color: STAT_COLORS[stat] }}>
      {glyphs[stat]}
    </span>
  );
}

export default function ProfilePage() {
  const rank = useEvolvrStore((s) => s.rank);
  const rankColor = useEvolvrStore((s) => s.rankColor);
  const characterLevel = useEvolvrStore((s) => s.characterLevel);
  const displayName = useEvolvrStore((s) => s.displayName);
  const currentStreak = useEvolvrStore((s) => s.currentStreak);
  const longestStreak = useEvolvrStore((s) => s.longestStreak);
  const stats = useEvolvrStore((s) => s.stats);
  const achievements = useEvolvrStore((s) => s.achievements);

  const { avatar, setAvatar } = useCharacterAvatar();
  const [recentXp, setRecentXp] = useState<Record<StatType, number> | null>(null);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  const [selectedStat, setSelectedStat] = useState<StatType>("strength");

  useEffect(() => {
    let cancelled = false;
    fetchRecentAttributeXp(30)
      .then((totals) => {
        if (!cancelled) setRecentXp(totals);
      })
      .catch(() => {
        if (!cancelled) setHistoryUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const previousStats = useMemo(
    () => (recentXp ? subtractRecentXp(stats, recentXp) : undefined),
    [stats, recentXp],
  );

  const analysis = useMemo(
    () => deriveCharacterBuildAnalysis(stats, recentXp ?? EMPTY_STAT_XP, previousStats),
    [stats, recentXp, previousStats],
  );

  const selectedLevel = levelFromXp(stats[selectedStat].xp);
  const selectedProgressPct =
    selectedLevel.xpForNextLevel > 0
      ? Math.min(100, Math.round((selectedLevel.xpIntoLevel / selectedLevel.xpForNextLevel) * 100))
      : 0;
  const selectedRecentXp = recentXp?.[selectedStat] ?? 0;
  const selectedPreviousLevel = previousStats
    ? levelFromXp(previousStats[selectedStat].xp).level
    : null;
  const selectedLevelDelta =
    selectedPreviousLevel === null ? null : selectedLevel.level - selectedPreviousLevel;

  const fastestGrowingLabel = historyUnavailable
    ? "Unavailable"
    : recentXp === null
      ? "Loading…"
      : analysis.fastestGrowing
        ? STAT_LABELS[analysis.fastestGrowing]
        : "No data yet";

  const fastestGrowingSub = historyUnavailable
    ? "History not loaded"
    : recentXp === null
      ? "Reading 30d XP"
      : analysis.fastestGrowing
        ? `+${recentXp[analysis.fastestGrowing].toLocaleString()} XP`
        : "Log an activity";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-1 text-[10px] font-bold tracking-[0.24em] uppercase text-[var(--rpg-gold)]">
          Your character sheet
        </p>
        <h1 className="rpg-title text-2xl font-bold text-[var(--rpg-text)] sm:text-3xl">
          Adventurer Profile
        </h1>
        <p className="mt-1 text-xs text-[var(--rpg-muted)]">
          A record of the abilities you are building through real actions.
        </p>
      </div>

      {/* Character Banner & Starter Avatar Selector */}
      <section className="rpg-panel rpg-gold-border grid grid-cols-[100px_minmax(0,1fr)] gap-4 p-4 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-6 sm:p-6">
        <div
          className="relative flex h-[132px] items-end justify-center overflow-hidden rounded-md border bg-[var(--rpg-inset)] sm:h-auto sm:min-h-[225px]"
          style={{
            borderColor: `color-mix(in srgb, ${rankColor} 55%, var(--rpg-gold))`,
            boxShadow: `inset 0 0 26px color-mix(in srgb, ${rankColor} 16%, transparent)`,
          }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(240,184,77,0.22),transparent_62%)]"
          />
          <Image
            src={`/characters/adventurer-${avatar}.svg`}
            alt={`${displayName}'s pixel adventurer`}
            width={144}
            height={192}
            priority
            unoptimized
            className="pixel-crisp relative z-10 h-[92%] w-auto object-contain"
          />
          <span className="font-pixel absolute bottom-1.5 left-1.5 z-20 rounded border border-[var(--rpg-gold)]/50 bg-[var(--rpg-bg-deep)]/95 px-1.5 py-0.5 text-[11px] leading-none text-[var(--rpg-gold)] sm:bottom-2 sm:left-2 sm:px-2 sm:py-1">
            LV {characterLevel}
          </span>
        </div>

        <div className="flex min-w-0 flex-col justify-center">
          <div className="mb-1 flex items-center gap-2 sm:mb-2">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--rpg-gold)]">
              Active character
            </span>
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--status-success)]" />
          </div>
          <h2 className="rpg-title truncate text-xl font-bold text-[var(--rpg-text)] sm:text-3xl">
            {displayName}
          </h2>
          <p className="mt-0.5 text-xs font-medium sm:mt-1 sm:text-sm" style={{ color: rankColor }}>
            {rank} · Level {characterLevel}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4">
            <span className="w-full text-[10px] font-semibold tracking-wider uppercase text-[var(--rpg-muted)] sm:mr-1 sm:w-auto">
              Avatar
            </span>
            <button
              type="button"
              onClick={() => setAvatar("male")}
              aria-pressed={avatar === "male"}
              className={cn(
                "min-h-[40px] rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] sm:min-h-[44px] sm:px-3.5 sm:py-2",
                avatar === "male"
                  ? "border-[var(--rpg-gold)]/60 bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
                  : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] text-[var(--rpg-muted)] hover:border-[var(--rpg-border)] hover:text-[var(--rpg-text)]",
              )}
            >
              Wanderer
            </button>
            <button
              type="button"
              onClick={() => setAvatar("female")}
              aria-pressed={avatar === "female"}
              className={cn(
                "min-h-[40px] rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] sm:min-h-[44px] sm:px-3.5 sm:py-2",
                avatar === "female"
                  ? "border-[var(--rpg-gold)]/60 bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
                  : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] text-[var(--rpg-muted)] hover:border-[var(--rpg-border)] hover:text-[var(--rpg-text)]",
              )}
            >
              Wayfarer
            </button>
          </div>

          <div className="mt-4 hidden grid-cols-2 gap-3 sm:mt-5 sm:grid sm:max-w-[440px]">
            <div className="rpg-inset-well p-3">
              <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Action streak
              </p>
              <p className="mt-1 flex items-baseline gap-1.5">
                <Flame size={16} className="self-center text-[var(--rpg-gold)]" />
                <span className="font-pixel text-2xl leading-none text-[var(--rpg-gold)]">
                  {currentStreak}
                </span>
                <span className="text-xs font-medium text-[var(--rpg-muted)]">
                  {currentStreak === 1 ? "day" : "days"}
                </span>
              </p>
            </div>
            <div className="rpg-inset-well p-3">
              <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Best streak
              </p>
              <p className="mt-1 flex items-baseline gap-1.5">
                <span className="font-pixel text-2xl leading-none text-[var(--rpg-text)]">
                  {longestStreak}
                </span>
                <span className="text-xs font-medium text-[var(--rpg-muted)]">
                  {longestStreak === 1 ? "day" : "days"}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="col-span-2 grid grid-cols-2 gap-2.5 sm:hidden">
          <div className="rpg-inset-well p-3">
            <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
              Action streak
            </p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <Flame size={15} className="self-center text-[var(--rpg-gold)]" />
              <span className="font-pixel text-xl leading-none text-[var(--rpg-gold)]">
                {currentStreak}
              </span>
              <span className="text-xs font-medium text-[var(--rpg-muted)]">
                {currentStreak === 1 ? "day" : "days"}
              </span>
            </p>
          </div>
          <div className="rpg-inset-well p-3">
            <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
              Best streak
            </p>
            <p className="mt-1 flex items-baseline gap-1.5">
              <span className="font-pixel text-xl leading-none text-[var(--rpg-text)]">
                {longestStreak}
              </span>
              <span className="text-xs font-medium text-[var(--rpg-muted)]">
                {longestStreak === 1 ? "day" : "days"}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* Character Build Radar + Insights + Attribute Details + Achievements */}
      <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="rpg-panel p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                Character build
              </h2>
              <p className="text-[11px] text-[var(--rpg-muted)]">
                Select an axis to inspect that attribute.
              </p>
            </div>
            <span className="rounded-md border border-[var(--rpg-gold)]/30 bg-[var(--rpg-gold)]/10 px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase text-[var(--rpg-gold)]">
              {analysis.archetype}
            </span>
          </div>

          <BuildRadar
            stats={stats}
            previousStats={previousStats}
            selectedStat={selectedStat}
            onSelectStat={setSelectedStat}
          />

          <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[var(--rpg-border-muted)] pt-4 sm:grid-cols-3">
            <div className="rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] p-3">
              <p className="text-[9px] tracking-wider uppercase text-[var(--rpg-dim)]">Strongest</p>
              <p
                className="mt-1 text-xs font-bold"
                style={{ color: STAT_COLORS[analysis.strongest] }}
              >
                {STAT_LABELS[analysis.strongest]}
              </p>
              <p className="font-pixel text-sm text-[var(--rpg-text)]">
                Lv {analysis.currentLevel[analysis.strongest]}
              </p>
            </div>

            <div className="rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] p-3">
              <p className="text-[9px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Growing fastest
              </p>
              <p
                className="mt-1 text-xs font-bold"
                style={{
                  color: analysis.fastestGrowing
                    ? STAT_COLORS[analysis.fastestGrowing]
                    : "var(--rpg-muted)",
                }}
              >
                {fastestGrowingLabel}
              </p>
              <p className="font-mono-tabular text-[11px] text-[var(--rpg-text)]">
                {fastestGrowingSub}
              </p>
            </div>

            <div className="rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] p-3">
              <p className="text-[9px] tracking-wider uppercase text-[var(--rpg-dim)]">Focus next</p>
              <p
                className="mt-1 text-xs font-bold"
                style={{ color: STAT_COLORS[analysis.developmentFocus] }}
              >
                {STAT_LABELS[analysis.developmentFocus]}
              </p>
              <p className="font-pixel text-sm text-[var(--rpg-text)]">
                Lv {analysis.currentLevel[analysis.developmentFocus]}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-5">
          {/* Selected Attribute Details */}
          <section className="rpg-panel p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-[var(--rpg-gold)]" />
                <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                  Attribute details
                </h2>
              </div>
              <StatGlyph stat={selectedStat} />
            </div>

            <div className="mb-3 flex items-end justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <PixelIcon name={STAT_PIXEL_ICON[selectedStat]} size={24} />
                <div>
                  <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                    Selected attribute
                  </p>
                  <h3
                    className="font-display text-xl font-bold"
                    style={{ color: STAT_COLORS[selectedStat] }}
                  >
                    {STAT_LABELS[selectedStat]}
                  </h3>
                </div>
              </div>
              <p className="font-pixel text-3xl text-[var(--rpg-text)]">LV {selectedLevel.level}</p>
            </div>

            <div className="mb-1.5 flex justify-between text-[11px] text-[var(--rpg-muted)]">
              <span className="font-mono-tabular">
                {selectedLevel.xpIntoLevel.toLocaleString()} /{" "}
                {selectedLevel.xpForNextLevel.toLocaleString()} XP
              </span>
              <span className="font-mono-tabular">{selectedProgressPct}%</span>
            </div>
            <div className="rpg-inset-well relative h-2.5 overflow-hidden p-[1px]">
              <div
                className="h-full rounded-[2px] transition-all"
                style={{
                  width: `${selectedProgressPct}%`,
                  background: STAT_COLORS[selectedStat],
                }}
              />
              <span
                aria-hidden="true"
                className="rpg-meter-notches pointer-events-none absolute inset-0"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rpg-inset-well p-3">
                <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                  XP · Last 30 days
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-[var(--status-success)]">
                  {historyUnavailable
                    ? "—"
                    : recentXp === null
                      ? "…"
                      : `+${selectedRecentXp.toLocaleString()}`}
                </p>
              </div>
              <div className="rpg-inset-well p-3">
                <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                  Level change
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold text-[var(--rpg-text)]">
                  {selectedLevelDelta === null
                    ? "—"
                    : `${selectedLevelDelta >= 0 ? "+" : ""}${selectedLevelDelta}`}
                </p>
              </div>
            </div>

            {historyUnavailable && (
              <p className="mt-3 text-[11px] text-[var(--rpg-muted)]">
                Recent XP history could not be loaded. Current attribute totals are still available.
              </p>
            )}

            <div className="mt-4 flex items-start gap-2 border-t border-[var(--rpg-border-muted)] pt-3">
              <Target size={14} className="mt-0.5 shrink-0 text-[var(--rpg-gold)]" />
              <p className="text-[11px] leading-relaxed text-[var(--rpg-muted)]">
                Your attribute level comes from the XP already recorded in Evolvr. The 30-day
                comparison reads the existing XP ledger and never invents or awards progress.
              </p>
            </div>
          </section>

          {/* Achievements Shelf */}
          <section className="rpg-panel p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <Crown size={15} className="text-[var(--rpg-gold)]" />
              <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                Achievements & titles
              </h2>
            </div>

            {achievements.length === 0 ? (
              <div className="flex items-center gap-3 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] p-4">
                <Zap size={18} className="shrink-0 text-[var(--rpg-dim)]" />
                <p className="text-xs leading-relaxed text-[var(--rpg-muted)]">
                  Your achievement shelf is waiting for its first unlock. Complete quests, workouts
                  and focus sessions to fill it.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {achievements.map((achievement) => {
                  const Icon = ICONS[achievement.icon] ?? Award;
                  return (
                    <div
                      key={achievement.id}
                      className={cn(
                        "flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-center",
                        achievement.unlocked
                          ? "border-[var(--rpg-gold)]/35 bg-[var(--rpg-gold)]/[0.07]"
                          : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 opacity-50",
                      )}
                    >
                      <div
                        className={cn(
                          "flex h-11 w-11 items-center justify-center rounded-lg border",
                          achievement.unlocked
                            ? "border-[var(--rpg-gold)]/45 bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
                            : "border-[var(--rpg-border-muted)] bg-[var(--rpg-panel)] text-[var(--rpg-dim)]",
                        )}
                      >
                        <Icon size={20} />
                      </div>
                      <p className="text-xs font-semibold text-[var(--rpg-text)]">
                        {achievement.title}
                      </p>
                      <p className="text-[10px] leading-snug text-[var(--rpg-muted)]">
                        {achievement.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </section>

      {/* 5-Card Attribute Ledger */}
      <section className="rpg-panel p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
              Attribute ledger
            </h2>
            <p className="text-[11px] text-[var(--rpg-muted)]">
              Current level, lifetime XP and recent contribution.
            </p>
          </div>
          <span className="text-[10px] font-medium text-[var(--rpg-dim)]">Five recorded stats</span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
          {CHARACTER_STAT_ORDER.map((stat) => {
            const level = levelFromXp(stats[stat].xp);
            const active = selectedStat === stat;
            return (
              <button
                key={stat}
                type="button"
                onClick={() => setSelectedStat(stat)}
                aria-pressed={active}
                className={cn(
                  "min-h-[44px] rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                  active
                    ? "border-[var(--rpg-gold)]/55 bg-[var(--rpg-gold)]/[0.08]"
                    : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/80 hover:border-[var(--rpg-border)]",
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="flex items-center gap-1.5 text-xs font-semibold"
                    style={{ color: STAT_COLORS[stat] }}
                  >
                    <PixelIcon name={STAT_PIXEL_ICON[stat]} size={14} />
                    {STAT_LABELS[stat]}
                  </span>
                  <StatGlyph stat={stat} />
                </div>
                <div className="mt-2.5 flex items-baseline justify-between">
                  <span className="font-pixel text-2xl text-[var(--rpg-text)]">{level.level}</span>
                  <span className="font-mono-tabular text-[10px] text-[var(--rpg-muted)]">
                    {stats[stat].xp.toLocaleString()} lifetime XP
                  </span>
                </div>
                <p className="mt-1.5 text-[10px] font-medium text-[var(--status-success)]">
                  {historyUnavailable
                    ? "30d history unavailable"
                    : recentXp === null
                      ? "Loading history…"
                      : `+${recentXp[stat].toLocaleString()} XP · 30d`}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Account Security Card */}
      <section className="rpg-panel p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--rpg-gold)]/35 bg-[var(--rpg-gold)]/10 text-[var(--rpg-gold)]">
              <ShieldCheck size={18} />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                Account Security
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--rpg-muted)]">
                Signed in with Magic Link? You can set or update a password for your existing
                account at any time while keeping your character, streaks, and full XP history
                intact.
              </p>
            </div>
          </div>

          <Link
            href="/update-password"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border border-[var(--rpg-gold)]/50 bg-[var(--rpg-gold)]/12 px-4 py-2.5 text-xs font-semibold text-[var(--rpg-gold)] transition-colors hover:bg-[var(--rpg-gold)]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
          >
            <KeyRound size={15} />
            <span>Set or update password</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
