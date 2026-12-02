"use client";

import { useState } from "react";
import { CommitmentEditor } from "@/components/commitment-editor";
import { statusLabel } from "@/lib/prompts";
import type { Commitment } from "@/lib/types";
import { useHold } from "@/components/hold-provider";

export function TodayScreen() {
  const hold = useHold();
  const [editingId, setEditingId] = useState<string | null>(null);
  if (!hold.hydrated) return <div className="boot">Hold</div>;

  const completed = hold.commitments.filter((item) => item.done);
  function renderCommitments(items: Commitment[]) {
    return (
      <ul className="commitment-list">
        {items.map((item, index) => editingId === item.id ? (
          <li key={item.id}>
            <CommitmentEditor item={item} busy={hold.commitmentsLoading || hold.commitmentsSaving}
              onSave={hold.editCommitment} onCancel={() => setEditingId(null)} />
          </li>
        ) : (
          <li key={item.id} className={item.done ? "done" : ""}>
            <button type="button" className="check" disabled={hold.commitmentsLoading || hold.commitmentsSaving} onClick={() => hold.toggleDone(item.id)} aria-label="Toggle done">
              <span />
            </button>
            <div className="title">
              <span>{item.title}</span>
              <small className="commitment-deadline">Added {item.day}</small>
              {item.dueAt ? <small className="commitment-deadline">Due {new Date(item.dueAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</small> : null}
            </div>
            {!item.done ? (
              <div className="priority-controls" aria-label={`Priority for ${item.title}`}>
                <button type="button" className="ghost" aria-label={`Move ${item.title} up`} title="Higher priority"
                  disabled={index === 0 || hold.commitmentsLoading || hold.commitmentsSaving}
                  onClick={() => hold.movePriority(item.id, -1)}>↑</button>
                <button type="button" className="ghost" aria-label={`Move ${item.title} down`} title="Lower priority"
                  disabled={index === items.length - 1 || hold.commitmentsLoading || hold.commitmentsSaving}
                  onClick={() => hold.movePriority(item.id, 1)}>↓</button>
              </div>
            ) : null}
            <div className="commitment-row-actions">
            <button type="button" className="ghost commitment-icon-btn" aria-label={`Edit ${item.title}`} title="Edit" disabled={hold.commitmentsLoading || hold.commitmentsSaving || editingId !== null} onClick={() => setEditingId(item.id)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="m16 3 5 5L8 21H3v-5L16 3Z" />
                <path d="m13 6 5 5" />
              </svg>
            </button>
            <button type="button" className="ghost commitment-icon-btn" aria-label={`Remove ${item.title}`} title="Remove" disabled={hold.commitmentsLoading || hold.commitmentsSaving} onClick={() => hold.removeCommitment(item.id)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
              </svg>
            </button>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className="screen" aria-label="Today">
      <header className="screen-head">
        <p className="eyebrow">Today</p>
        <h1 className="screen-title">What are you holding?</h1>
      </header>

      {hold.commitmentsLoading ? <p className="empty" role="status">Loading commitments…</p> : null}
      {hold.commitmentsSaving ? <p className="empty" role="status">Saving…</p> : null}
      {hold.commitmentsError ? (
        <div role="alert">
          <p className="error">{hold.commitmentsError}</p>
          <button type="button" className="text-link" disabled={hold.commitmentsSaving} onClick={hold.retryCommitments}>Reload commitments</button>
        </div>
      ) : null}
      {hold.openCommitments.length > 1 ? <p className="empty">Highest priority first. Use the arrows to reorder.</p> : null}
      {renderCommitments(hold.openCommitments)}
      {completed.length ? (
        <details className="history-block">
          <summary>Completed commitments ({completed.length})</summary>
          {renderCommitments(completed)}
        </details>
      ) : null}

      {!hold.commitmentsLoading && !hold.commitmentsError && hold.openCommitments.length === 0 ? <p className="empty">No unfinished commitments. Add an outcome below.</p> : null}

        <form className="stack-form" onSubmit={(event) => void hold.addCommitment(event)}>
          <input
            disabled={hold.commitmentsLoading || hold.commitmentsSaving || Boolean(hold.commitmentsError)}
            value={hold.draft}
            onChange={(event) => hold.setDraft(event.target.value)}
            aria-label="Commitment"
            placeholder="Write one clear outcome"
            maxLength={120}
          />
          <label className="field">
            <span>Deadline (optional)</span>
            <input
              type="datetime-local"
              value={hold.deadlineDraft}
              onChange={(event) => hold.setDeadlineDraft(event.target.value)}
              disabled={hold.commitmentsLoading || hold.commitmentsSaving || Boolean(hold.commitmentsError)}
            />
          </label>
          <button type="submit" className="primary compact add-btn" disabled={hold.commitmentsLoading || hold.commitmentsSaving || Boolean(hold.commitmentsError) || !hold.draft.trim()}>
            Add
          </button>
        </form>

      <div className="history-block">
        <p className="eyebrow">Recent honesty</p>
        {hold.checkIns.length === 0 ? (
          <p className="empty">No check-ins yet.</p>
        ) : (
          <ul className="history">
            {hold.checkIns.slice(0, 6).map((item) => (
              <li key={item.id}>
                <span className={`tag ${item.status}`}>{statusLabel(item.status)}</span>
                <span>
                  {new Date(item.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  {item.note ? ` · ${item.note}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
