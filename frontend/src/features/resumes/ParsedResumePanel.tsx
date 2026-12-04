import { useState } from "react";
import WorkspaceDialog from "../../components/WorkspaceDialog";
import type { ParsedDataSelection, ParsedResumeData, Resume } from "./types";

interface Props {
  resume: Resume;
  data: ParsedResumeData | null;
  loading: boolean;
  error: string;
  onClose: () => void;
  onRefresh: () => void;
  onRetry: () => void;
  onApply: (selection: ParsedDataSelection) => Promise<void>;
}

export default function ParsedResumePanel({ resume, data, loading, error, onClose, onRefresh, onRetry, onApply }: Props) {
  const [selection, setSelection] = useState<ParsedDataSelection>({ apply_skills: false, apply_experience: false, apply_current_job: false });
  const [applying, setApplying] = useState(false);
  const current = data?.employment_history.find((item) => item.is_current);
  async function apply() { setApplying(true); try { await onApply(selection); } finally { setApplying(false); } }
  return (
    <WorkspaceDialog title="Review parsed resume" wide busy={applying} onClose={onClose}>
      <p className="ws-muted mt-2 wrap-anywhere text-sm">{resume.title}</p>
      <p className="ws-muted mt-1 text-sm">Select which fields to apply to your profile.</p>
      {loading && <p role="status" className="ws-muted mt-4 text-sm">Loading parsed data...</p>}
      {error && <div role="alert" className="ws-alert mt-4 wrap-anywhere">{error}<button onClick={onRefresh} className="ws-link ml-3 min-h-10">Try again</button></div>}
      {data && <div className="mt-4 space-y-4 wrap-anywhere">
        <div className="ws-card flex flex-wrap items-center justify-between gap-2 p-3"><span className="capitalize">Status: {data.status}</span>{(data.status === "pending" || data.status === "processing") && <button onClick={onRefresh} className="ws-link min-h-10 text-sm">Refresh results</button>}{data.status === "failed" && <button onClick={onRetry} className="ws-link min-h-10 text-sm">Try parsing again</button>}</div>
        {data.parsing_error && <p className="ws-alert">{data.parsing_error}</p>}
        {data.status === "completed" && <>
          <section><h3 className="font-semibold">Skills</h3><div className="mt-2 flex flex-wrap gap-2">{data.skills.length ? data.skills.map((skill) => <span key={skill} className="ws-badge max-w-full wrap-anywhere">{skill}</span>) : <span className="text-sm ws-muted">None confidently detected.</span>}</div></section>
          <section><h3 className="font-semibold">Employment</h3><div className="mt-2 space-y-2">{data.employment_history.length ? data.employment_history.map((item, index) => <div key={`${item.title}-${index}`} className="ws-card p-3 text-sm"><strong>{item.title || "Role not identified"}</strong>{item.company && ` · ${item.company}`}<p className="ws-muted">{item.date_range}</p></div>) : <p className="text-sm ws-muted">None confidently detected.</p>}</div></section>
          {(["education", "projects", "certifications"] as const).map((section) => <section key={section}><h3 className="capitalize font-semibold">{section}</h3><ul className="mt-2 space-y-1 text-sm ws-muted">{data[section].length ? data[section].map((item, index) => <li key={index}>{item.summary ?? item.name}</li>) : <li className="ws-muted">None confidently detected.</li>}</ul></section>)}
          <section className="ws-card p-4"><h3 className="font-semibold">Apply selected data to profile</h3><div className="mt-3 space-y-3 text-sm">
            <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 shrink-0 accent-[var(--ws-accent)]" checked={selection.apply_skills} disabled={!data.skills.length} onChange={(e) => setSelection({ ...selection, apply_skills: e.target.checked })} />Skills ({data.skills.length})</label>
            <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 shrink-0 accent-[var(--ws-accent)]" checked={selection.apply_experience} disabled={data.estimated_experience_months === null} onChange={(e) => setSelection({ ...selection, apply_experience: e.target.checked })} />Estimated experience ({data.estimated_experience_years ?? "not detected"} years)</label>
            <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 shrink-0 accent-[var(--ws-accent)]" checked={selection.apply_current_job} disabled={!current} onChange={(e) => setSelection({ ...selection, apply_current_job: e.target.checked })} />Current role {current ? `(${current.title}${current.company ? ` at ${current.company}` : ""})` : "(not detected)"}</label>
          </div><button disabled={applying || !Object.values(selection).some(Boolean)} onClick={() => void apply()} className="ws-button ws-button-primary mt-4">{applying ? "Applying..." : "Apply selected fields"}</button></section>
        </>}
      </div>}
    </WorkspaceDialog>
  );
}
