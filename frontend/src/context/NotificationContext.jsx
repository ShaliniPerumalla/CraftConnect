import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
} from "react";
import {
  fetchNotifications as apiFetchNotifications,
  markNotificationRead as apiMarkNotificationRead,
  markAllNotificationsRead as apiMarkAllNotificationsRead,
  deleteNotification as apiDeleteNotification,
  clearAllNotifications as apiClearAllNotifications,
} from "../services/member4Service";
import useAuth from "../hooks/useAuth";

const NotificationContext = createContext(null);

function formatTime(timestamp) {
  if (!timestamp) return "Just now";
  const time = typeof timestamp === "string" ? new Date(timestamp).getTime() : timestamp;
  const diff = Date.now() - time;

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 30) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (hours < 24) return `${hours} hr ago`;
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

function normalizeNotification(item) {
  return {
    ...item,
    id: String(item.id),
    type: item.notification_type || item.type || "general",
    title: item.title,
    message: item.message,
    read: Boolean(item.is_read !== undefined ? item.is_read : item.read),
    time: item.time || formatTime(item.created_at || item.createdAt),
    createdAt: item.created_at ? new Date(item.created_at).getTime() : item.createdAt || Date.now(),
    link: item.link || "",
  };
}

export function NotificationProvider({ children }) {
  const { isAuthenticated } = useAuth() || {};
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  // Load from backend
  const loadNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetchNotifications();
      if (Array.isArray(data)) {
        setNotifications(data.map(normalizeNotification));
      }
    } catch (err) {
      console.warn("apiFetchNotifications failed:", err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = setInterval(loadNotifications, 20000);
    return () => clearInterval(interval);
  }, [isAuthenticated, loadNotifications]);

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.read).length;
  }, [notifications]);

  async function markAsRead(notificationId) {
    // Optimistic UI update
    setNotifications((current) =>
      current.map((n) => (n.id === String(notificationId) ? { ...n, read: true } : n))
    );

    try {
      if (String(notificationId).match(/^\d+$/)) {
        await apiMarkNotificationRead(notificationId);
      }
    } catch (err) {
      console.warn("apiMarkNotificationRead failed:", err);
    }
  }

  async function markAllAsRead() {
    setNotifications((current) =>
      current.map((n) => ({ ...n, read: true }))
    );

    try {
      await apiMarkAllNotificationsRead();
    } catch (err) {
      console.warn("apiMarkAllNotificationsRead failed:", err);
    }
  }

  function addNotification({ type = "system", title, message, link = "" }) {
    const createdAt = Date.now();
    const newNotification = {
      id: `notification-${createdAt}-${Math.random().toString(36).slice(2, 8)}`,
      type,
      title,
      message,
      time: "Just now",
      read: false,
      createdAt,
      link,
    };

    setNotifications((current) => [newNotification, ...current]);
    return newNotification;
  }

  async function deleteNotification(notificationId) {
    setNotifications((current) =>
      current.filter((n) => n.id !== String(notificationId))
    );

    try {
      if (String(notificationId).match(/^\d+$/)) {
        await apiDeleteNotification(notificationId);
      }
    } catch (err) {
      console.warn("apiDeleteNotification failed:", err);
    }
  }

  async function clearNotifications() {
    setNotifications([]);
    try {
      await apiClearAllNotifications();
    } catch (err) {
      console.warn("apiClearAllNotifications failed:", err);
    }
  }

  function resetNotifications() {
    loadNotifications();
  }

  const value = {
    notifications,
    unreadCount,
    loading,
    refreshNotifications: loadNotifications,

    markAsRead,
    markAllAsRead,
    addNotification,
    deleteNotification,
    clearNotifications,
    resetNotifications,
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used inside NotificationProvider");
  }
  return context;
}