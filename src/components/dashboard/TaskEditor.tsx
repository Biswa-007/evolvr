"use client";

import { useState, type FormEvent } from "react";
import { Modal } from "@/components/ui/Modal";
import { PixelIcon, STAT_PIXEL_ICON } from "@/components/ui/PixelIcon";
import { useEvolvrStore } from "@/lib/store";
import type { Difficulty, StatType, TaskType } from "@/lib/types";
import { STAT_COLORS, STAT_LABELS, XP_REWARDS } from "@/lib/xp-engine";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full min-h-[44px] rounded-lg border border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] px-3 py-2 text-sm text-[var(--rpg-text)] placeholder:text-[var(--rpg-dim)] transition-colors focus:border-[var(--rpg-gold)]/60 focus:outline-none";

const TYPE_OPTIONS: { value: TaskType; label: string; hint: string }[] = [
  { value: "habit", label: "Daily Habit", hint: "Recurring daily, builds a streak" },
  { value: "quest", label: "One-Time Quest", hint: "Completed once, permanently cleared" },
];

const DIFFICULTY_OPTIONS: { value: Difficulty; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
  { value: "major", label: "Major" },
];

const STAT_OPTIONS: StatType[] = ["strength", "discipline", "endurance", "physique", "recovery"];

export function TaskEditor({
  open,
  onClose,
  defaultType = "habit",
}: {
  open: boolean;
  onClose: () => void;
  defaultType?: TaskType;
}) {
  const createNewTask = useEvolvrStore((s) => s.createNewTask);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<TaskType>(defaultType);
  const [difficulty, setDifficulty] = useState<Difficulty>("small");
  const [statType, setStatType] = useState<StatType>("discipline");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function reset() {
    setTitle("");
    setType(defaultType);
    setDifficulty("small");
    setStatType("discipline");
    setError(null);
    setSaving(false);
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (!title.trim()) {
      setError('Give it a name first — e.g. "Drink 5L water".');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await createNewTask({ title: title.trim(), type, difficulty, statType });
      handleClose();
    } catch {
      setSaving(false);
      setError("Couldn't save that — try again.");
    }
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={type === "habit" ? "New daily habit" : "New one-time quest"}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label
            htmlFor="task-title-input"
            className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]"
          >
            What do you want to track?
          </label>
          <input
            id="task-title-input"
            className={inputClass}
            placeholder='e.g. "Drink 5L water" or "Read 20 pages"'
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]">Type</span>
          <div className="grid grid-cols-2 gap-2">
            {TYPE_OPTIONS.map((opt) => {
              const active = type === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setType(opt.value)}
                  aria-pressed={active}
                  className={cn(
                    "min-h-[44px] rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                    active
                      ? "border-[var(--rpg-gold)]/55 bg-[var(--rpg-gold)]/12"
                      : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] hover:border-[var(--rpg-border)]"
                  )}
                >
                  <p
                    className={cn(
                      "text-sm font-semibold",
                      active ? "text-[var(--rpg-gold)]" : "text-[var(--rpg-text)]"
                    )}
                  >
                    {opt.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--rpg-dim)]">{opt.hint}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]">
            Difficulty
          </span>
          <div className="grid grid-cols-4 gap-2">
            {DIFFICULTY_OPTIONS.map((opt) => {
              const active = difficulty === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDifficulty(opt.value)}
                  aria-pressed={active}
                  className={cn(
                    "min-h-[44px] rounded-lg border px-2 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]",
                    active
                      ? "border-[var(--rpg-gold)]/55 bg-[var(--rpg-gold)]/12"
                      : "border-[var(--rpg-border-muted)] bg-[var(--rpg-inset)] hover:border-[var(--rpg-border)]"
                  )}
                >
                  <p
                    className={cn(
                      "text-xs font-semibold",
                      active ? "text-[var(--rpg-gold)]" : "text-[var(--rpg-text)]"
                    )}
                  >
                    {opt.label}
                  </p>
                  <p className="font-mono-tabular mt-0.5 text-[10px] text-[var(--rpg-dim)]">
                    +{XP_REWARDS[opt.value]} XP
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--rpg-muted)]">
            Which stat does this build?
          </span>
          <div className="flex flex-wrap gap-2">
            {STAT_OPTIONS.map((s) => {
              const active = statType === s;
              const statColor = STAT_COLORS[s];
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatType(s)}
                  aria-pressed={active}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)]"
                  style={
                    active
                      ? {
                          borderColor: statColor,
                          background: `color-mix(in srgb, ${statColor} 16%, transparent)`,
                          color: statColor,
                        }
                      : {
                          borderColor: "var(--rpg-border-muted)",
                          background: "var(--rpg-inset)",
                          color: "var(--rpg-muted)",
                        }
                  }
                >
                  <PixelIcon name={STAT_PIXEL_ICON[s]} size={15} />
                  {STAT_LABELS[s]}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-[var(--status-danger)]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium text-[var(--rpg-muted)] transition-colors hover:text-[var(--rpg-text)] focus-visible:outline-2 focus-visible:outline-[var(--rpg-gold)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] rounded-lg border border-[var(--rpg-gold)]/50 bg-[var(--rpg-gold)] px-4 py-2 text-sm font-bold text-[var(--rpg-bg-deep)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rpg-gold)] disabled:opacity-50"
          >
            {saving ? "Saving..." : type === "habit" ? "Add habit" : "Add quest"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
