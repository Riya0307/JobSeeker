import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { getApiError } from "../auth/formUtils";
import { EmptyState, RowsSkeleton, SectionError } from "../../components/dashboard/DashboardStates";
import Pagination from "../jobs/Pagination";
import * as jobAlertsApi from "./api";
import JobAlertCard from "./JobAlertCard";
import JobAlertForm from "./JobAlertForm";
import type { JobAlert, JobAlertPayload, PaginatedJobAlerts } from "./types";

export default function JobAlertsPage() {
  const [params, setParams] = useSearchParams();
  const requestedPage = Number(params.get("page") ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [data, setData] = useState<PaginatedJobAlerts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [retry, setRetry] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<JobAlert | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    jobAlertsApi.listJobAlerts(page).then((result) => {
      if (active) setData(result);
    }).catch((reason: unknown) => {
      if (!active) return;
      if (page > 1 && axios.isAxiosError(reason) && reason.response?.status === 404) {
        setParams({}, { replace: true });
      } else {
        setError(`Could not load job alerts. ${getApiError(reason)}`);
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, retry, setParams]);

  function openCreate() { setEditing(null); setFormOpen(true); setError(""); setSuccess(""); }
  function openEdit(alert: JobAlert) { setEditing(alert); setFormOpen(true); setError(""); setSuccess(""); }
  function changePage(nextPage: number) { const next = new URLSearchParams(); next.set("page", String(nextPage)); setParams(next); window.scrollTo({ top: 0, behavior: "smooth" }); }

  async function save(payload: JobAlertPayload) {
    if (editing) await jobAlertsApi.updateJobAlert(editing.id, payload);
    else await jobAlertsApi.createJobAlert(payload);
    setFormOpen(false); setEditing(null);
    setSuccess(editing ? "Job alert updated successfully." : "Job alert created successfully.");
    if (!editing && page !== 1) setParams(new URLSearchParams());
    else setRetry((value) => value + 1);
  }

  async function toggle(alert: JobAlert) {
    setBusyId(alert.id); setError(""); setSuccess("");
    try { const updated = await jobAlertsApi.toggleJobAlert(alert.id); setData((current) => current ? { ...current, results: current.results.map((item) => item.id === updated.id ? updated : item) } : current); setSuccess(`Job alert ${updated.is_active ? "activated" : "deactivated"}.`); }
    catch (reason) { setError(`Could not update the job alert. ${getApiError(reason)}`); }
    finally { setBusyId(null); }
  }

  async function remove(alert: JobAlert) {
    if (!window.confirm(`Delete “${alert.name}”? Existing notifications will remain available.`)) return;
    setBusyId(alert.id); setError(""); setSuccess("");
    try {
      await jobAlertsApi.deleteJobAlert(alert.id);
      setSuccess("Job alert deleted successfully.");
      if (data?.results.length === 1 && page > 1) changePage(page - 1);
      else setRetry((value) => value + 1);
    } catch (reason) { setError(`Could not delete the job alert. ${getApiError(reason)}`); }
    finally { setBusyId(null); }
  }

  return (
    <main className="ws-page">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="ws-title">Job alerts</h1>
          <p className="ws-muted mt-2 text-sm">Get notified when new jobs match your saved criteria.</p>
        </div>
        <button type="button" onClick={openCreate} className="ws-button ws-button-primary">Create alert</button>
      </header>
      {success && <p role="status" className="ws-notice mt-4">{success}</p>}
      {error && <div className="mt-4"><SectionError message={error} onRetry={() => setRetry((value) => value + 1)} /></div>}
      <section className="mt-5" aria-label="Job alerts">
        {loading ? <div className="ws-card px-4"><RowsSkeleton label="Loading job alerts" /></div> :
          data?.results.length ? (
            <>
              <p role="status" className="ws-muted mb-3 text-sm">{data.count.toLocaleString()} {data.count === 1 ? "alert" : "alerts"}</p>
              <div className="grid gap-3 xl:grid-cols-2">{data.results.map((alert) => (
                <JobAlertCard key={alert.id} alert={alert} busy={busyId === alert.id} onEdit={openEdit}
                  onToggle={(item) => void toggle(item)} onDelete={(item) => void remove(item)} />
              ))}</div>
              <Pagination page={page} count={data.count} ariaLabel="Job alert pages" onChange={changePage} />
            </>
          ) : !error && <EmptyState title="No job alerts yet"><button type="button" onClick={openCreate} className="ws-link min-h-10">Create your first alert</button></EmptyState>}
      </section>
      {formOpen && <JobAlertForm alert={editing} onSave={save} onClose={() => { setFormOpen(false); setEditing(null); }} />}
    </main>
  );
}
