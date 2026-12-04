import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { EmptyState, RowsSkeleton, SectionError } from "../../components/dashboard/DashboardStates";
import { getApiError } from "../auth/formUtils";
import Pagination from "../jobs/Pagination";
import * as notificationsApi from "./api";
import { notificationPath } from "./format";
import NotificationItem from "./NotificationItem";
import { useNotifications } from "./NotificationContext";
import type { Notification, PaginatedNotifications } from "./types";

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<PaginatedNotifications | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [markingId, setMarkingId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [retry, setRetry] = useState(0);
  const { unreadCount, readRevision, noteRead, noteAllRead } = useNotifications();
  const requestedPage = Number(params.get("page") ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const unreadOnly = params.get("unread") === "true";

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    notificationsApi.listNotifications({ page, unread: unreadOnly }).then((result) => {
      if (active) setData(result);
    }).catch((reason: unknown) => {
      if (!active) return;
      if (page > 1 && axios.isAxiosError(reason) && reason.response?.status === 404) {
        setParams(unreadOnly ? { unread: "true" } : {}, { replace: true });
      } else setError(`Could not load notifications. ${getApiError(reason)}`);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, unreadOnly, retry, readRevision, setParams]);

  function setFilter(unread: boolean) {
    const next = new URLSearchParams();
    if (unread) next.set("unread", "true");
    setParams(next);
  }

  function changePage(nextPage: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(nextPage));
    setParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function activate(notification: Notification) {
    const path = notificationPath(notification);
    if (!notification.is_read) {
      setMarkingId(notification.id);
      setError("");
      try {
        await notificationsApi.markNotificationRead(notification.id);
        noteRead();
        if (!path && unreadOnly && data?.results.length === 1 && page > 1) changePage(page - 1);
      } catch (reason) {
        setError(`Could not mark the notification as read. ${getApiError(reason)}`);
      } finally {
        setMarkingId(null);
      }
    }
    if (path) navigate(path);
  }

  async function markAll() {
    setMarkingAll(true);
    setError("");
    setSuccess("");
    try {
      const result = await notificationsApi.markAllNotificationsRead();
      noteAllRead();
      setSuccess(result.updated_count ? `${result.updated_count} notifications marked as read.` : "All notifications are already read.");
      if (unreadOnly && page > 1) setFilter(true);
    } catch (reason) {
      setError(`Could not mark notifications as read. ${getApiError(reason)}`);
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <main className="ws-page">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="ws-title">Notifications</h1>
          <p className="ws-muted mt-2 text-sm">Follow updates to your applications, interviews, and job alerts.</p>
        </div>
        <button type="button" disabled={!unreadCount || markingAll || markingId !== null}
          onClick={() => void markAll()} className="ws-button">{markingAll ? "Marking…" : "Mark all as read"}</button>
      </header>
      <section className="mt-5 flex flex-wrap gap-2" aria-label="Notification filters">
        <button type="button" aria-pressed={!unreadOnly} onClick={() => setFilter(false)}
          className={`ws-button ${!unreadOnly ? "ws-button-primary" : ""}`}>All</button>
        <button type="button" aria-pressed={unreadOnly} onClick={() => setFilter(true)}
          className={`ws-button ${unreadOnly ? "ws-button-primary" : ""}`}>Unread{unreadCount ? ` (${unreadCount})` : ""}</button>
      </section>
      {success && <p role="status" className="ws-notice mt-4">{success}</p>}
      {error && <div className="mt-4"><SectionError message={error} onRetry={() => setRetry((value) => value + 1)} /></div>}
      <section className="mt-4" aria-label="Notification history">
        {loading ? <div className="ws-card px-4"><RowsSkeleton label="Loading notifications" /></div> :
          data?.results.length ? (
            <>
              <p className="ws-muted mb-3 text-sm">{data.count.toLocaleString()} {unreadOnly ? "unread " : ""}{data.count === 1 ? "notification" : "notifications"}</p>
              <ul className="grid gap-2">
                {data.results.map((notification) => (
                  <li key={notification.id}><NotificationItem notification={notification} disabled={markingId !== null || markingAll}
                    onActivate={(item) => void activate(item)} /></li>
                ))}
              </ul>
              <Pagination page={page} count={data.count} ariaLabel="Notification pages" onChange={changePage} />
            </>
          ) : !error && (
            <EmptyState title={unreadOnly ? "No unread notifications" : "No notifications yet"}>
              {unreadOnly ? "You’re all caught up." : "Updates will appear here when there’s activity."}
            </EmptyState>
          )}
      </section>
    </main>
  );
}
