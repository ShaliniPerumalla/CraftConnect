import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useOrders } from "./OrdersContext";
import { useNotifications } from "./NotificationContext";
import useAuth from "../hooks/useAuth";
import * as member3Service from "../services/member3Service";

const RequirementQuotationContext = createContext(null);

const mapStatusFromBackend = (status) => {
  switch ((status || "").toLowerCase()) {
    case "open":
      return "Waiting for Quotations";
    case "quoted":
      return "Quotations Received";
    case "accepted":
      return "Quotation Accepted";
    case "cancelled":
      return "Cancelled";
    default:
      return "Waiting for Quotations";
  }
};

const formatBackendRequirement = (bReq) => {
  const images =
    Array.isArray(bReq.reference_images) && bReq.reference_images.length > 0
      ? bReq.reference_images
      : bReq.reference_image
      ? [bReq.reference_image]
      : [];

  return {
    id: String(bReq.id),
    backendId: bReq.id,
    title: bReq.title,
    category: bReq.category || "Custom Craft",
    description: bReq.description || "",
    images,
    budget: Number(bReq.budget) || 0,
    quantity: Number(bReq.quantity) || 1,
    requiredDate: bReq.deadline || "",
    deliveryLocation: bReq.delivery_address || "",
    customer: {
      id: bReq.customer,
      name: bReq.customer_name || bReq.customer_username || "Customer",
      email: bReq.customer_email || "",
    },
    rawStatus: bReq.status || "open",
    status: mapStatusFromBackend(bReq.status),
    quotationsCount: bReq.quotations_count || 0,
    createdAt: bReq.created_at || new Date().toISOString(),
  };
};

const formatBackendQuotation = (bq) => ({
  id: String(bq.id),
  backendId: bq.id,
  requirementId: String(bq.requirement),
  requirement_title: bq.requirement_title || "",
  quoteNumber: `QT-${bq.requirement}-${bq.id}`,
  creator: {
    id: bq.creator_profile_id || bq.creator,
    userId: bq.creator,
    name: bq.creator_name || "Creator",
    studioName: bq.creator_name || "Creator Studio",
    avatar: bq.creator_avatar || "",
    rating: Number(bq.creator_rating || 5.0),
    location: bq.creator_location || "",
    specialty: bq.creator_specialty || "",
  },
  price: Number(bq.price),
  deliveryCharge: Number(bq.delivery_charge || 0),
  totalPrice: Number(bq.total_amount || bq.price),
  productionTime: bq.estimated_production_time || "",
  materials: bq.materials_required || "",
  terms: bq.additional_notes || "",
  estimatedCompletionDate: bq.estimated_delivery_date,
  description: bq.description || "",
  rawStatus: bq.status || "pending",
  status:
    bq.status === "accepted"
      ? "Accepted"
      : bq.status === "rejected"
      ? "Declined"
      : "Pending",
  createdAt: bq.created_at,
});

