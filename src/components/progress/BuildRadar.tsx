"use client";

import { useState } from "react";
import { levelFromXp, STAT_COLORS, STAT_LABELS } from "@/lib/xp-engine";
import { CHARACTER_STAT_ORDER } from "@/lib/character-model";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";
import type { StatType } from "@/lib/types";

type StatCollection = Record<StatType, { xp: number }>;

export function BuildRadar({
  stats,
  previousStats,
  compact = false,
  selectedStat: controlledStat,
  onSelectStat,
}: {
  stats: StatCollection;
  previousStats?: StatCollection;
  compact?: boolean;
  selectedStat?: StatType;
  onSelectStat?: (stat: StatType) => void;
}) {
  const [internalStat, setInternalStat] = useState<StatType>("strength");
  const selectedStat = controlledStat ?? internalStat;

  const selectStat = (stat: StatType) => {
    setInternalStat(stat);
    onSelectStat?.(stat);
  };

  const size = compact ? 320 : 380;
  const center = size / 2;
  const radius = size * (compact ? 0.25 : 0.26);
  const labelOffset = compact ? 20 : 24;
  const angleAt = (index: number) =>
    -Math.PI / 2 + (index * Math.PI * 2) / CHARACTER_STAT_ORDER.length;

  const getLabelPlacement = (index: number) => {
    const angle = angleAt(index);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = center + cos * (radius + labelOffset);
    const y = center + sin * (radius + labelOffset);
    const textAnchor: "start" | "middle" | "end" =
      cos > 0.25 ? "start" : cos < -0.25 ? "end" : "middle";
    const dominantBaseline: "auto" | "middle" | "hanging" =
      sin < -0.7 ? "auto" : sin > 0.7 ? "hanging" : "middle";
    return { x, y, textAnchor, dominantBaseline };
  };

  const levels = CHARACTER_STAT_ORDER.map((key) => levelFromXp(stats[key].xp).level);
  const previousLevels = previousStats
    ? CHARACTER_STAT_ORDER.map((key) => levelFromXp(previousStats[key].xp).level)
    : null;
  const maxLevel = Math.max(10, ...levels, ...(previousLevels ?? [])) * 1.16;

  const polygonPoints = (values: number[]) =>
    values
      .map((level, index) => {
        const ratio = Math.max(0.035, Math.min(1, level / maxLevel));
        const x = center + Math.cos(angleAt(index)) * radius * ratio;
        const y = center + Math.sin(angleAt(index)) * radius * ratio;
        return `${x},${y}`;
      })
      .join(" ");

  const gridPoints = (scale: number) =>
    CHARACTER_STAT_ORDER.map((_, index) => {
      const x = center + Math.cos(angleAt(index)) * radius * scale;
      const y = center + Math.sin(angleAt(index)) * radius * scale;
      return `${x},${y}`;
    }).join(" ");

  const currentPoints = polygonPoints(levels);
  const previousPoints = previousLevels ? polygonPoints(previousLevels) : null;
  const selectedIndex = CHARACTER_STAT_ORDER.indexOf(selectedStat);
  const selectedLevel = levelFromXp(stats[selectedStat].xp).level;
  const selectedPreviousLevel = previousStats
    ? levelFromXp(previousStats[selectedStat].xp).level
    : null;
  const delta = selectedPreviousLevel === null ? null : selectedLevel - selectedPreviousLevel;

  const selectedPoint =
    selectedIndex < 0
      ? null
      : (() => {
          const ratio = Math.max(0.035, Math.min(1, levels[selectedIndex] / maxLevel));
          return {
            x: center + Math.cos(angleAt(selectedIndex)) * radius * ratio,
            y: center + Math.sin(angleAt(selectedIndex)) * radius * ratio,
          };
        })();

  return (
    <div className="flex w-full min-w-0 flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[380px] overflow-hidden"
        role="img"
        aria-label={
          previousLevels
            ? "Interactive attribute sigil comparing current build against 30 days ago"
            : "Interactive attribute sigil showing current character attributes"
        }
      >
        {/* Concentric pentagon guide rings */}
        {[0.25, 0.5, 0.75, 1].map((scale) => (
          <polygon
            key={scale}
            points={gridPoints(scale)}
            fill="none"
            stroke={scale === 1 ? "var(--rpg-border)" : "var(--rpg-border-muted)"}
            strokeOpacity={scale === 1 ? 0.65 : 0.75}
            strokeWidth="1"
          />
        ))}

        {/* Interactive spokes & vertex labels */}
        {CHARACTER_STAT_ORDER.map((key, index) => {
          const x = center + Math.cos(angleAt(index)) * radius;
          const y = center + Math.sin(angleAt(index)) * radius;
          const label = getLabelPlacement(index);
          const active = key === selectedStat;

          return (
            <g
              key={key}
              onClick={() => selectStat(key)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  selectStat(key);
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={`Select ${STAT_LABELS[key]}, level ${levels[index]}`}
              aria-pressed={active}
              className="cursor-pointer outline-none [&:focus-visible_.sigil-focus]:opacity-100"
            >
              <line
                x1={center}
                y1={center}
                x2={x}
                y2={y}
                stroke={active ? STAT_COLORS[key] : "var(--rpg-border-muted)"}
                strokeWidth={active ? 1.8 : 1}
              />
              <circle
                cx={x}
                cy={y}
                r={active ? 6 : 3.5}
                fill={STAT_COLORS[key]}
                stroke={active ? "var(--rpg-gold-light)" : "var(--rpg-bg-deep)"}
                strokeWidth={active ? 1.6 : 1}
              />
              <circle
                cx={x}
                cy={y}
                r={12}
                fill="none"
                stroke="var(--rpg-gold)"
                strokeWidth="1.5"
                className="sigil-focus opacity-0 transition-opacity"
              />
              <text
                x={label.x}
                y={label.y}
                fill={active ? "var(--rpg-text)" : STAT_COLORS[key]}
                fontSize={compact ? 11 : 12}
                fontWeight="700"
                letterSpacing="0.04em"
                textAnchor={label.textAnchor}
                dominantBaseline={label.dominantBaseline}
              >
                {STAT_LABELS[key].toUpperCase()}
              </text>
              <circle cx={x} cy={y} r={20} fill="transparent" />
            </g>
          );
        })}

        {/* 30-day comparison polygon */}
        {previousPoints && (
          <polygon
            points={previousPoints}
            fill="color-mix(in srgb, var(--attr-intellect) 12%, transparent)"
            stroke="var(--stat-recovery, var(--attr-intellect))"
            strokeWidth="2"
            strokeDasharray="5 4"
            strokeLinejoin="round"
          />
        )}

        {/* Current build polygon */}
        <polygon
          points={currentPoints}
          fill="color-mix(in srgb, var(--rpg-gold) 22%, transparent)"
          stroke="var(--rpg-gold)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Current level vertices */}
        {CHARACTER_STAT_ORDER.map((key, index) => {
          const ratio = Math.max(0.035, Math.min(1, levels[index] / maxLevel));
          const x = center + Math.cos(angleAt(index)) * radius * ratio;
          const y = center + Math.sin(angleAt(index)) * radius * ratio;
          return (
            <circle
              key={key}
              cx={x}
              cy={y}
              r={key === selectedStat ? 5.5 : 3.5}
              fill={STAT_COLORS[key]}
              stroke="var(--rpg-bg-deep)"
              strokeWidth="1.5"
            />
          );
        })}

        {selectedPoint && (
          <circle
            cx={selectedPoint.x}
            cy={selectedPoint.y}
            r="9"
            fill="none"
            stroke={STAT_COLORS[selectedStat]}
            strokeWidth="1.5"
            opacity="0.85"
          />
        )}
      </svg>

      {/* Legend */}
      <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1">
        <span className="flex items-center gap-1.5 text-[11px] text-[var(--rpg-muted)]">
          <span className="h-2 w-2 rounded-sm bg-[var(--rpg-gold)]" />
          Current build
        </span>
        {previousLevels && (
          <span className="flex items-center gap-1.5 text-[11px] text-[var(--rpg-muted)]">
            <span
              className="h-2 w-3 rounded-sm border border-dashed"
              style={{
                borderColor: "var(--stat-recovery, var(--attr-intellect))",
                background: "color-mix(in srgb, var(--attr-intellect) 20%, transparent)",
              }}
            />
            30 days ago
          </span>
        )}
      </div>

      {/* Attribute selector buttons */}
      <div className="mt-3 grid w-full grid-cols-[repeat(auto-fit,minmax(108px,1fr))] gap-1.5">
        {CHARACTER_STAT_ORDER.map((key) => {
          const active = selectedStat === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => selectStat(key)}
              aria-pressed={active}
              className={`flex min-h-[44px] min-w-0 flex-col justify-center rounded-md border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] ${
                active
                  ? "border-[var(--rpg-gold)]/55 bg-[var(--rpg-gold)]/10"
                  : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/70 hover:border-[var(--rpg-border)]"
              }`}
            >
              <span
                className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold"
                style={{ color: STAT_COLORS[key] }}
              >
                <PixelIcon name={STAT_PIXEL_ICON[key]} size={13} />
                <span className="truncate">{STAT_LABELS[key]}</span>
              </span>
              <span className="font-mono-tabular mt-0.5 text-xs font-semibold text-[var(--rpg-text)]">
                Lv {levelFromXp(stats[key].xp).level}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected attribute summary */}
      <div className="mt-3 flex w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/80 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <PixelIcon name={STAT_PIXEL_ICON[selectedStat]} size={20} />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-wider uppercase text-[var(--rpg-dim)]">
              Selected attribute
            </p>
            <p
              className="truncate text-xs font-semibold"
              style={{ color: STAT_COLORS[selectedStat] }}
            >
              {STAT_LABELS[selectedStat]} · Level {selectedLevel}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono-tabular text-xs font-semibold text-[var(--rpg-text)]">
            {delta === null
              ? "—"
              : `${delta >= 0 ? "+" : ""}${delta} ${Math.abs(delta) === 1 ? "level" : "levels"}`}
          </p>
          <p className="text-[10px] text-[var(--rpg-dim)]">vs. 30 days ago</p>
        </div>
      </div>
    </div>
  );
}
