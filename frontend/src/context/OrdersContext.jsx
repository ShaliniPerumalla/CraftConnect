import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  fetchOrders as apiFetchOrders,
  createOrder as apiCreateOrder,
  updateOrderStatus as apiUpdateOrderStatus,
  uploadOrderDesign as apiUploadOrderDesign,
  reviewOrderDesign as apiReviewOrderDesign,
  cancelOrder as apiCancelOrder,
} from "../services/member4Service";
import useAuth from "../hooks/useAuth";

const OrdersContext = createContext(null);

function mapStatusToTitle(status) {
  if (!status) return "Pending";
  const s = status.toLowerCase();
  if (s === "pending") return "Pending";
  if (s === "design") return "Design Stage";
  if (s === "design_review") return "Design Review";
  if (s === "production") return "Processing";
  if (s === "ready_for_delivery") return "Ready for Delivery";
  if (s === "shipped") return "Shipped";
  if (s === "delivered") return "Delivered";
  if (s === "cancelled") return "Cancelled";
  return status;
}

function normalizeOrder(order) {
  if (!order) return null;
  const items = Array.isArray(order.items) ? order.items : [];
  const firstItem = items[0] || {};
  const idStr = String(order.id || order.order_number || "");

  const creatorName =
    order.creator?.name ||
    order.creator?.username ||
    (typeof order.creator === "string" ? order.creator : "Creator");

  const customerName =
    order.customer?.name ||
    order.customer?.username ||
    (typeof order.customer === "string" ? order.customer : "Customer");

  const totalQty = items.reduce((s, it) => s + Number(it.quantity || 1), 0) || 1;

  return {
    ...order,
    id: idStr,
    backendId: order.id,
    orderNumber: order.order_number || idStr,
    craftName:
      items.length > 1
        ? `${firstItem.title || "Craft"} + ${items.length - 1} more`
        : firstItem.title || order.craftName || "Handmade Craft",
    image:
      firstItem.image_url ||
      order.image ||
      order.design_file_url ||
      "/botanical-wall-art.jpg",
    creator: creatorName,
    creatorId: order.creator?.id || order.creatorId || null,
    customer: {
      id: order.customer?.id,
      name: customerName,
      email: order.customer?.email || "",
      phone: order.shipping_phone || "",
    },
    items,
    quantity: totalQty,
    price: Number(firstItem.price || order.total_amount || 0),
    total: Number(order.total_amount || order.total || 0),
    deliveryFee: Number(order.delivery_fee || order.deliveryFee || 0),
    paymentStatus: order.payment_status || "Paid",
    date: order.created_at ? order.created_at.split("T")[0] : "",
    address: [
      order.shipping_address,
      order.shipping_city,
      order.shipping_state,
      order.shipping_pincode,
    ]
      .filter(Boolean)
      .join(", "),
    rawStatus: order.status || "pending",
    status: mapStatusToTitle(order.status),
    statusHistory: order.status_history || [],
  };
}

export function OrdersProvider({ children }) {
  const { user, isAuthenticated } = useAuth() || {};
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadOrders = useCallback(async () => {
    const token = localStorage.getItem("access_token");
    if (!token || !isAuthenticated) {
      setOrders([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await apiFetchOrders();
      const list = Array.isArray(data) ? data : data?.results || [];
      setOrders(list.map(normalizeOrder));
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, user?.id, user?.role]);

  async function addOrder(orderData) {
    const created = await apiCreateOrder(orderData);
    const createdList = Array.isArray(created?.orders)
      ? created.orders
      : [created];
    const normalizedList = createdList.map(normalizeOrder);
    await loadOrders();
    return normalizedList.length === 1 ? normalizedList[0] : normalizedList;
  }

  async function updateOrderStatus(orderId, newStatus, extraData = {}) {
    const target = orders.find(
      (o) => o.id === String(orderId) || o.orderNumber === String(orderId)
    );
    const backendId = target?.backendId || orderId;

    const updated = await apiUpdateOrderStatus(backendId, {
      status: newStatus.toLowerCase().replace(/ /g, "_"),
      ...extraData,
    });
    const normalized = normalizeOrder(updated);
    setOrders((prev) =>
      prev.map((o) => (o.id === String(orderId) ? normalized : o))
    );
    return normalized;
  }

  async function uploadDesign(orderId, { design_file_url, design_notes }) {
    const target = orders.find(
      (o) => o.id === String(orderId) || o.orderNumber === String(orderId)
    );
    const backendId = target?.backendId || orderId;

    const updated = await apiUploadOrderDesign(backendId, {
      design_file_url,
      design_notes,
    });
    const normalized = normalizeOrder(updated);
    setOrders((prev) =>
      prev.map((o) => (o.id === String(orderId) ? normalized : o))
    );
    return normalized;
  }

  async function reviewDesign(orderId, { action, feedback }) {
    const target = orders.find(
      (o) => o.id === String(orderId) || o.orderNumber === String(orderId)
    );
    const backendId = target?.backendId || orderId;

    const updated = await apiReviewOrderDesign(backendId, { action, feedback });
    const normalized = normalizeOrder(updated);
    setOrders((prev) =>
      prev.map((o) => (o.id === String(orderId) ? normalized : o))
    );
    return normalized;
  }

  async function cancelOrder(orderId, reason = "Cancelled by user") {
    const target = orders.find(
      (o) => o.id === String(orderId) || o.orderNumber === String(orderId)
    );
    const backendId = target?.backendId || orderId;

    const updated = await apiCancelOrder(backendId, reason);
    const normalized = normalizeOrder(updated);
    setOrders((prev) =>
      prev.map((o) => (o.id === String(orderId) ? normalized : o))
    );
    return normalized;
  }

  function getOrderById(orderId) {
    if (!orderId) return null;
    const sId = String(orderId);
    return orders.find(
      (order) =>
        order.id === sId ||
        order.orderNumber === sId ||
        order.backendId === Number(sId)
    );
  }

  const pendingOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.rawStatus === "pending" ||
          order.status === "Pending" ||
          order.status === "Design Stage" ||
          order.status === "Design Review"
      ),
    [orders]
  );

  const processingOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.rawStatus === "production" ||
          order.rawStatus === "ready_for_delivery" ||
          order.status === "Processing" ||
          order.status === "Ready for Delivery"
      ),
    [orders]
  );

  const completedOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.rawStatus === "delivered" || order.status === "Delivered"
      ),
    [orders]
  );

  const value = {
    orders,
    loading,
    error,
    refreshOrders: loadOrders,
    addOrder,
    updateOrderStatus,
    uploadDesign,
    reviewDesign,
    cancelOrder,
    getOrderById,
    resetOrders: loadOrders,
    pendingOrders,
    processingOrders,
    completedOrders,
  };

  return (
    <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>
  );
}

export function useOrders() {
  const context = useContext(OrdersContext);
  if (!context) {
    throw new Error("useOrders must be used inside an OrdersProvider");
  }
  return context;
}