export function RequirementQuotationProvider({ children }) {
  const { user, isAuthenticated } = useAuth() || {};
  const { refreshOrders } = useOrders() || {};
  const { refreshNotifications } = useNotifications() || {};

  const [requirements, setRequirements] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");

  const loadData = useCallback(async () => {
    const token = localStorage.getItem("access_token");
    if (!token || !isAuthenticated) {
      setRequirements([]);
      setQuotations([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [reqsRes, quotesRes] = await Promise.all([
        member3Service.fetchRequirements(),
        member3Service.fetchMyQuotations({}),
      ]);

      const reqList = Array.isArray(reqsRes) ? reqsRes : reqsRes?.results || [];
      const quoteList = Array.isArray(quotesRes)
        ? quotesRes
        : quotesRes?.results || [];

      setRequirements(reqList.map(formatBackendRequirement));
      setQuotations(quoteList.map(formatBackendQuotation));
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err?.response?.data?.error ||
          "Could not load requirements and quotations."
      );
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadData();
  }, [loadData, user?.id, user?.role]);

  const addRequirement = useCallback(
    async (newReqData) => {
      const saved = await member3Service.createRequirement({
        title: newReqData.title,
        description: newReqData.description,
        category: newReqData.category,
        budget: Number(newReqData.budget),
        quantity: Number(newReqData.quantity || 1),
        deadline: newReqData.requiredDate,
        delivery_address: newReqData.deliveryLocation,
        reference_image: newReqData.images?.[0] || null,
        reference_images: newReqData.images || [],
      });

      const mapped = formatBackendRequirement(saved);
      setRequirements((prev) => [mapped, ...prev]);
      if (refreshNotifications) refreshNotifications();
      return mapped;
    },
    [refreshNotifications]
  );

  const submitQuotation = useCallback(
    async (quoteData) => {
      const parsedReqId = Number(quoteData.requirementId);
      const saved = await member3Service.submitQuotation({
        requirement: parsedReqId,
        price: Number(quoteData.price),
        delivery_charge: Number(quoteData.deliveryCharge || 0),
        estimated_delivery_date: quoteData.estimatedCompletionDate,
        estimated_production_time: quoteData.productionTime || "",
        materials_required: quoteData.materials || "",
        additional_notes: quoteData.terms || "",
        description: quoteData.description || "",
      });

      const formatted = formatBackendQuotation(saved);
      setQuotations((prev) => [formatted, ...prev]);
      setRequirements((prev) =>
        prev.map((req) =>
          req.id === String(parsedReqId)
            ? { ...req, status: "Quotations Received", rawStatus: "quoted" }
            : req
        )
      );
      if (refreshNotifications) refreshNotifications();
      return formatted;
    },
    [refreshNotifications]
  );

  const acceptQuotation = useCallback(
    async (quotationId) => {
      const res = await member3Service.decideQuotation(quotationId, "accept");
      await loadData();
      if (refreshOrders) await refreshOrders();
      if (refreshNotifications) await refreshNotifications();
      return res;
    },
    [loadData, refreshOrders, refreshNotifications]
  );

  const declineQuotation = useCallback(
    async (quotationId) => {
      const res = await member3Service.decideQuotation(quotationId, "reject");
      await loadData();
      if (refreshNotifications) await refreshNotifications();
      return res;
    },
    [loadData, refreshNotifications]
  );

  const cancelRequirement = useCallback(
    async (reqId) => {
      await member3Service.cancelRequirement(reqId);
      await loadData();
    },
    [loadData]
  );

  const getQuotationsByRequirementId = useCallback(
    (reqId) => quotations.filter((q) => String(q.requirementId) === String(reqId)),
    [quotations]
  );

  const getRequirementById = useCallback(
    (reqId) => requirements.find((r) => String(r.id) === String(reqId)),
    [requirements]
  );

  const getQuotationById = useCallback(
    (quoteId) => quotations.find((q) => String(q.id) === String(quoteId)),
    [quotations]
  );

  const value = useMemo(
    () => ({
      requirements,
      quotations,
      loading,
      error,
      activeRole: user?.role || "customer",
      selectedCategory,
      setSelectedCategory,
      searchQuery,
      setSearchQuery,
      refreshRequirements: loadData,
      addRequirement,
      submitQuotation,
      acceptQuotation,
      declineQuotation,
      cancelRequirement,
      getQuotationsByRequirementId,
      getRequirementById,
      getQuotationById,
    }),
    [
      requirements,
      quotations,
      loading,
      error,
      user?.role,
      selectedCategory,
      searchQuery,
      loadData,
      addRequirement,
      submitQuotation,
      acceptQuotation,
      declineQuotation,
      cancelRequirement,
      getQuotationsByRequirementId,
      getRequirementById,
      getQuotationById,
    ]
  );

  return (
    <RequirementQuotationContext.Provider value={value}>
      {children}
    </RequirementQuotationContext.Provider>
  );
}

export function useRequirementQuotation() {
  const context = useContext(RequirementQuotationContext);
  if (!context) {
    throw new Error(
      "useRequirementQuotation must be used within a RequirementQuotationProvider"
    );
  }
  return context;
}

export const useRequirements = useRequirementQuotation;
