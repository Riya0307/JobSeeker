import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as notificationsApi from "./api";

interface NotificationContextValue {
  unreadCount: number;
  unreadLoading: boolean;
  unreadError: string;
  readRevision: number;
  refreshUnreadCount: () => Promise<void>;
  noteRead: () => void;
  noteAllRead: () => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadLoading, setUnreadLoading] = useState(true);
  const [unreadError, setUnreadError] = useState("");
  const [readRevision, setReadRevision] = useState(0);
  const requestId = useRef(0);

  const refreshUnreadCount = useCallback(async () => {
    const request = ++requestId.current;
    setUnreadLoading(true);
    setUnreadError("");
    try {
      const response = await notificationsApi.listNotifications({ unread: true, pageSize: 1 });
      if (request === requestId.current) setUnreadCount(response.count);
    } catch {
      if (request === requestId.current) setUnreadError("Unread notifications could not be loaded.");
    } finally {
      if (request === requestId.current) setUnreadLoading(false);
    }
  }, []);

  useEffect(() => { void refreshUnreadCount(); }, [refreshUnreadCount]);

  const value = useMemo<NotificationContextValue>(() => {
    function acknowledgeRead(update: (count: number) => number) {
      requestId.current += 1;
      setUnreadLoading(false);
      setUnreadCount(update);
      setReadRevision((version) => version + 1);
    }

    return {
      unreadCount, unreadLoading, unreadError, readRevision, refreshUnreadCount,
      noteRead: () => acknowledgeRead((count) => Math.max(0, count - 1)),
      noteAllRead: () => acknowledgeRead(() => 0),
    };
  }, [unreadCount, unreadLoading, unreadError, readRevision, refreshUnreadCount]);

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error("useNotifications must be used inside NotificationProvider");
  return context;
}
