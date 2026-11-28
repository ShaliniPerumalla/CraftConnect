import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import useAuth from "../hooks/useAuth";
import {
  addCartItem,
  clearRemoteCart,
  fetchCart,
  removeCartItem,
  updateCartItem,
} from "../services/marketplaceService";

const CartContext = createContext(null);

function normalizeCartItem(entry) {
  const prod = entry.product_details || entry;
  return {
    id: String(prod.id || entry.product),
    productId: Number(prod.id || entry.product),
    name: prod.name || "Craft",
    price: Number(prod.price) || 0,
    stock: Number(prod.stock ?? 0),
    image: prod.image || "/botanical-wall-art.jpg",
    creator: prod.creator || "",
    creatorId: prod.creatorId ? String(prod.creatorId) : "",
    quantity: Number(entry.quantity || 1),
  };
}

export function CartProvider({ children }) {
  const { user, isAuthenticated } = useAuth() || {};
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadCart = useCallback(async () => {
    const token = localStorage.getItem("access_token");
    if (!token || !isAuthenticated || user?.role === "creator") {
      setCartItems([]);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchCart();
      setCartItems((data?.items || []).map(normalizeCartItem));
    } catch {
      setCartItems([]);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    loadCart();
  }, [loadCart, user?.id]);

  async function addToCart(craft, quantity = 1) {
    if (!craft || !craft.id) return;
    const safeQuantity = Math.max(1, Number(quantity) || 1);
    const token = localStorage.getItem("access_token");

    if (token && isAuthenticated) {
      const data = await addCartItem(Number(craft.id), safeQuantity);
      setCartItems((data?.items || []).map(normalizeCartItem));
      return;
    }

    // Guest browsing fallback before login
    setCartItems((previousItems) => {
      const existingItem = previousItems.find((item) => String(item.id) === String(craft.id));
      if (existingItem) {
        return previousItems.map((item) =>
          String(item.id) === String(craft.id)
            ? { ...item, quantity: item.quantity + safeQuantity }
            : item
        );
      }
      return [...previousItems, { ...craft, id: String(craft.id), quantity: safeQuantity }];
    });
  }

  async function removeFromCart(craftId) {
    const token = localStorage.getItem("access_token");
    if (token && isAuthenticated) {
      const data = await removeCartItem(Number(craftId));
      setCartItems((data?.items || []).map(normalizeCartItem));
      return;
    }
    setCartItems((previousItems) =>
      previousItems.filter((item) => String(item.id) !== String(craftId))
    );
  }

  async function updateQuantity(craftId, quantity) {
    const newQuantity = Number(quantity);
    if (!Number.isFinite(newQuantity) || newQuantity <= 0) {
      return removeFromCart(craftId);
    }
    const token = localStorage.getItem("access_token");
    if (token && isAuthenticated) {
      const data = await updateCartItem(Number(craftId), newQuantity);
      setCartItems((data?.items || []).map(normalizeCartItem));
      return;
    }
    setCartItems((previousItems) =>
      previousItems.map((item) =>
        String(item.id) === String(craftId) ? { ...item, quantity: newQuantity } : item
      )
    );
  }

  async function increaseQuantity(craftId) {
    const target = cartItems.find((i) => String(i.id) === String(craftId));
    if (!target) return;
    await updateQuantity(craftId, target.quantity + 1);
  }

  async function decreaseQuantity(craftId) {
    const target = cartItems.find((i) => String(i.id) === String(craftId));
    if (!target) return;
    await updateQuantity(craftId, target.quantity - 1);
  }

  async function clearCart() {
    const token = localStorage.getItem("access_token");
    if (token && isAuthenticated) {
      try {
        await clearRemoteCart();
      } catch {
        // ignore if already cleared during checkout
      }
    }
    setCartItems([]);
  }

  const totalItems = useMemo(
    () => cartItems.reduce((total, item) => total + Number(item.quantity || 0), 0),
    [cartItems]
  );

  const subtotal = useMemo(
    () =>
      cartItems.reduce(
        (total, item) => total + Number(item.price || 0) * Number(item.quantity || 0),
        0
      ),
    [cartItems]
  );

  const deliveryFee = subtotal === 0 ? 0 : subtotal >= 999 ? 0 : 79;
  const total = subtotal + deliveryFee;

  return (
    <CartContext.Provider
      value={{
        cartItems,
        loading,
        refreshCart: loadCart,
        addToCart,
        removeFromCart,
        updateQuantity,
        increaseQuantity,
        decreaseQuantity,
        clearCart,
        totalItems,
        subtotal,
        deliveryFee,
        total,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used inside a CartProvider.");
  }
  return context;
}
