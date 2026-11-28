import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
} from "react";
import {
  fetchComplaints as apiFetchComplaints,
  createComplaint as apiCreateComplaint,
  updateComplaint as apiUpdateComplaint,
  resolveComplaint as apiResolveComplaint,
  deleteComplaint as apiDeleteComplaint,
} from "../services/member4Service";
import useAuth from "../hooks/useAuth";

const ComplaintContext = createContext(null);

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

function normalizeComplaint(item) {
  const idStr = String(item.ticket_id || item.id || `complaint-${Date.now()}`);
  return {
    ...item,
    id: idStr,
    backendId: item.id,
    ticketId: item.ticket_id || idStr,
    orderId: item.order_number || (item.order ? (typeof item.order === 'object' ? item.order.order_number : String(item.order)) : item.orderId || "N/A"),
    craftName: item.craftName || "Custom Order Item",
    creator: item.creator || (item.order?.creator?.username) || "Maker Artisan",
    orderTotal: item.orderTotal || item.order?.total_amount || 0,
    subject: item.subject,
    description: item.description,
    category: item.category || "Other",
    priority: item.priority || "Medium",
    status: item.status || "Pending",
    adminNotes: item.admin_notes || item.adminNotes || "",
    resolutionNotes: item.resolution_notes || item.resolutionNotes || "",
    createdAt: item.created_at ? new Date(item.created_at).getTime() : item.createdAt || Date.now(),
    updatedAt: item.updated_at ? new Date(item.updated_at).getTime() : item.updatedAt || Date.now(),
    time: item.time || formatTime(item.created_at || item.createdAt),
  };
}

export function ComplaintProvider({ children }) {
  const { isAuthenticated } = useAuth() || {};
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(false);

  // Load from real API
  const loadComplaints = useCallback(async () => {
    if (!isAuthenticated) {
      setComplaints([]);
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetchComplaints();
      if (Array.isArray(data)) {
        setComplaints(data.map(normalizeComplaint));
      }
    } catch (err) {
      console.warn("apiFetchComplaints failed:", err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  // Statistics
  const statistics = useMemo(() => {
    const total = complaints.length;
    const pending = complaints.filter((c) => c.status === "Pending").length;
    const inReview = complaints.filter((c) => c.status === "In Review").length;
    const resolved = complaints.filter((c) => c.status === "Resolved" || c.status === "Closed").length;

    return { total, pending, inReview, resolved };
  }, [complaints]);

  // Add complaint
  async function addComplaint({
    orderId = "",
    craftName = "",
    creator = "",
    orderTotal = null,
    subject,
    description,
    category = "Other",
    priority = "Medium",
  }) {
    const created = await apiCreateComplaint({
      order_id: orderId || null,
      subject,
      description,
      category,
      priority,
    });
    const normalized = normalizeComplaint({
      ...created,
      craftName: craftName || created.craftName,
      creator: creator || created.creator,
      orderTotal: orderTotal ?? created.orderTotal,
    });
    setComplaints((current) => [normalized, ...current]);
    return normalized;
  }

  // Update complaint status (Admin)
  async function updateComplaintStatus(complaintId, status) {
    const target = complaints.find((c) => c.id === String(complaintId) || c.ticketId === String(complaintId));
    const backendId = target?.backendId || target?.ticketId || complaintId;

    const updated = await apiUpdateComplaint(backendId, { status });
    const normalized = normalizeComplaint(updated);
    setComplaints((current) =>
      current.map((c) => (c.id === String(complaintId) ? normalized : c))
    );
    return normalized;
  }

  // Resolve complaint (Admin)
  async function resolveComplaint(complaintId, { resolution_notes, status = "Resolved" }) {
    const target = complaints.find((c) => c.id === String(complaintId) || c.ticketId === String(complaintId));
    const backendId = target?.backendId || target?.ticketId || complaintId;

    const updated = await apiResolveComplaint(backendId, { resolution_notes, status });
    const normalized = normalizeComplaint(updated);
    setComplaints((current) =>
      current.map((c) => (c.id === String(complaintId) ? normalized : c))
    );
    return normalized;
  }

  async function deleteComplaint(complaintId) {
    const target = complaints.find((c) => c.id === String(complaintId) || c.ticketId === String(complaintId));
    const backendId = target?.ticketId || target?.backendId || complaintId;
    await apiDeleteComplaint(backendId);
    setComplaints((current) =>
      current.filter((c) => c.id !== String(complaintId))
    );
  }

  function clearComplaints() {
    setComplaints([]);
  }

  function resetComplaints() {
    loadComplaints();
  }

  const value = {
    complaints,
    statistics,
    loading,
    refreshComplaints: loadComplaints,

    addComplaint,
    updateComplaintStatus,
    resolveComplaint,
    deleteComplaint,
    clearComplaints,
    resetComplaints,
  };

  return (
    <ComplaintContext.Provider value={value}>
      {children}
    </ComplaintContext.Provider>
  );
}

export function useComplaints() {
  const context = useContext(ComplaintContext);
  if (!context) {
    throw new Error("useComplaints must be used inside ComplaintProvider");
  }
  return context;
}