import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { RowsSkeleton, SectionError } from "../../components/dashboard/DashboardStates";
import WorkspaceIcon from "../../components/WorkspaceIcon";
import { calculateProfileCompletion } from "../../components/dashboard/completion";
import { useAuth } from "../auth/AuthContext";
import { getApiError } from "../auth/formUtils";
import * as resumesApi from "../resumes/api";
import * as profileApi from "./api";
import type { CandidateProfileUpdate } from "./types";

const emptyProfile: CandidateProfileUpdate = {
  phone: "", location: "", headline: "", bio: "", years_of_experience: 0,
  current_job_title: "", current_company: "", skills: [],
};

export default function ProfilePage() {
  const { user } = useAuth();
  const [form, setForm] = useState<CandidateProfileUpdate>(emptyProfile);
  const [saved, setSaved] = useState<CandidateProfileUpdate>(emptyProfile);
  const [skill, setSkill] = useState("");
  const [loading, setLoading] = useState(true);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [resumeCount, setResumeCount] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const data = await profileApi.getProfile();
      const editable = { phone: data.phone, location: data.location, headline: data.headline, bio: data.bio, years_of_experience: data.years_of_experience, current_job_title: data.current_job_title, current_company: data.current_company, skills: data.skills };
      setForm(editable); setSaved(editable);
      setProfileLoaded(true);
    } catch (reason) { setError(getApiError(reason)); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    resumesApi.listResumes().then((items) => setResumeCount(items.length)).catch(() => setResumeCount(null));
  }, []);

  function setField<K extends keyof CandidateProfileUpdate>(key: K, value: CandidateProfileUpdate[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setSuccess("");
  }

  function addSkill() {
    const value = skill.trim();
    if (!value || form.skills.some((item) => item.toLowerCase() === value.toLowerCase())) return;
    setField("skills", [...form.skills, value]); setSkill("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!Number.isInteger(form.years_of_experience) || form.years_of_experience < 0 || form.years_of_experience > 65535) {
      setError("Years of experience must be a whole number between 0 and 65,535."); return;
    }
    const normalizedSkills = form.skills.map((item) => item.trim()).filter(Boolean);
    if (new Set(normalizedSkills.map((item) => item.toLocaleLowerCase())).size !== normalizedSkills.length) {
      setError("Skills must be non-empty and unique."); return;
    }
    setSaving(true); setError(""); setSuccess("");
    try {
      const data = await profileApi.updateProfile({ ...form, skills: normalizedSkills });
      const editable = { ...form, skills: data.skills, years_of_experience: data.years_of_experience };
      setForm(editable); setSaved(editable); setSuccess("Profile saved successfully.");
    } catch (reason) { setError(getApiError(reason)); } finally { setSaving(false); }
  }

  const completion = user && resumeCount !== null
    ? calculateProfileCompletion(user, { ...form, created_at: "", updated_at: "" }, resumeCount)
    : null;
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ");
  const control = "ws-control mt-1";
  const fields = [
    ["headline", "Headline"], ["current_job_title", "Current job title"], ["current_company", "Current company"],
  ] as const;

  return (
    <main className="ws-page">
      <header>
        <h1 className="ws-title">Profile</h1>
        <p className="ws-muted mt-2 text-sm">Manage the information JobSeeker uses for recommendations and applications.</p>
      </header>
      <div className="mt-5">
        {loading ? <div className="ws-card px-4"><RowsSkeleton label="Loading profile" /></div> :
          !profileLoaded ? <SectionError message={error} onRetry={() => void load()} /> : (
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,.5fr)]">
              <aside className="ws-card p-4 sm:p-5 xl:col-start-2 xl:row-start-1">
                <h2 className="ws-heading wrap-anywhere">{name || "Candidate profile"}</h2>
                {user?.email && <p className="ws-muted mt-1 wrap-anywhere text-sm">{user.email}</p>}
                {saved.headline && <p className="mt-2 wrap-anywhere text-sm">{saved.headline}</p>}
                {completion && (
                  <div className="ws-divider mt-4 border-t pt-4">
                    <div className="flex justify-between gap-3 text-sm font-semibold">
                      <span>Profile completion</span><span>{completion.percentage}%</span>
                    </div>
                    <div className="ws-progress mt-2" role="progressbar" aria-label="Profile completion"
                      aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion.percentage}>
                      <div style={{ width: `${completion.percentage}%` }} />
                    </div>
                    <p className="ws-muted mt-2 text-xs leading-relaxed">
                      {completion.missing.length ? `Missing ${completion.missing.join(", ")}.` : "Your core profile is complete."}
                    </p>
                    {completion.missing.includes("resume") && <Link to="/resumes" className="ws-link mt-2 inline-block text-sm">Add a resume</Link>}
                  </div>
                )}
              </aside>
              <form onSubmit={submit} className="grid min-w-0 gap-4 xl:col-start-1 xl:row-start-1">
                <fieldset disabled={saving} className="ws-card min-w-0 p-4 sm:p-5">
                  <h2 className="ws-heading">Contact and location</h2>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <label className="min-w-0 text-sm font-semibold">Phone
                      <input className={control} type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setField("phone", e.target.value)} />
                    </label>
                    <label className="min-w-0 text-sm font-semibold">Location
                      <input className={control} value={form.location} onChange={(e) => setField("location", e.target.value)} />
                    </label>
                  </div>
                </fieldset>
                <fieldset disabled={saving} className="ws-card min-w-0 p-4 sm:p-5">
                  <h2 className="ws-heading">Professional information</h2>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    {fields.map(([key, label]) => (
                      <label key={key} className={`min-w-0 text-sm font-semibold ${key === "headline" ? "sm:col-span-2" : ""}`}>{label}
                        <input className={control} value={form[key]} onChange={(event) => setField(key, event.target.value)} />
                      </label>
                    ))}
                    <label className="min-w-0 text-sm font-semibold">Years of experience
                      <input type="number" min="0" max="65535" className={control} value={form.years_of_experience}
                        onChange={(e) => setField("years_of_experience", Number(e.target.value))} />
                    </label>
                    <label className="min-w-0 text-sm font-semibold sm:col-span-2">Bio
                      <textarea className={`${control} min-h-28`} value={form.bio} onChange={(e) => setField("bio", e.target.value)} />
                    </label>
                  </div>
                </fieldset>
                <fieldset disabled={saving} className="ws-card min-w-0 p-4 sm:p-5">
                  <h2 className="ws-heading">Skills</h2>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {form.skills.map((item, index) => (
                      <div key={index} className="flex min-w-0 items-center gap-2">
                        <input aria-label={`Edit skill ${index + 1}`} className="ws-control min-w-0 text-sm" value={item}
                          onChange={(e) => setField("skills", form.skills.map((current, i) => i === index ? e.target.value : current))} />
                        <button type="button" aria-label={`Remove skill ${index + 1}`} className="ws-icon-button"
                          onClick={() => setField("skills", form.skills.filter((_, i) => i !== index))}><WorkspaceIcon name="close" size={16} /></button>
                      </div>
                    ))}
                    {!form.skills.length && <p className="ws-muted text-sm">No skills added yet.</p>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input aria-label="Add skill" placeholder="Add a skill" className="ws-control min-w-0 flex-1 text-sm"
                      value={skill} onChange={(e) => setSkill(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSkill(); } }} />
                    <button type="button" className="ws-button" onClick={addSkill}>Add</button>
                  </div>
                </fieldset>
                {success && <p role="status" className="ws-notice">{success}</p>}
                {error && <p role="alert" className="ws-alert wrap-anywhere">{error}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" disabled={saving} className="ws-button"
                    onClick={() => { setForm(saved); setSkill(""); setError(""); setSuccess(""); }}>Cancel changes</button>
                  <button type="submit" disabled={saving} className="ws-button ws-button-primary">{saving ? "Saving…" : "Save profile"}</button>
                </div>
              </form>
            </div>
          )}
      </div>
    </main>
  );
}
