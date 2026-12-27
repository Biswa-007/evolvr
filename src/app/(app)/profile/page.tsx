"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  Award,
  BookOpen,
  Check,
  Crown,
  Flame,
  KeyRound,
  Shield,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useEvolvrStore } from "@/lib/store";
import { CharacterStatSigil } from "@/components/progress/CharacterStatSigil";
import {
  AVATAR_CATALOG,
  useCharacterAvatar,
} from "@/components/progress/AvatarProvider";
import { CharacterViewer } from "@/components/three/CharacterViewer";
import { PixelIcon } from "@/components/ui/PixelIcon";
import {
  CORE_ATTRIBUTE_KEYS,
  CORE_ATTRIBUTE_META,
  coreAttributeLevelFromXp,
  projectLegacyEventsToCoreAttributes,
  type CoreAttributeKey,
} from "@/lib/core-attributes";
import { fetchEnrichedXpEvents } from "@/lib/supabase/queries";
import { cn } from "@/lib/utils";

const ACHIEVEMENT_ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  dumbbell: Award,
  flame: Flame,
  "trending-up": TrendingUp,
  shield: Shield,
  crown: Crown,
  scale: Award,
  book: BookOpen,
};

function formatShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export default function ProfilePage() {
  const isHydrated = useEvolvrStore((s) => s.isHydrated);
  const rank = useEvolvrStore((s) => s.rank);
  const rankColor = useEvolvrStore((s) => s.rankColor);
  const characterLevel = useEvolvrStore((s) => s.characterLevel);
  const displayName = useEvolvrStore((s) => s.displayName);
  const currentStreak = useEvolvrStore((s) => s.currentStreak);
  const longestStreak = useEvolvrStore((s) => s.longestStreak);
  const legacyStats = useEvolvrStore((s) => s.stats);
  const achievements = useEvolvrStore((s) => s.achievements);

  const { avatar, setAvatar } = useCharacterAvatar();
  const [selectedKey, setSelectedKey] = useState<CoreAttributeKey>("strength");
  const [events, setEvents] = useState<
    | {
        id: string;
        statType: string;
        amount: number;
        sourceType: "task" | "workout" | "study" | "adjustment";
        sourceTitle: string;
        createdAt: string;
      }[]
    | null
  >(null);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);

  const totalLegacyXp = useMemo(
    () => Object.values(legacyStats).reduce((sum, s) => sum + s.xp, 0),
    [legacyStats]
  );

  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;
    fetchEnrichedXpEvents()
      .then((rows) => {
        if (!cancelled) {
          setEvents(rows);
          setHistoryUnavailable(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHistoryUnavailable(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isHydrated, totalLegacyXp]);

  const projected = useMemo(
    () =>
      projectLegacyEventsToCoreAttributes(events ?? [], {
        physique: legacyStats.physique?.xp ?? 0,
        recovery: legacyStats.recovery?.xp ?? 0,
      }),
    [events, legacyStats.physique?.xp, legacyStats.recovery?.xp]
  );

  const selectedMeta = CORE_ATTRIBUTE_META[selectedKey];
  const selectedXp = projected.totals[selectedKey];
  const selectedLevelInfo = coreAttributeLevelFromXp(selectedXp);
  const selectedPrevLevel = coreAttributeLevelFromXp(
    projected.previousTotals[selectedKey]
  ).level;
  const selectedLevelDelta = selectedLevelInfo.level - selectedPrevLevel;
  const selectedRecentXp = projected.recent30d[selectedKey];
  const selectedProgressPct =
    selectedLevelInfo.xpForNextLevel > 0
      ? Math.min(
          100,
          Math.round(
            (selectedLevelInfo.xpIntoLevel / selectedLevelInfo.xpForNextLevel) * 100
          )
        )
      : 0;
  const selectedActivities = projected.contributions[selectedKey].slice(0, 4);
  const sharedSigilMaxLevel = useMemo(() => {
    const curLevels = CORE_ATTRIBUTE_KEYS.map(
      (k) => coreAttributeLevelFromXp(projected.totals[k]).level
    );
    const prevLevels = projected.hasHistoricalBaseline
      ? CORE_ATTRIBUTE_KEYS.map(
          (k) => coreAttributeLevelFromXp(projected.previousTotals[k]).level
        )
      : [];
    return Math.max(8, ...curLevels, ...prevLevels) * 1.16;
  }, [projected]);
  const selectedNormalisedPct = Math.round(
    Math.max(0.08, Math.min(1, selectedLevelInfo.level / sharedSigilMaxLevel)) * 100
  );

  const hasLegacyArchive =
    projected.legacyArchive.physique > 0 || projected.legacyArchive.recovery > 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-1 text-[10px] font-bold tracking-[0.24em] uppercase text-[var(--rpg-gold)]">
          Character sheet
        </p>
        <h1 className="rpg-title text-2xl font-bold text-[var(--rpg-text)] sm:text-3xl">
          Adventurer Profile
        </h1>
        <p className="mt-1 text-xs text-[var(--rpg-muted)]">
          Choose your archetype and inspect the five core attributes forged by your actions.
        </p>
      </div>

      {/* Upper Showcase: Interactive 3D Character Viewer + Archetype Selector */}
      <section className="rpg-panel rpg-gold-border grid grid-cols-1 gap-5 p-4 md:grid-cols-[minmax(290px,360px)_minmax(0,1fr)] md:items-center md:gap-6 md:p-6">
        <CharacterViewer
          variant={avatar}
          displayName={displayName}
          characterLevel={characterLevel}
          rankColor={rankColor}
        />

        <div className="flex min-w-0 flex-col justify-center">
          <div className="mb-1 flex items-center gap-2">
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-[var(--rpg-gold)]">
              Active character
            </span>
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-[var(--status-success)]"
            />
          </div>
          <h2 className="rpg-title truncate text-xl font-bold text-[var(--rpg-text)] sm:text-3xl">
            {displayName}
          </h2>
          <p className="mt-0.5 text-xs font-medium sm:text-sm" style={{ color: rankColor }}>
            {rank} · Level {characterLevel}
          </p>

          {/* Compact Streak Pair */}
          <div className="mt-3.5 grid max-w-sm grid-cols-2 gap-2.5">
            <div className="rpg-inset-well p-3">
              <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Action streak
              </p>
              <p className="mt-1 flex items-baseline gap-1.5">
                <Flame size={15} className="self-center text-[var(--rpg-gold)]" aria-hidden="true" />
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

          {/* 4-Archetype RPG Character Selector */}
          <div className="mt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] font-semibold tracking-wider uppercase text-[var(--rpg-muted)]">
                Character archetype
              </p>
              <span className="text-[10px] text-[var(--rpg-dim)]">
                Cosmetic only · Shared progression
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Choose character archetype"
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {AVATAR_CATALOG.map((item) => {
                const selected = avatar === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setAvatar(item.id)}
                    className={cn(
                      "group relative flex min-h-[70px] min-w-0 flex-col justify-between rounded-md border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                      selected
                        ? "border-[var(--rpg-gold)]/70 bg-[var(--rpg-gold)]/12"
                        : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] hover:border-[var(--rpg-border)] hover:bg-[var(--rpg-panel-raised)]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-black/30"
                        style={{ backgroundColor: item.accent }}
                        aria-hidden="true"
                      />
                      {selected && (
                        <Check
                          size={12}
                          className="shrink-0 text-[var(--rpg-gold)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="mt-1.5 min-w-0">
                      <p
                        className={cn(
                          "truncate text-xs font-bold",
                          selected ? "text-[var(--rpg-gold)]" : "text-[var(--rpg-text)]"
                        )}
                      >
                        {item.name}
                      </p>
                      <p className="truncate text-[10px] text-[var(--rpg-dim)]">
                        {item.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Character Build: LEFT Five-Point Stat Sigil | RIGHT Synchronised Attribute Detail Panel */}
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="rpg-panel flex min-w-0 flex-col p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                Character Stat Sigil
              </h2>
              <p className="text-[11px] text-[var(--rpg-muted)]">
                Select any axis or attribute card to inspect your build.
              </p>
            </div>
            <span className="rounded border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase text-[var(--rpg-muted)]">
              5 Core Stats
            </span>
          </div>

          <div className="flex flex-1 items-center justify-center py-1">
            <CharacterStatSigil
              totals={projected.totals}
              previousTotals={
                events && projected.hasHistoricalBaseline
                  ? projected.previousTotals
                  : undefined
              }
              selectedKey={selectedKey}
              onSelectKey={setSelectedKey}
            />
          </div>
        </div>

        {/* Selected Attribute Details */}
        <section className="rpg-panel flex min-w-0 flex-col p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-[var(--rpg-gold)]" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                Attribute details
              </h2>
            </div>
            <span
              className="font-pixel rounded border px-1.5 py-0.5 text-[11px] leading-none"
              style={{
                borderColor: `color-mix(in srgb, ${selectedMeta.color} 45%, transparent)`,
                color: selectedMeta.color,
              }}
            >
              {selectedMeta.code}
            </span>
          </div>

          <div className="mb-3 flex items-end justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <PixelIcon name={selectedMeta.pixelIcon} size={26} />
              <div className="min-w-0">
                <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                  Selected attribute
                </p>
                <h3
                  className="truncate font-display text-xl font-bold"
                  style={{ color: selectedMeta.color }}
                >
                  {selectedMeta.code} — {selectedMeta.label}
                </h3>
              </div>
            </div>
            <p className="font-pixel shrink-0 text-3xl leading-none text-[var(--rpg-text)]">
              LV {selectedLevelInfo.level}
            </p>
          </div>

          <p className="mb-3 text-[11px] text-[var(--rpg-muted)]">{selectedMeta.domain}</p>

          <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-[11px] text-[var(--rpg-muted)]">
            <span className="font-mono-tabular">
              {selectedLevelInfo.xpIntoLevel.toLocaleString()} /{" "}
              {selectedLevelInfo.xpForNextLevel.toLocaleString()} XP to next
            </span>
            <span className="font-mono-tabular">
              {selectedProgressPct}% · Sigil {selectedNormalisedPct}%
            </span>
          </div>
          <div className="rpg-inset-well relative h-2.5 overflow-hidden p-[1px]">
            <div
              className="h-full rounded-[2px] transition-all"
              style={{
                width: `${selectedProgressPct}%`,
                background: selectedMeta.color,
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
                  : events === null
                    ? "…"
                    : `+${selectedRecentXp.toLocaleString()}`}
              </p>
            </div>
            <div className="rpg-inset-well p-3">
              <p className="text-[10px] tracking-wider uppercase text-[var(--rpg-dim)]">
                Level change (30d)
              </p>
              <p className="font-mono-tabular mt-1 text-xl font-bold text-[var(--rpg-text)]">
                {historyUnavailable || events === null || !projected.hasHistoricalBaseline
                  ? "—"
                  : `${selectedLevelDelta >= 0 ? "+" : ""}${selectedLevelDelta}`}
              </p>
              {events !== null && !projected.hasHistoricalBaseline && (
                <p className="mt-0.5 text-[10px] text-[var(--rpg-dim)]">
                  Insufficient history
                </p>
              )}
            </div>
          </div>

          {/* Recent real contributing activities */}
          <div className="mt-4 flex-1 border-t border-[var(--rpg-border-muted)] pt-3">
            <p className="mb-2 text-[10px] font-semibold tracking-wider uppercase text-[var(--rpg-dim)]">
              Recent contributing activities
            </p>
            {historyUnavailable ? (
              <p className="text-xs text-[var(--rpg-muted)]">
                XP ledger history is temporarily unavailable.
              </p>
            ) : events === null ? (
              <div className="flex flex-col gap-1.5">
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    className="h-9 animate-pulse rounded border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]"
                  />
                ))}
              </div>
            ) : selectedActivities.length === 0 ? (
              <p className="rounded-md border border-dashed border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/50 px-3 py-3 text-[11px] text-[var(--rpg-muted)]">
                No recorded {selectedMeta.label.toLowerCase()} activities yet.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {selectedActivities.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[var(--rpg-text)]">
                        {entry.title}
                      </p>
                      <p className="truncate text-[10px] text-[var(--rpg-dim)]" suppressHydrationWarning>
                        {entry.provenanceReason} · {formatShortDate(entry.createdAt)}
                      </p>
                    </div>
                    <span
                      className="font-mono-tabular shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        borderColor: `color-mix(in srgb, ${selectedMeta.color} 35%, transparent)`,
                        color: selectedMeta.color,
                      }}
                    >
                      +{entry.xpAllocated} {selectedMeta.code}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </section>

      {/* Five Evenly Aligned Core Attribute Cards */}
      <section className="rpg-panel p-4 sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
              Core attributes
            </h2>
            <p className="text-[11px] text-[var(--rpg-muted)]">
              STR · END · DEX · INT · DIS — built strictly from real logged actions.
            </p>
          </div>
          <span className="text-[10px] font-medium text-[var(--rpg-dim)]">
            Canonical 5-stat model
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
          {CORE_ATTRIBUTE_KEYS.map((key) => {
            const meta = CORE_ATTRIBUTE_META[key];
            const xp = projected.totals[key];
            const lv = coreAttributeLevelFromXp(xp);
            const pct =
              lv.xpForNextLevel > 0
                ? Math.min(100, Math.round((lv.xpIntoLevel / lv.xpForNextLevel) * 100))
                : 0;
            const active = selectedKey === key;

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedKey(key)}
                aria-pressed={active}
                className={cn(
                  "flex min-h-[112px] min-w-0 flex-col justify-between rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                  active
                    ? "border-[var(--rpg-gold)]/65 bg-[var(--rpg-gold)]/[0.08]"
                    : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/80 hover:border-[var(--rpg-border)]"
                )}
              >
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <span
                    className="flex min-w-0 items-center gap-1.5 text-xs font-semibold"
                    style={{ color: meta.color }}
                  >
                    <PixelIcon name={meta.pixelIcon} size={15} />
                    <span className="truncate">{meta.label}</span>
                  </span>
                  <span
                    className="font-pixel shrink-0 text-[10px] tracking-wider"
                    style={{ color: meta.color }}
                  >
                    {meta.code}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-pixel text-2xl leading-none text-[var(--rpg-text)]">
                    Lv {lv.level}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[var(--rpg-muted)]">
                    {xp.toLocaleString()} XP
                  </span>
                </div>

                <div className="mt-2">
                  <div className="h-1.5 overflow-hidden rounded-[2px] bg-[var(--rpg-bg-deep)]">
                    <div
                      className="h-full transition-all"
                      style={{ width: `${pct}%`, background: meta.color }}
                    />
                  </div>
                  <p className="font-mono-tabular mt-1 text-[10px] text-[var(--rpg-dim)]">
                    {lv.xpIntoLevel}/{lv.xpForNextLevel} to next
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Read-Only Legacy Archive (only shown when historical Physique/Recovery XP exists) */}
      {hasLegacyArchive && (
        <section className="rpg-panel p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="rpg-inset-well flex h-9 w-9 shrink-0 items-center justify-center">
                <Archive size={16} className="text-[var(--rpg-muted)]" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
                  Legacy Archive (v1)
                </h2>
                <p className="mt-0.5 max-w-xl text-[11px] text-[var(--rpg-muted)]">
                  Historical Physique and Recovery XP from the previous stat system is preserved
                  read-only and never silently converted into Dexterity or Intellect.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {projected.legacyArchive.physique > 0 && (
                <div className="rpg-inset-well px-3 py-2 text-xs">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--rpg-dim)]">
                    Legacy Physique
                  </span>
                  <p className="font-mono-tabular font-semibold text-[var(--rpg-text)]">
                    {projected.legacyArchive.physique.toLocaleString()} XP
                  </p>
                </div>
              )}
              {projected.legacyArchive.recovery > 0 && (
                <div className="rpg-inset-well px-3 py-2 text-xs">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--rpg-dim)]">
                    Legacy Recovery
                  </span>
                  <p className="font-mono-tabular font-semibold text-[var(--rpg-text)]">
                    {projected.legacyArchive.recovery.toLocaleString()} XP
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Achievements Shelf */}
      <section className="rpg-panel p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <Crown size={15} className="text-[var(--rpg-gold)]" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
            Achievements &amp; titles
          </h2>
        </div>

        {achievements.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] p-4">
            <Zap size={18} className="shrink-0 text-[var(--rpg-dim)]" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-[var(--rpg-muted)]">
              Your achievement shelf is waiting for its first unlock. Complete quests, workouts
              and focus sessions to fill it.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {achievements.map((achievement) => {
              const Icon = ACHIEVEMENT_ICONS[achievement.icon] ?? Award;
              return (
                <div
                  key={achievement.id}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-center",
                    achievement.unlocked
                      ? "border-[var(--rpg-gold)]/35 bg-[var(--rpg-gold)]/[0.07]"
                      : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/60 opacity-50"
                  )}
                >
                  <div
                    className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-lg border",
                      achievement.unlocked
                        ? "border-[var(--rpg-gold)]/45 bg-[var(--rpg-gold)]/12 text-[var(--rpg-gold)]"
                        : "border-[var(--rpg-border-muted)] bg-[var(--rpg-panel)] text-[var(--rpg-dim)]"
                    )}
                  >
                    <Icon size={18} />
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
