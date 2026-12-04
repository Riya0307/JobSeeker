import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import axios from "axios";
import { parsingUnavailable, type ParsingRequestError } from "./parsingState";
import { getApiError } from "../auth/formUtils";
import { EmptyState, RowsSkeleton, SectionError } from "../../components/dashboard/DashboardStates";
import WorkspaceDialog from "../../components/WorkspaceDialog";
import * as resumesApi from "./api";
import ParsedResumePanel from "./ParsedResumePanel";
import type { ParsedDataSelection, ParsedResumeData, Resume } from "./types";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
}

export default function ResumesPage() {
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [viewing, setViewing] = useState<Resume | null>(null);
  const [editing, setEditing] = useState<Resume | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Resume | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [primaryBusy, setPrimaryBusy] = useState<number | null>(null);
  const [parsingBusy, setParsingBusy] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState<Resume | null>(null);
  const [parsed, setParsed] = useState<ParsedResumeData | null>(null);
  const [parsedLoading, setParsedLoading] = useState(false);
  const [parsedError, setParsedError] = useState<ParsingRequestError | null>(null);
  const parseInFlight = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setResumes(await resumesApi.listResumes()); setError(""); }
    catch (reason) { setError(getApiError(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  function validateFile(selected: File | null) {
    if (!selected) return "Select a PDF file.";
    if (!selected.name.toLowerCase().endsWith(".pdf") || (selected.type && selected.type !== "application/pdf")) return "File must be a PDF.";
    if (selected.size > MAX_FILE_SIZE) return "File size must not exceed 5 MB.";
    if (!selected.size) return "The selected file is empty.";
    return "";
  }

  async function submitUpload(event: FormEvent) {
    event.preventDefault();
    const validation = validateFile(file);
    if (!title.trim()) { setUploadError("Resume title is required."); return; }
    if (validation) { setUploadError(validation); return; }
    setUploading(true); setUploadError("");
    try {
      const created = await resumesApi.uploadResume({ title: title.trim(), file: file! });
      setResumes((current) => [created, ...current]); setUploadOpen(false); setTitle(""); setFile(null);
      setSuccess("Resume uploaded successfully."); setError("");
    } catch (reason) { setUploadError(getApiError(reason)); }
    finally { setUploading(false); }
  }

  async function makePrimary(resume: Resume) {
    setPrimaryBusy(resume.id); setError(""); setSuccess("");
    try {
      const updated = await resumesApi.setPrimaryResume(resume.id);
      setResumes((current) => current.map((item) => item.id === updated.id ? updated : { ...item, is_primary: false }));
      setSuccess(`${updated.title} is now your primary resume.`);
    } catch (reason) { setError(getApiError(reason)); }
    finally { setPrimaryBusy(null); }
  }

  async function saveTitle(event: FormEvent) {
    event.preventDefault(); if (!editing || !editTitle.trim()) return;
    setSaving(true); setError("");
    try {
      const updated = await resumesApi.updateResumeTitle(editing.id, editTitle.trim());
      setResumes((current) => current.map((item) => item.id === updated.id ? updated : item));
      setEditing(null); setSuccess("Resume title updated successfully.");
    } catch (reason) { setError(getApiError(reason)); }
    finally { setSaving(false); }
  }

  async function confirmDelete() {
    if (!deleting) return; setDeleteBusy(true); setError("");
    try {
      await resumesApi.deleteResume(deleting.id);
      setDeleting(null); await load(); setSuccess("Resume deleted successfully.");
    } catch (reason) { setError(getApiError(reason)); }
    finally { setDeleteBusy(false); }
  }

  async function fetchParsing(resume: Resume, action: "parse" | "refresh") {
    if (parseInFlight.current) return;
    parseInFlight.current = true;
    if (reviewing?.id !== resume.id) setParsed(null);
    setReviewing(resume);
    setParsedLoading(true);
    setParsedError(null);
    if (action === "parse") setParsingBusy(resume.id);
    try {
      const result = action === "parse" ? await resumesApi.parseResume(resume.id) : await resumesApi.getParsedResume(resume.id);
      setParsed(result);
      setResumes((items) => items.map((item) => item.id === resume.id ? { ...item, parsing_status: result.status } : item));
    } catch (reason) {
      setParsedError(axios.isAxiosError(reason) && reason.response?.status === 503
        ? parsingUnavailable(action)
        : { message: getApiError(reason), retry: action });
    } finally {
      parseInFlight.current = false;
      setParsedLoading(false);
      setParsingBusy(null);
    }
  }

  async function applyParsed(selection: ParsedDataSelection) {
    if (!reviewing) return;
    try { await resumesApi.applyParsedResume(reviewing.id, selection); setSuccess("Selected resume data was applied to your profile."); }
    catch (reason) { setParsedError({ message: getApiError(reason), retry: "refresh" }); }
  }

  function openUpload() {
    setTitle(""); setFile(null); setUploadError(""); setUploadOpen(true);
  }

  return (
    <main className="ws-page">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="ws-title">Resumes</h1>
          <p className="ws-muted mt-2 text-sm">Manage the resumes you use for applications. Upload PDFs up to 5 MB.</p>
        </div>
        <button type="button" onClick={openUpload} className="ws-button ws-button-primary">Upload resume</button>
      </header>
      {success && <p role="status" className="ws-notice mt-4 wrap-anywhere">{success}</p>}
      {error && !editing && !deleting && <div className="mt-4"><SectionError message={error} onRetry={() => void load()} /></div>}
      <section className="mt-5" aria-label="Uploaded resumes">
        {loading ? <div className="ws-card px-4"><RowsSkeleton label="Loading resumes" /></div> :
          resumes.length ? (
            <div className="grid gap-3 xl:grid-cols-2">{resumes.map((resume) => (
              <article key={resume.id} className="ws-card flex min-w-0 flex-col p-4 sm:p-5">
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="ws-heading min-w-0 wrap-anywhere">{resume.title}</h2>
                  {resume.is_primary && <span className="ws-badge">Primary resume</span>}
                </header>
                <p className="ws-muted mt-2 wrap-anywhere text-sm">{resume.file_name}</p>
                <p className="ws-muted mt-1 text-xs">{resume.file_type === "application/pdf" ? "PDF" : resume.file_type} · {formatSize(resume.file_size)}</p>
                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs">
                  <div><dt className="ws-muted">Uploaded</dt><dd><time dateTime={resume.created_at}>{formatDate(resume.created_at)}</time></dd></div>
                  <div><dt className="ws-muted">Updated</dt><dd><time dateTime={resume.updated_at}>{formatDate(resume.updated_at)}</time></dd></div>
                  <div><dt className="ws-muted">Parsing</dt><dd className="capitalize">{resume.parsing_status === "failed" ? "Needs attention" : resume.parsing_status ?? "Not requested"}</dd></div>
                </dl>
                <div className="mt-auto pt-4">
                  <div className="ws-divider flex flex-wrap gap-2 border-t pt-3">
                    <button type="button" onClick={() => setViewing(resume)} className="ws-button">View details</button>
                    {resume.parsing_status ? (
                      <button type="button" onClick={() => void fetchParsing(resume, "refresh")} className="ws-button">Review parsed data</button>
                    ) : (
                      <button type="button" disabled={parsingBusy !== null} onClick={() => void fetchParsing(resume, "parse")} className="ws-button">
                        {parsingBusy === resume.id ? "Requesting…" : "Parse resume"}
                      </button>
                    )}
                    <button type="button" onClick={() => { setError(""); setEditing(resume); setEditTitle(resume.title); }} className="ws-button">Edit title</button>
                    {!resume.is_primary && (
                      <button type="button" disabled={primaryBusy !== null} onClick={() => void makePrimary(resume)} className="ws-button ws-button-primary">
                        {primaryBusy === resume.id ? "Updating…" : "Set as primary"}
                      </button>
                    )}
                    <button type="button" onClick={() => { setError(""); setDeleting(resume); }} className="ws-button ws-button-danger">Delete</button>
                  </div>
                </div>
              </article>
            ))}</div>
          ) : !error && <EmptyState title="No resumes yet"><button type="button" className="ws-link min-h-10" onClick={openUpload}>Upload your first resume</button></EmptyState>}
      </section>

      {uploadOpen && (
        <WorkspaceDialog title="Upload resume" busy={uploading} onClose={() => setUploadOpen(false)}>
          <form onSubmit={submitUpload} className="mt-4 grid gap-3">
            <label className="min-w-0 text-sm font-semibold">Resume title
              <input autoFocus required disabled={uploading} className="ws-control mt-1" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="min-w-0 text-sm font-semibold">PDF file
              <input type="file" required disabled={uploading} accept=".pdf,application/pdf" aria-describedby="resume-upload-help"
                className="ws-control mt-1 block min-w-0 truncate text-sm file:mr-2 file:font-semibold"
                onChange={(e) => { const selected = e.target.files?.[0] ?? null; setFile(selected); setUploadError(validateFile(selected)); }} />
            </label>
            <p id="resume-upload-help" className="ws-muted text-xs">PDF only, up to 5 MB.</p>
            {uploadError && <p role="alert" className="ws-alert wrap-anywhere">{uploadError}</p>}
            {uploading && <div role="status" className="ws-muted text-sm">Uploading resume…<progress aria-label="Upload in progress" className="mt-1 block w-full accent-[var(--ws-accent)]" /></div>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={uploading} onClick={() => setUploadOpen(false)} className="ws-button">Cancel</button>
              <button type="submit" disabled={uploading} className="ws-button ws-button-primary">Upload</button>
            </div>
          </form>
        </WorkspaceDialog>
      )}
      {viewing && (
        <WorkspaceDialog title={viewing.title} onClose={() => setViewing(null)}>
          <dl className="mt-4 grid gap-3 text-sm">
            <div><dt className="ws-muted">Filename</dt><dd className="wrap-anywhere">{viewing.file_name}</dd></div>
            <div><dt className="ws-muted">File</dt><dd>PDF · {formatSize(viewing.file_size)}</dd></div>
            <div><dt className="ws-muted">Last updated</dt><dd><time dateTime={viewing.updated_at}>{formatDate(viewing.updated_at)}</time></dd></div>
          </dl>
        </WorkspaceDialog>
      )}
      {editing && (
        <WorkspaceDialog title="Edit resume title" busy={saving} onClose={() => setEditing(null)}>
          <form onSubmit={saveTitle} className="mt-4 grid gap-3">
            <label className="text-sm font-semibold">Resume title
              <input autoFocus required disabled={saving} className="ws-control mt-1" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </label>
            {error && <p role="alert" className="ws-alert wrap-anywhere">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => setEditing(null)} className="ws-button">Cancel</button>
              <button type="submit" disabled={saving} className="ws-button ws-button-primary">{saving ? "Saving…" : "Save"}</button>
            </div>
          </form>
        </WorkspaceDialog>
      )}
      {deleting && (
        <WorkspaceDialog title="Delete this resume?" busy={deleteBusy} onClose={() => setDeleting(null)}>
          <p className="ws-muted mt-3 wrap-anywhere text-sm">Delete {deleting.title}? This action cannot be undone.</p>
          {error && <p role="alert" className="ws-alert mt-3 wrap-anywhere">{error}</p>}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" autoFocus disabled={deleteBusy} onClick={() => setDeleting(null)} className="ws-button">Cancel</button>
            <button type="button" disabled={deleteBusy} onClick={() => void confirmDelete()} className="ws-button ws-button-danger">{deleteBusy ? "Deleting…" : "Delete"}</button>
          </div>
        </WorkspaceDialog>
      )}
      {reviewing && <ParsedResumePanel resume={reviewing} data={parsed} loading={parsedLoading} error={parsedError}
        onClose={() => { setReviewing(null); setParsed(null); setParsedError(null); }} onRefresh={() => void fetchParsing(reviewing, "refresh")}
        onRetry={() => void fetchParsing(reviewing, "parse")} onApply={applyParsed} />}
    </main>
  );
}
