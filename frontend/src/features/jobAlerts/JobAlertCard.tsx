import { alertCriteria, formatDate } from "./format";
import type { JobAlert } from "./types";

interface JobAlertCardProps {
  alert: JobAlert;
  busy: boolean;
  onEdit: (alert: JobAlert) => void;
  onToggle: (alert: JobAlert) => void;
  onDelete: (alert: JobAlert) => void;
}

export default function JobAlertCard({ alert, busy, onEdit, onToggle, onDelete }: JobAlertCardProps) {
  const criteria = alertCriteria(alert);
  return (
    <article className="ws-card flex flex-col p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="ws-heading min-w-0 wrap-anywhere">{alert.name}</h2>
        <span className="ws-badge" data-tone={alert.is_active ? "success" : "neutral"}>{alert.is_active ? "Active" : "Inactive"}</span>
      </header>
      <div className="mt-3">
        <h3 className="text-sm font-semibold">Matching criteria</h3>
        {criteria.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2">
            {criteria.map((criterion, index) => <li key={index} className="ws-badge max-w-full wrap-anywhere" data-tone="neutral">{criterion}</li>)}
          </ul>
        )}
        <p className="ws-muted mt-2 wrap-anywhere text-sm">
          <strong className="font-semibold">Skills</strong> · {alert.skills.length ? alert.skills.join(", ") : "Any skills"}
        </p>
      </div>
      <p className="ws-muted mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <span>Created <time dateTime={alert.created_at}>{formatDate(alert.created_at)}</time></span>
        <span>Updated <time dateTime={alert.updated_at}>{formatDate(alert.updated_at)}</time></span>
        {alert.last_checked_at && <span>Last checked <time dateTime={alert.last_checked_at}>{formatDate(alert.last_checked_at)}</time></span>}
      </p>
      <div className="mt-auto pt-4">
        <footer className="ws-divider flex flex-wrap gap-2 border-t pt-3">
          <button type="button" disabled={busy} onClick={() => onToggle(alert)} className="ws-button">{busy ? "Updating…" : alert.is_active ? "Deactivate" : "Activate"}</button>
          <button type="button" disabled={busy} onClick={() => onEdit(alert)} className="ws-button">Edit</button>
          <button type="button" disabled={busy} onClick={() => onDelete(alert)} className="ws-button ws-button-danger">Delete</button>
        </footer>
      </div>
    </article>
  );
}
