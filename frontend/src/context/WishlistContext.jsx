import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import useAuth from "../hooks/useAuth";
import {
  fetchWishlist,
  removeWishlistItem,
  toggleWishlistItem,
} from "../services/marketplaceService";

const WishlistContext = createContext(null);

function normalizeWishlistItem(entry) {
  const prod = entry.product_details || entry;
  return {
    ...prod,
    id: String(prod.id || entry.product),
    price: Number(prod.price) || 0,
    image: prod.image || "/botanical-wall-art.jpg",
  };
}

export function WishlistProvider({ children }) {
  const { user, isAuthenticated } = useAuth() || {};
  const [wishlist, setWishlist] = useState([]);

  const loadWishlist = useCallback(async () => {
    const token = localStorage.getItem("access_token");
    if (!token || !isAuthenticated || user?.role === "creator") {
      setWishlist([]);
      return;
    }
    try {
      const data = await fetchWishlist();
      const list = Array.isArray(data) ? data : [];
      setWishlist(list.map(normalizeWishlistItem));
    } catch {
      setWishlist([]);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    loadWishlist();
  }, [loadWishlist, user?.id]);

  function isLiked(craftId) {
    return wishlist.some((item) => String(item.id) === String(craftId));
  }

  async function toggleWishlist(craft) {
    if (!craft || craft.id == null) return;
    const token = localStorage.getItem("access_token");
    if (token && isAuthenticated) {
      const res = await toggleWishlistItem(Number(craft.id));
      setWishlist((res?.items || []).map(normalizeWishlistItem));
      return;
    }

    setWishlist((prev) => {
      const exists = prev.some((i) => String(i.id) === String(craft.id));
      if (exists) return prev.filter((i) => String(i.id) !== String(craft.id));
      return [...prev, { ...craft, id: String(craft.id) }];
    });
  }

  async function addToWishlist(craft) {
    if (!isLiked(craft?.id)) {
      await toggleWishlist(craft);
    }
  }

  async function removeFromWishlist(craftId) {
    const token = localStorage.getItem("access_token");
    if (token && isAuthenticated) {
      const list = await removeWishlistItem(Number(craftId));
      setWishlist((Array.isArray(list) ? list : []).map(normalizeWishlistItem));
      return;
    }
    setWishlist((prev) => prev.filter((item) => String(item.id) !== String(craftId)));
  }

  function clearWishlist() {
    setWishlist([]);
  }

  return (
    <WishlistContext.Provider
      value={{
        wishlist,
        wishlistCount: wishlist.length,
        isLiked,
        addToWishlist,
        removeFromWishlist,
        toggleWishlist,
        clearWishlist,
        refreshWishlist: loadWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used inside a WishlistProvider");
  }
  return context;
}
