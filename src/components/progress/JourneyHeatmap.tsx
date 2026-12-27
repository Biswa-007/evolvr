"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Flame,
  LoaderCircle,
} from "lucide-react";
import {
  fetchJourneyDays,
  fetchPresenceMetrics,
  JOURNEY_STAT_ORDER,
} from "@/lib/supabase/journey";
import type { JourneyDay, PresenceMetrics } from "@/lib/supabase/journey";
import {
  activityTileBackground,
  buildCalendarModel,
  countTrackedDays,
} from "@/lib/journey-model";
import type { JourneyFilter } from "@/lib/journey-model";
import { todayLocalDateKey } from "@/lib/date-keys";
import { STAT_COLORS, STAT_LABELS } from "@/lib/xp-engine";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";

type Filter = JourneyFilter;
const FILTERS: Filter[] = ["all", ...JOURNEY_STAT_ORDER];
const TILE = 11;
const GAP = 3;

function formatDay(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function selectedXp(day: JourneyDay, filter: Filter) {
  return filter === "all" ? day.xp : day.byStat[filter];
}

function emptyDay(date: string): JourneyDay {
  return {
    date,
    xp: 0,
    events: 0,
    presence: false,
    byStat: {
      strength: 0,
      discipline: 0,
      endurance: 0,
      physique: 0,
      recovery: 0,
    },
  };
}

export function JourneyHeatmap({
  onPresenceMetrics,
  onDaysLoaded,
}: {
  onPresenceMetrics?: (metrics: PresenceMetrics | null) => void;
  onDaysLoaded?: (days: JourneyDay[], year: number) => void;
}) {
  const currentYear = Number(todayLocalDateKey().slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedDate, setSelectedDate] = useState(() => todayLocalDateKey());
  const [loadedState, setLoadedState] = useState<{
    year: number;
    days: JourneyDay[];
    error: string | null;
  } | null>(null);

  const onPresenceMetricsRef = useRef(onPresenceMetrics);
  const onDaysLoadedRef = useRef(onDaysLoaded);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onPresenceMetricsRef.current = onPresenceMetrics;
    onDaysLoadedRef.current = onDaysLoaded;
  });

  // Read presence metrics on mount; StoreHydrator handles recording presence once.
  useEffect(() => {
    let cancelled = false;
    fetchPresenceMetrics()
      .then((metrics) => {
        if (!cancelled) onPresenceMetricsRef.current?.(metrics);
      })
      .catch(() => {
        if (!cancelled) onPresenceMetricsRef.current?.(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchJourneyDays(year)
      .then((result) => {
        if (cancelled) return;
        setLoadedState({ year, days: result, error: null });
        onDaysLoadedRef.current?.(result, year);

        const localToday = todayLocalDateKey();
        const activeCurrentYear = Number(localToday.slice(0, 4));
        const nextSelection =
          year === activeCurrentYear ? localToday : result[result.length - 1]?.date;
        if (nextSelection) {
          setSelectedDate(nextSelection);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadedState({
          year,
          days: [],
          error:
            err instanceof Error
              ? err.message
              : "Could not load the activity chronicle.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [year]);

  const loading = loadedState === null || loadedState.year !== year;
  const error = loadedState?.year === year ? loadedState.error : null;
  const days = useMemo(
    () => (loadedState?.year === year ? loadedState.days : []),
    [loadedState, year],
  );

  const dayMap = useMemo(() => new Map(days.map((day) => [day.date, day])), [days]);
  const selected = useMemo(() => {
    const match = dayMap.get(selectedDate);
    if (match) return match;
    return selectedDate.startsWith(`${year}-`) ? emptyDay(selectedDate) : null;
  }, [dayMap, selectedDate, year]);

  const trackedDays = countTrackedDays(days);
  const activityDays = days.filter((day) => day.xp > 0).length;
  const filteredXp = days.reduce((sum, day) => sum + selectedXp(day, filter), 0);
  const calendar = useMemo(() => buildCalendarModel(year), [year]);
  const gridWidth = calendar.weekCount * TILE + (calendar.weekCount - 1) * GAP;

  const scrollToDate = (explicitDate?: string) => {
    const container = scrollContainerRef.current;
    if (!container || container.scrollWidth <= container.clientWidth) return;
    const candidate = explicitDate ?? selectedDate;
    const targetDate = candidate.startsWith(`${year}-`)
      ? candidate
      : calendar.cells.findLast((c) => c.inYear)?.date;
    if (!targetDate) return;
    const cellIdx = calendar.cells.findIndex((c) => c.date === targetDate);
    if (cellIdx < 0) return;
    const weekCol = Math.floor(cellIdx / 7);
    const colX = weekCol * (TILE + GAP);
    container.scrollLeft = Math.max(0, colX - container.clientWidth * 0.65);
  };

  useEffect(() => {
    if (loading) return;
    const container = scrollContainerRef.current;
    if (!container) return;

    const alignScroll = () => {
      if (container.scrollWidth <= container.clientWidth) return;
      const targetDate = year === currentYear ? todayLocalDateKey() : undefined;
      const cellIdx = targetDate
        ? calendar.cells.findIndex((c) => c.date === targetDate)
        : calendar.cells.length - 1;
      const weekCol = Math.max(0, Math.floor(Math.max(0, cellIdx) / 7));
      const colX = weekCol * (TILE + GAP);
      container.scrollLeft = Math.max(0, colX - container.clientWidth * 0.65);
    };

    alignScroll();

    if (typeof ResizeObserver === "undefined") return;
    let wasOverflowing = container.scrollWidth > container.clientWidth;
    const observer = new ResizeObserver(() => {
      const isOverflowing = container.scrollWidth > container.clientWidth;
      if (isOverflowing && !wasOverflowing) {
        alignScroll();
      }
      wasOverflowing = isOverflowing;
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [loading, year, currentYear, calendar]);

  return (
    <section className="rpg-panel p-4 sm:p-5">
      {/* Header & Year Stepper */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--rpg-gold)]/35 bg-[var(--rpg-gold)]/10 text-[var(--rpg-gold)]">
            <CalendarDays size={17} />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--rpg-text)]">
              Journey Chronicle
            </h2>
            <p className="text-[11px] text-[var(--rpg-muted)]">
              A year of effort, quests and growth.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const today = todayLocalDateKey();
              if (year !== currentYear) setYear(currentYear);
              setSelectedDate(today);
              requestAnimationFrame(() => scrollToDate(today));
            }}
            className="min-h-[40px] rounded-md border border-[var(--rpg-gold)]/35 bg-[var(--rpg-gold)]/10 px-3 py-1.5 text-[11px] font-semibold text-[var(--rpg-gold)] transition-colors hover:bg-[var(--rpg-gold)]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] sm:hidden"
          >
            Today
          </button>

          <div className="flex items-center gap-1.5 rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] p-1">
            <button
              type="button"
              onClick={() => setYear((value) => value - 1)}
              aria-label="Previous year"
              className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--rpg-muted)] transition-colors hover:bg-white/5 hover:text-[var(--rpg-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="min-w-12 text-center font-mono-tabular text-xs font-semibold text-[var(--rpg-text)]">
              {year}
            </span>
            <button
              type="button"
              onClick={() => setYear((value) => Math.min(currentYear, value + 1))}
              aria-label="Next year"
              disabled={year >= currentYear}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--rpg-muted)] transition-colors hover:bg-white/5 hover:text-[var(--rpg-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Category Filters */}
      <div
        className="mb-4 flex flex-wrap gap-1.5"
        role="group"
        aria-label="Filter activity by attribute"
      >
        {FILTERS.map((key) => {
          const active = filter === key;
          const accent = key === "all" ? "var(--rpg-gold)" : STAT_COLORS[key];

          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={active}
              className="flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
              style={
                active
                  ? {
                      borderColor: accent,
                      background: `color-mix(in srgb, ${accent} 14%, transparent)`,
                      color: accent,
                    }
                  : {
                      borderColor: "var(--rpg-border-muted)",
                      background: "color-mix(in srgb, var(--rpg-inset) 80%, transparent)",
                      color: "var(--rpg-muted)",
                    }
              }
            >
              {key === "all" ? (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ background: "var(--rpg-gold)" }}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-sm"
                  style={{ background: STAT_COLORS[key] }}
                />
              )}
              <span>{key === "all" ? "All activity" : STAT_LABELS[key]}</span>
            </button>
          );
        })}
      </div>

      {/* Calendar Heatmap */}
      {loading ? (
        <div className="flex h-36 items-center justify-center gap-2 text-xs text-[var(--rpg-muted)]">
          <LoaderCircle size={15} className="animate-spin text-[var(--rpg-gold)]" />
          Loading your year...
        </div>
      ) : error ? (
        <p className="py-8 text-center text-xs text-[var(--status-danger)]">{error}</p>
      ) : (
        <>
          <div ref={scrollContainerRef} className="overflow-x-auto pb-2">
            <div className="flex min-w-[780px] gap-3">
              <div className="mt-6 grid h-fit shrink-0 grid-rows-7 gap-[3px] text-[9px] text-[var(--rpg-dim)]">
                <span>Mon</span>
                <span />
                <span>Wed</span>
                <span />
                <span>Fri</span>
                <span />
                <span>Sun</span>
              </div>

              <div style={{ minWidth: `${Math.max(740, gridWidth)}px` }}>
                <div
                  className="mb-2 grid"
                  style={{
                    gridTemplateColumns: `repeat(${calendar.weekCount}, ${TILE}px)`,
                    gap: GAP,
                  }}
                >
                  {Array.from({ length: calendar.weekCount }, (_, week) => {
                    const label = calendar.monthLabels.find((item) => item.week === week)?.label;
                    return (
                      <div key={week} className="h-4 whitespace-nowrap text-[9px] text-[var(--rpg-dim)]">
                        {label ?? ""}
                      </div>
                    );
                  })}
                </div>

                <div
                  className="grid"
                  style={{
                    gridTemplateColumns: `repeat(${calendar.weekCount}, ${TILE}px)`,
                    gridTemplateRows: `repeat(7, ${TILE}px)`,
                    gridAutoFlow: "column",
                    gap: GAP,
                  }}
                >
                  {calendar.cells.map((cell) => {
                    const day = dayMap.get(cell.date);
                    const xp = day ? selectedXp(day, filter) : 0;
                    const background = day
                      ? activityTileBackground(
                          day.byStat,
                          day.presence,
                          filter,
                          JOURNEY_STAT_ORDER,
                          STAT_COLORS,
                        )
                      : "#202631";
                    const opacity =
                      xp > 0
                        ? 0.52 + Math.min(0.48, xp / 180)
                        : day?.presence
                          ? 0.9
                          : 0.68;
                    const selectedTile = cell.inYear && selectedDate === cell.date;

                    return (
                      <button
                        key={cell.date}
                        type="button"
                        disabled={!cell.inYear}
                        tabIndex={cell.inYear ? 0 : -1}
                        aria-hidden={!cell.inYear}
                        onClick={() => setSelectedDate(cell.date)}
                        title={
                          cell.inYear
                            ? `${formatDay(cell.date)} · ${xp} XP${
                                day?.presence && !day.xp ? " · Logged in" : ""
                              }`
                            : undefined
                        }
                        aria-label={
                          cell.inYear
                            ? `${formatDay(cell.date)}, ${xp} XP${
                                day?.presence ? ", presence logged" : ""
                              }`
                            : undefined
                        }
                        aria-pressed={selectedTile}
                        className={`rounded-[3px] border transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--rpg-gold)] ${
                          selectedTile
                            ? "border-[var(--rpg-gold)] ring-1 ring-[var(--rpg-gold)]"
                            : "border-white/[0.06]"
                        } ${cell.inYear ? "cursor-pointer" : "pointer-events-none cursor-default opacity-0"}`}
                        style={{ background, opacity: cell.inYear ? opacity : 0 }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Legend & Year Totals */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rpg-border-muted)] pt-3">
            <div className="flex flex-wrap gap-x-3 gap-y-1.5">
              <span className="flex items-center gap-1.5 text-[10px] text-[var(--rpg-muted)]">
                <i className="h-2.5 w-2.5 rounded-[2px] border border-white/15 bg-[#202631]" />
                No activity
              </span>
              <span className="flex items-center gap-1.5 text-[10px] text-[var(--rpg-muted)]">
                <i className="h-2.5 w-2.5 rounded-[2px] border border-white/15 bg-[#343b48]" />
                Login only
              </span>
              {JOURNEY_STAT_ORDER.map((key) => (
                <span
                  key={key}
                  className="flex items-center gap-1.5 text-[10px] text-[var(--rpg-muted)]"
                >
                  <i
                    className="h-2.5 w-2.5 rounded-[2px]"
                    style={{ background: STAT_COLORS[key] }}
                  />
                  {STAT_LABELS[key]}
                </span>
              ))}
            </div>
            <span className="font-mono-tabular text-[11px] text-[var(--rpg-muted)]">
              {trackedDays} tracked days · {activityDays} action days ·{" "}
              {filteredXp.toLocaleString()} XP
            </span>
          </div>
        </>
      )}

      {/* Selected Day Summary */}
      {selected && !loading && !error && (
        <div className="mt-4 grid gap-3 border-t border-[var(--rpg-border-muted)] pt-4 md:grid-cols-[minmax(0,1fr)_240px]">
          <div>
            <p className="text-[10px] font-bold tracking-[0.16em] uppercase text-[var(--rpg-gold)]">
              Selected day
            </p>
            <h3 className="mt-1 font-display text-sm font-bold text-[var(--rpg-text)]">
              {formatDay(selected.date)}
            </h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--rpg-muted)]">
              <Activity size={13} />
              {selected.events} recorded XP {selected.events === 1 ? "event" : "events"} ·{" "}
              {selected.xp.toLocaleString()} XP earned
            </p>
          </div>

          <div className="flex flex-wrap items-start gap-2 md:justify-end">
            {JOURNEY_STAT_ORDER.filter((key) => selected.byStat[key] > 0).map((key) => (
              <span
                key={key}
                className="flex items-center gap-1.5 rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-2.5 py-1 text-[11px] font-medium"
                style={{ color: STAT_COLORS[key] }}
              >
                <PixelIcon name={STAT_PIXEL_ICON[key]} size={12} />
                {STAT_LABELS[key]} +{selected.byStat[key]} XP
              </span>
            ))}

            {selected.presence && selected.xp === 0 && (
              <span className="flex items-center gap-1.5 rounded-md border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-2.5 py-1 text-[11px] text-[var(--rpg-muted)]">
                <Flame size={12} className="text-[var(--rpg-gold)]" />
                Presence logged
              </span>
            )}

            {selected.xp === 0 && !selected.presence && (
              <span className="text-[11px] text-[var(--rpg-dim)]">
                No activity recorded on this day.
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
