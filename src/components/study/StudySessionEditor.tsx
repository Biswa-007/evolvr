"use client";

import { useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { useEvolvrStore } from "@/lib/store";

const inputClass =
  "w-full bg-[var(--rpg-inset)] border border-[var(--rpg-border-muted)] rounded-lg px-3 py-2 text-sm text-rpg-text placeholder:text-rpg-dim focus:outline-none focus:border-rpg-gold/60 transition-colors";

export function StudySessionEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const addStudySession = useEvolvrStore((s) => s.addStudySession);
  const [subject, setSubject] = useState("");
  const [duration, setDuration] = useState(30);
  const [topics, setTopics] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const requestIdRef = useRef<string | null>(null);

  function reset() {
    setSubject("");
    setDuration(30);
    setTopics("");
    setNotes("");
    setError(null);
    setSaving(false);
    requestIdRef.current = null;
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function handleSubmit() {
    if (saving) return;
    if (!subject.trim()) {
      setError("Give the session a subject before saving.");
      return;
    }

    if (!requestIdRef.current) {
      requestIdRef.current = crypto.randomUUID();
    }

    setSaving(true);
    setError(null);
    try {
      await addStudySession({
        subject: subject.trim(),
        durationMinutes: duration,
        topics: topics
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        notes: notes.trim() || undefined,
        requestId: requestIdRef.current,
      });
      handleClose();
    } catch (err) {
      setSaving(false);
      setError(err instanceof Error ? err.message : "Couldn't save that session — try again.");
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Log a study session">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="text-xs text-rpg-muted mb-1 block">Subject</label>
            <input
              className={inputClass}
              placeholder="e.g. Data Structures"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-rpg-muted mb-1 block">Duration (min)</label>
            <input
              type="number"
              min={0}
              className={inputClass}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value) || 0)}
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-rpg-muted mb-1 block">Topics covered (comma separated)</label>
          <input
            className={inputClass}
            placeholder="Binary trees, Heaps"
            value={topics}
            onChange={(e) => setTopics(e.target.value)}
          />
        </div>

        <div>
          <label className="text-xs text-rpg-muted mb-1 block">Notes (optional)</label>
          <textarea
            className={inputClass + " min-h-20 resize-none"}
            placeholder="Anything worth remembering..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error && <p role="alert" className="text-xs text-status-danger">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium text-rpg-muted hover:text-rpg-text transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmit}
            className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium bg-rpg-gold/15 text-[var(--rpg-gold-light)] border border-rpg-gold/50 hover:bg-rpg-gold/25 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {saving ? "Saving..." : "Save session"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
