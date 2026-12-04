import WorkspaceIcon from "../../components/WorkspaceIcon";
import { formatNotificationTime, notificationPath } from "./format";
import type { Notification } from "./types";

interface NotificationItemProps {
  notification: Notification;
  onActivate: (notification: Notification) => void;
  disabled?: boolean;
  compact?: boolean;
}

export default function NotificationItem({ notification, onActivate, disabled = false, compact = false }: NotificationItemProps) {
  const path = notificationPath(notification);
  const interactive = !notification.is_read || Boolean(path);
  const content = (
    <div className="flex items-start gap-3">
      <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${notification.is_read ? "bg-slate-300" : "ws-brand-mark"}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="wrap-anywhere font-semibold">{notification.title}</p>
        {!notification.is_read && <span className="sr-only">Unread notification</span>}
        <p className={`ws-muted mt-1 wrap-anywhere text-sm leading-relaxed ${compact ? "line-clamp-2" : ""}`}>{notification.message}</p>
        <div className="ws-muted mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <time dateTime={notification.created_at}>{formatNotificationTime(notification.created_at)}</time>
          {path ? <span className="ws-link inline-flex items-center gap-1">View details <WorkspaceIcon name="arrow" size={13} /></span> :
            !notification.is_read && <span className="ws-link">Mark as read</span>}
        </div>
      </div>
    </div>
  );
  const classes = `ws-card w-full text-left ${compact ? "px-3 py-2.5" : "p-4"}`;
  return interactive ? (
    <button type="button" disabled={disabled} onClick={() => onActivate(notification)}
      className={`${classes} ws-row disabled:opacity-60`}>{content}</button>
  ) : <div className={classes}>{content}</div>;
}
