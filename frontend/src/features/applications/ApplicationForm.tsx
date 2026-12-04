import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import WorkspaceDialog from "../../components/WorkspaceDialog";
import { EmptyState, RowsSkeleton, SectionError } from "../../components/dashboard/DashboardStates";
import { getApiError } from "../auth/formUtils";
import * as resumesApi from "../resumes/api";
import type { Resume } from "../resumes/types";
import * as applicationsApi from "./api";
import type { Application, CoverLetterTone } from "./types";

const COVER_LETTER_LIMIT = 10_000;
const inputClass = "ws-control mt-1";

interface ApplicationFormProps {
  jobId: number;
  jobTitle: string;
  onClose: () => void;
  onSuccess: (application: Application) => void;
}

export default function ApplicationForm({ jobId, jobTitle, onClose, onSuccess }: ApplicationFormProps) {
  const submission = useRef(false);
  const generation = useRef(false);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [resumeId, setResumeId] = useState("");
  const [coverLetter, setCoverLetter] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTone, setAiTone] = useState<CoverLetterTone>("professional");
  const [aiInstructions, setAiInstructions] = useState("");
  const [aiDraft, setAiDraft] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [copyStatus, setCopyStatus] = useState("");

  const loadResumes = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const items = await resumesApi.listResumes();
      setResumes(items);
      const primary = items.find((resume) => resume.is_primary);
      setResumeId(primary ? String(primary.id) : "");
    } catch (reason) { setError(getApiError(reason)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadResumes(); }, [loadResumes]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!resumeId) { setError("Select a resume before applying."); return; }
    if (submission.current || !window.confirm(`Submit your application for ${jobTitle}?`)) return;
    submission.current = true;
    setSubmitting(true); setError("");
    try {
      const application = await applicationsApi.createApplication({
        job_id: jobId,
        resume_id: Number(resumeId),
        cover_letter: coverLetter.trim(),
      });
      onSuccess(application);
    } catch (reason) { setError(getApiError(reason)); }
    finally { submission.current = false; setSubmitting(false); }
  }

  async function generateDraft() {
    if (generation.current) return;
    if (aiDraft && !window.confirm("Generate a new draft? Your edits to the current AI draft will be replaced.")) return;
    generation.current = true;
    setAiLoading(true); setAiError(""); setCopyStatus("");
    try {
      const result = await applicationsApi.generateCoverLetter(jobId, aiTone, aiInstructions.trim());
      if (!result.cover_letter) { setAiError(result.detail || "The draft is not ready. Please try again."); return; }
      setAiDraft(result.cover_letter);
    } catch (reason) { setAiError(`Cover-letter generation unavailable. ${getApiError(reason)}`); }
    finally { generation.current = false; setAiLoading(false); }
  }

  function useDraft() {
    if (coverLetter && coverLetter !== aiDraft && !window.confirm("Replace the current cover letter with this draft?")) return;
    setCoverLetter(aiDraft);
  }

  async function copyDraft() {
    try { await navigator.clipboard.writeText(aiDraft); setCopyStatus("Copied to clipboard."); }
    catch { setCopyStatus("Copy failed. Select the text and copy it manually."); }
  }

  const selectedResume = resumes.find((resume) => String(resume.id) === resumeId);
  const hasPrimaryResume = resumes.some((resume) => resume.is_primary);

  return (
    <WorkspaceDialog title={`Apply for ${jobTitle}`} wide busy={submitting} onClose={onClose}>
        <p className="ws-muted mt-2 text-sm">Choose the resume to attach to this application.</p>
        {error && resumes.length > 0 && <p role="alert" className="ws-alert mt-4">{error}</p>}
        {loading ? <RowsSkeleton rows={2} label="Loading resumes" /> :
          error && !resumes.length ? <div className="mt-4"><SectionError message={error} onRetry={() => void loadResumes()} /></div> :
          !resumes.length ? <div className="mt-4"><EmptyState title="A resume is required"><Link to="/resumes" className="ws-link">Upload a resume</Link> before applying.</EmptyState></div> : <form onSubmit={submit} className="mt-6 min-w-0 space-y-5">
          {!hasPrimaryResume && <div className="ws-empty"><p>You do not have a primary resume. Choose one below for this application.</p><Link to="/resumes" className="mt-2 ws-link inline-block">Manage resumes</Link></div>}
          <label className="block text-sm">Resume (required)<select required disabled={submitting} className={inputClass} value={resumeId} onChange={(event) => setResumeId(event.target.value)}><option value="">Select a resume</option>{resumes.map((resume) => <option key={resume.id} value={resume.id}>{resume.title}{resume.is_primary ? " — Primary" : ""}</option>)}</select></label>
          {selectedResume && <div className="ws-empty"><p className="font-semibold">Resume to submit</p><p className="mt-1 ws-muted"><span className="wrap-anywhere">{selectedResume.title}</span>{selectedResume.is_primary ? " — Primary" : ""}</p><p className="mt-1 break-all text-xs ws-muted">{selectedResume.file_name}</p></div>}
          <section className="ws-empty p-4">
            <button type="button" aria-expanded={aiOpen} aria-controls={aiOpen ? "application-ai-draft" : undefined} onClick={() => setAiOpen((value) => !value)} className="flex w-full items-center justify-between text-left min-h-10 text-sm font-semibold"><span>AI-assisted cover letter <span className="font-normal ws-muted">(optional)</span></span><span aria-hidden="true">{aiOpen ? "−" : "+"}</span></button>
            {aiOpen && <div id="application-ai-draft" className="mt-4 space-y-4">
              <p className="text-xs leading-5 ws-muted">Gemini creates an editable draft from your saved profile and this job. Review all claims before using it.</p>
              <label className="block text-sm">Tone<select className={inputClass} value={aiTone} onChange={(event) => setAiTone(event.target.value as CoverLetterTone)}><option value="professional">Professional</option><option value="warm">Warm</option><option value="concise">Concise</option><option value="enthusiastic">Enthusiastic</option></select></label>
              <label className="block text-sm">Optional instructions<textarea className={`${inputClass} min-h-24 resize-y`} maxLength={1500} value={aiInstructions} onChange={(event) => setAiInstructions(event.target.value)} placeholder="For example: emphasize API development. Do not add facts that are not in your profile." /><span className="mt-1 block text-right text-xs ws-muted">{aiInstructions.length} / 1,500</span></label>
              <button type="button" disabled={aiLoading || submitting} onClick={() => void generateDraft()} className="ws-button">{aiLoading ? "Generating draft..." : aiDraft ? "Regenerate draft" : "Generate draft"}</button>
              {aiError && <div role="alert" className="ws-alert">{aiError} <button type="button" onClick={() => void generateDraft()} className="font-semibold underline">Retry</button></div>}
              {aiDraft && <div className="space-y-3"><label className="block text-sm">Review and edit AI draft<textarea className={`${inputClass} min-h-64 resize-y`} maxLength={COVER_LETTER_LIMIT} value={aiDraft} onChange={(event) => setAiDraft(event.target.value)} /><span className="mt-1 block text-right text-xs ws-muted">{aiDraft.length.toLocaleString()} / {COVER_LETTER_LIMIT.toLocaleString()}</span></label><div className="flex flex-wrap gap-2"><button type="button" disabled={submitting} onClick={useDraft} className="ws-button">Use this draft</button><button type="button" onClick={() => void copyDraft()} className="ws-button">Copy</button></div>{copyStatus && <p role="status" className="text-xs ws-muted">{copyStatus}</p>}<p className="text-xs ws-muted">AI-generated content may be inaccurate. Verify every statement before applying.</p></div>}
            </div>}
          </section>
          <label className="block text-sm">Cover letter <span className="ws-muted">(optional)</span><textarea className={`${inputClass} min-h-48 resize-y`} maxLength={COVER_LETTER_LIMIT} disabled={submitting} value={coverLetter} onChange={(event) => setCoverLetter(event.target.value)} placeholder="Explain why you're interested in this role..." /><span className="mt-1 block text-right text-xs ws-muted">{coverLetter.length.toLocaleString()} / {COVER_LETTER_LIMIT.toLocaleString()}</span></label>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" disabled={submitting} onClick={onClose} className="ws-button">Cancel</button><button disabled={submitting} className="ws-button ws-button-primary">{submitting ? "Submitting..." : "Submit application"}</button></div>
        </form>}
    </WorkspaceDialog>
  );
}
