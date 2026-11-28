import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  fetchReviews as apiFetchReviews,
  createReview as apiCreateReview,
} from "../services/member4Service";
import useAuth from "../hooks/useAuth";

const ReviewContext = createContext(null);

export function ReviewProvider({ children }) {
  const { user, isAuthenticated } = useAuth() || {};

  const [reviews, setReviews] = useState({});
  const [allReviews, setAllReviews] = useState([]);
  const [loading, setLoading] = useState(false);

  // Load reviews from real API
  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetchReviews();
      if (Array.isArray(data)) {
        const normalized = data.map((r) => {
          const cId = String(r.creator?.id || r.creator || "");
          return {
            id: String(r.id),
            creatorId: cId,
            creatorName: r.creator?.name || r.creator?.username || `Creator #${cId}`,
            productId: r.product ? String(r.product) : null,
            productTitle: r.product_title || "",
            customerId: r.customer?.id || r.customer,
            customerUsername: r.customer?.username,
            customerName: r.customer?.name || r.customer?.username || "Verified Customer",
            rating: Number(r.rating || 5),
            review: r.comment,
            orderNumber: r.order_number,
            orderId: r.order,
            createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
          };
        });
        setAllReviews(normalized);

        const grouped = {};
        normalized.forEach((item) => {
          if (!item.creatorId) return;
          if (!grouped[item.creatorId]) grouped[item.creatorId] = [];
          grouped[item.creatorId].push(item);
        });
        setReviews(grouped);
      }
    } catch (err) {
      console.warn("apiFetchReviews failed:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews, isAuthenticated]);

  function getCreatorReviews(creatorId) {
    if (!creatorId) return [];
    return reviews[creatorId] || reviews[String(creatorId)] || [];
  }

  function getProductReviews(productId, creatorUserId = null) {
    if (!productId) return [];
    const exact = allReviews.filter((r) => r.productId && String(r.productId) === String(productId));
    if (exact.length > 0) return exact;
    if (creatorUserId) {
      return allReviews.filter((r) => String(r.creatorId) === String(creatorUserId) && !r.productId);
    }
    return [];
  }

  function getCustomerReviews(filterUser = user) {
    const list = [];
    Object.entries(reviews || {}).forEach(([creatorId, reviewArr]) => {
      if (Array.isArray(reviewArr)) {
        reviewArr.forEach((r) => {
          if (
            (filterUser?.id && (r.customerId === filterUser.id || r.customer?.id === filterUser.id)) ||
            (filterUser?.username && (r.customerUsername === filterUser.username || r.customerName === filterUser.username)) ||
            r.customerName === "You" ||
            (filterUser?.name && r.customerName === filterUser.name)
          ) {
            list.push({ ...r, creatorId });
          }
        });
      }
    });
    return list;
  }

  async function addReview({
    creatorId,
    productId,
    orderId,
    customerName = "You",
    rating,
    review,
  }) {
    const trimmedReview = (review || "").trim();
    if (!rating || !trimmedReview) return false;

    const payload = {
      rating: Number(rating),
      comment: trimmedReview,
    };
    if (orderId) payload.order = orderId;
    if (productId) payload.product = productId;
    if (!orderId && !productId && creatorId) payload.creator_id = creatorId;

    const apiRes = await apiCreateReview(payload);
    const cId = String(creatorId || apiRes?.creator?.id || apiRes?.creator || "");
    const newReview = {
      id: String(apiRes.id),
      creatorId: cId,
      creatorName: apiRes?.creator?.name || apiRes?.creator?.username || `Creator #${cId}`,
      productId: apiRes?.product ? String(apiRes.product) : productId ? String(productId) : null,
      productTitle: apiRes?.product_title || "",
      orderId: apiRes?.order || orderId,
      orderNumber: apiRes?.order_number,
      customerId: user?.id || apiRes?.customer?.id,
      customerUsername: user?.username || apiRes?.customer?.username,
      customerName: user?.name || user?.username || customerName,
      rating: Number(apiRes?.rating || rating),
      review: apiRes?.comment || trimmedReview,
      createdAt: Date.now(),
    };

    setAllReviews((prev) => [newReview, ...prev]);
    if (cId) {
      setReviews((current) => ({
        ...current,
        [cId]: [newReview, ...(current[cId] || [])],
      }));
    }

    return true;
  }

  function deleteReview(creatorId, reviewId) {
    setReviews((current) => ({
      ...current,
      [creatorId]: (current[creatorId] || []).filter((r) => r.id !== reviewId),
    }));
  }

  function getRatingSummary(creatorId) {
    const creatorReviews = reviews[creatorId] || reviews[String(creatorId)] || [];
    const totalReviews = creatorReviews.length;

    if (totalReviews === 0) {
      return {
        averageRating: 5.0,
        totalReviews: 0,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      };
    }

    const ratingSum = creatorReviews.reduce((sum, r) => sum + r.rating, 0);
    const averageRating = (ratingSum / totalReviews).toFixed(1);

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    creatorReviews.forEach((r) => {
      distribution[r.rating] = (distribution[r.rating] || 0) + 1;
    });

    return {
      averageRating: Number(averageRating),
      totalReviews,
      distribution,
    };
  }

  const value = {
    reviews,
    allReviews,
    loading,
    refreshReviews: loadReviews,

    getCreatorReviews,
    getProductReviews,
    getCustomerReviews,
    addReview,
    deleteReview,
    getRatingSummary,
  };

  return (
    <ReviewContext.Provider value={value}>
      {children}
    </ReviewContext.Provider>
  );
}

export function useReviews() {
  const context = useContext(ReviewContext);
  if (!context) {
    throw new Error("useReviews must be used inside a ReviewProvider");
  }
  return context;
}