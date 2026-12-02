"use client";

import { useState, type FormEvent } from "react";
import type { Commitment } from "@/lib/types";

function localDeadline(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CommitmentEditor({ item, busy, onSave, onCancel }: {
  item: Commitment;
  busy: boolean;
  onSave: (id: string, title: string, dueAt: string | null) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [deadline, setDeadline] = useState(() => localDeadline(item.dueAt));
  const [saving, setSaving] = useState(false);
  const disabled = busy || saving;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled || !title.trim()) return;
    const date = deadline ? new Date(deadline) : null;
    if (date && Number.isNaN(date.getTime())) return;
    // Preserve the exact saved instant when only the title changes.
    const dueAt = deadline === localDeadline(item.dueAt) ? item.dueAt : date?.toISOString() ?? null;
    setSaving(true);
    try {
      if (await onSave(item.id, title.trim(), dueAt)) onCancel();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="stack-form commitment-editor" onSubmit={(event) => void submit(event)}>
      <label className="field">
        <span>Commitment</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required autoFocus disabled={disabled} />
      </label>
      <label className="field">
        <span>Deadline (optional)</span>
        <input type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} disabled={disabled} />
      </label>
      <div className="commitment-edit-actions">
        <button type="submit" className="primary compact" disabled={disabled || !title.trim()}>{saving ? "Saving…" : "Save"}</button>
        <button type="button" className="ghost-btn" disabled={disabled} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
