"use client";

import { useState } from "react";
import {
  CORE_ATTRIBUTE_KEYS,
  CORE_ATTRIBUTE_META,
  coreAttributeLevelFromXp,
  type CoreAttributeKey,
  type CoreAttributeMap,
} from "@/lib/core-attributes";
import { cn } from "@/lib/utils";

/**
 * Iconic RPG five-point Character Stat Sigil:
 *   STR (Top) -> END (Upper-right) -> DEX (Lower-right) -> INT (Lower-left) -> DIS (Upper-left)
 * Uses canonical core attributes only (zero legacy Physique/Recovery active axes).
 */
export function CharacterStatSigil({
  totals,
  previousTotals,
  selectedKey: controlledKey,
  onSelectKey,
  compact = false,
}: {
  totals: CoreAttributeMap;
  previousTotals?: CoreAttributeMap;
  selectedKey?: CoreAttributeKey;
  onSelectKey?: (key: CoreAttributeKey) => void;
  compact?: boolean;
}) {
  const [internalKey, setInternalKey] = useState<CoreAttributeKey>("strength");
  const selectedKey = controlledKey ?? internalKey;

  const select = (key: CoreAttributeKey) => {
    setInternalKey(key);
    onSelectKey?.(key);
  };

  const size = compact ? 320 : 380;
  const center = size / 2;
  const radius = size * (compact ? 0.255 : 0.275);
  const labelRadius = radius + (compact ? 28 : 34);

  // Clockwise starting at top (-90°)
  const angleAt = (index: number) =>
    -Math.PI / 2 + (index * Math.PI * 2) / CORE_ATTRIBUTE_KEYS.length;

  const levels = CORE_ATTRIBUTE_KEYS.map((k) => coreAttributeLevelFromXp(totals[k] ?? 0).level);
  const prevLevels = previousTotals
    ? CORE_ATTRIBUTE_KEYS.map((k) => coreAttributeLevelFromXp(previousTotals[k] ?? 0).level)
    : null;
  const maxLevel = Math.max(8, ...levels, ...(prevLevels ?? [])) * 1.16;

  const pointAt = (index: number, r: number) => {
    const a = angleAt(index);
    return { x: center + Math.cos(a) * r, y: center + Math.sin(a) * r };
  };

  const polygonPoints = (vals: number[]) =>
    vals
      .map((lv, i) => {
        const ratio = Math.max(0.08, Math.min(1, lv / maxLevel));
        const p = pointAt(i, radius * ratio);
        return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
      })
      .join(" ");

  const ringPoints = (scale: number) =>
    CORE_ATTRIBUTE_KEYS.map((_, i) => {
      const p = pointAt(i, radius * scale);
      return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
    }).join(" ");

  const currentPoly = polygonPoints(levels);
  const prevPoly = prevLevels ? polygonPoints(prevLevels) : null;
  const selectedIdx = CORE_ATTRIBUTE_KEYS.indexOf(selectedKey);
  const selectedRatio = Math.max(0.08, Math.min(1, levels[selectedIdx] / maxLevel));
  const selectedVertex = pointAt(selectedIdx, radius * selectedRatio);

  return (
    <div className="flex w-full min-w-0 flex-col items-center">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="w-full max-w-[380px] overflow-hidden select-none"
        role="img"
        aria-label="Five-point Character Stat Sigil showing Strength, Endurance, Dexterity, Intellect, and Discipline"
      >
        <defs>
          <radialGradient id="sigilCoreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--rpg-gold)" stopOpacity="0.16" />
            <stop offset="68%" stopColor="var(--rpg-gold)" stopOpacity="0.04" />
            <stop offset="100%" stopColor="var(--rpg-gold)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle geometric sigil backdrop */}
        <circle cx={center} cy={center} r={radius * 1.04} fill="url(#sigilCoreGlow)" />
        <circle
          cx={center}
          cy={center}
          r={radius * 1.02}
          fill="none"
          stroke="var(--rpg-border)"
          strokeOpacity="0.32"
          strokeWidth="1"
          strokeDasharray="3 5"
        />

        {/* Concentric pentagon guide rings */}
        {[0.25, 0.5, 0.75, 1].map((scale) => (
          <polygon
            key={scale}
            points={ringPoints(scale)}
            fill="none"
            stroke={scale === 1 ? "var(--rpg-border)" : "var(--rpg-border-muted)"}
            strokeOpacity={scale === 1 ? 0.72 : 0.65}
            strokeWidth={scale === 1 ? 1.25 : 0.9}
          />
        ))}

        {/* Faint inner star lines for subtle arcane RPG sigil feel */}
        {CORE_ATTRIBUTE_KEYS.map((_, i) => {
          const a = pointAt(i, radius);
          const b = pointAt((i + 2) % CORE_ATTRIBUTE_KEYS.length, radius);
          return (
            <line
              key={`star-${i}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="var(--rpg-border-muted)"
              strokeOpacity="0.22"
              strokeWidth="0.75"
            />
          );
        })}

        {/* Radial axis spokes */}
        {CORE_ATTRIBUTE_KEYS.map((key, i) => {
          const outer = pointAt(i, radius);
          const active = key === selectedKey;
          return (
            <line
              key={`spoke-${key}`}
              x1={center}
              y1={center}
              x2={outer.x}
              y2={outer.y}
              stroke={active ? CORE_ATTRIBUTE_META[key].color : "var(--rpg-border-muted)"}
              strokeOpacity={active ? 0.9 : 0.65}
              strokeWidth={active ? 1.6 : 1}
            />
          );
        })}

        {/* 30-day previous build comparison */}
        {prevPoly && (
          <polygon
            points={prevPoly}
            fill="color-mix(in srgb, var(--attr-intellect) 10%, transparent)"
            stroke="var(--attr-intellect)"
            strokeOpacity="0.72"
            strokeWidth="1.75"
            strokeDasharray="5 4"
            strokeLinejoin="round"
          />
        )}

        {/* Current build filled polygon */}
        <polygon
          points={currentPoly}
          fill="color-mix(in srgb, var(--rpg-gold) 20%, transparent)"
          stroke="var(--rpg-gold)"
          strokeWidth="2.25"
          strokeLinejoin="round"
        />

        {/* Selected vertex outer ring */}
        <circle
          cx={selectedVertex.x}
          cy={selectedVertex.y}
          r={10}
          fill="none"
          stroke={CORE_ATTRIBUTE_META[selectedKey].color}
          strokeWidth="1.6"
          strokeOpacity="0.9"
        />

        {/* Attribute vertices & interactive labels */}
        {CORE_ATTRIBUTE_KEYS.map((key, i) => {
          const meta = CORE_ATTRIBUTE_META[key];
          const active = key === selectedKey;
          const ratio = Math.max(0.08, Math.min(1, levels[i] / maxLevel));
          const vertex = pointAt(i, radius * ratio);
          const labelPos = pointAt(i, labelRadius);
          const cos = Math.cos(angleAt(i));
          const textAnchor: "start" | "middle" | "end" =
            cos > 0.25 ? "start" : cos < -0.25 ? "end" : "middle";

          return (
            <g
              key={key}
              onClick={() => select(key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select(key);
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={`Inspect ${meta.label} (${meta.code}), level ${levels[i]}`}
              aria-pressed={active}
              className="cursor-pointer outline-none"
            >
              {/* Value node on polygon */}
              <circle
                cx={vertex.x}
                cy={vertex.y}
                r={active ? 5.5 : 3.8}
                fill={meta.color}
                stroke="var(--rpg-bg-deep)"
                strokeWidth="1.5"
              />

              {/* Hit area around axis label */}
              <circle cx={labelPos.x} cy={labelPos.y} r={24} fill="transparent" />

              {/* Crisp code + level label */}
              <text
                x={labelPos.x}
                y={labelPos.y - 5}
                fill={active ? "var(--rpg-text)" : meta.color}
                fontSize={compact ? 11.5 : 12.5}
                fontWeight="700"
                letterSpacing="0.06em"
                textAnchor={textAnchor}
                dominantBaseline="middle"
              >
                {meta.code}
              </text>
              <text
                x={labelPos.x}
                y={labelPos.y + 9}
                fill="var(--rpg-muted)"
                fontSize={compact ? 9.5 : 10.5}
                fontWeight="500"
                textAnchor={textAnchor}
                dominantBaseline="middle"
              >
                Lv {levels[i]}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Subtle legend + shared normalisation scale caption */}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[var(--rpg-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-[2px] bg-[var(--rpg-gold)]" />
          Current build
        </span>
        {prevLevels ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-3 rounded-[2px] border border-dashed"
              style={{
                borderColor: "var(--attr-intellect)",
                background: "color-mix(in srgb, var(--attr-intellect) 18%, transparent)",
              }}
            />
            30 days ago
          </span>
        ) : (
          <span className="text-[10px] text-[var(--rpg-dim)]">
            Insufficient history for 30-day overlay
          </span>
        )}
        <span className="font-mono-tabular text-[10px] text-[var(--rpg-dim)]">
          Shared scale: Lv 1–{Math.round(maxLevel)}
        </span>
      </div>

      {/* Quick compact selector pills for Analytics / compact view */}
      {compact && (
        <div className="mt-3 grid w-full grid-cols-5 gap-1.5">
          {CORE_ATTRIBUTE_KEYS.map((key) => {
            const meta = CORE_ATTRIBUTE_META[key];
            const active = key === selectedKey;
            const lv = coreAttributeLevelFromXp(totals[key] ?? 0).level;
            return (
              <button
                key={key}
                type="button"
                onClick={() => select(key)}
                aria-pressed={active}
                className={cn(
                  "flex min-h-[42px] min-w-0 flex-col items-center justify-center rounded-md border px-1 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                  active
                    ? "border-[var(--rpg-gold)]/55 bg-[var(--rpg-gold)]/10"
                    : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)]/75 hover:border-[var(--rpg-border)]"
                )}
              >
                <span className="text-[10px] font-bold tracking-wider" style={{ color: meta.color }}>
                  {meta.code}
                </span>
                <span className="font-mono-tabular text-[11px] font-semibold text-[var(--rpg-text)]">
                  Lv {lv}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

