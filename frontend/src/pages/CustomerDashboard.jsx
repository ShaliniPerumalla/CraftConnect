import { useMemo, useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Heart,
  ShoppingBag,
  Package,
  Pencil,
  LogOut,
  ChevronRight,
  Sparkles,
  Star,
  CreditCard,
  MessageSquare,
  Bell,
  Settings,
  Menu,
  X,
  CheckCheck,
  Trash2,
  Truck,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

import { useWishlist } from "../context/WishlistContext";
import { useCart } from "../context/CartContext";
import { useOrders } from "../context/OrdersContext";
import { useRequirements } from "../context/RequirementsContext";
import { useReviews } from "../context/ReviewContext";
import { useCrafts } from "../context/CraftsContext";
import { useChat } from "../context/ChatContext";
import { useNotifications } from "../context/NotificationContext";
import useAuth from "../hooks/useAuth";
import { getCurrentUser } from "../services/authService";

import ReviewForm from "../components/Reviews/ReviewForm";
import ProductionTrackingPanel from "../components/orders/ProductionTrackingPanel";
import PaymentsPanel from "../components/payments/PaymentsPanel";
import RazorpayCheckoutButton from "../components/payments/RazorpayCheckoutButton";
import ChatWorkspace from "../components/chat/ChatWorkspace";
import NotificationItem from "../components/notifications/NotificationItem";
import AccountSettingsPanel from "../components/account/AccountSettingsPanel";

export default function CustomerDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const { user, logout, clearAuthStorage } = useAuth() || {};
  const { wishlist = [], wishlistCount = 0 } = useWishlist();
  const { cartItems = [], subtotal: cartSubtotal = 0 } = useCart();
  const { orders = [], refreshOrders } = useOrders() || {};
  const { requirements = [] } = useRequirements();
  const { getCustomerReviews } = useReviews() || {};
  const { creators = [] } = useCrafts() || {};
  const { totalUnreadCount: chatUnreadCount = 0 } = useChat() || {};
  const {
    notifications = [],
    unreadCount: unreadNotifCount = 0,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearNotifications,
  } = useNotifications() || {};

  const [customerInfo, setCustomerInfo] = useState({
    name: user?.name || user?.username || "Customer",
    email: user?.email || "",
    phone: user?.phone || "",
    city: user?.city || "",
    state: user?.state || "",
    address: user?.address || "",
    pincode: user?.pincode || "",
    avatar: user?.avatar || "",
  });

  const [activeTab, setActiveTab] = useState(() => searchParams.get("tab") || "overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [expandedTrackOrderId, setExpandedTrackOrderId] = useState(null);

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab && paramTab !== activeTab) {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  useEffect(() => {
    getCurrentUser()
      .then((remote) => {
        if (remote && remote.id) {
          setCustomerInfo({
            name: remote.name || remote.first_name || user?.name || "Customer",
            email: remote.email || user?.email || "",
            phone: remote.phone || "",
            city: remote.city || "",
            state: remote.state || "",
            address: remote.address || "",
            pincode: remote.pincode || "",
            avatar: remote.avatar || "",
          });
        }
      })
      .catch(() => {});
  }, [user?.id]);

  const cartCount = useMemo(
    () => cartItems?.reduce((sum, item) => sum + Number(item.quantity || 0), 0) || 0,
    [cartItems]
  );

  const customerReviews = useMemo(() => {
    if (typeof getCustomerReviews === "function") {
      return getCustomerReviews(user);
    }
    return [];
  }, [getCustomerReviews, user]);

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    setMobileNavOpen(false);
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const sidebarItems = [
    { id: "overview", label: "Overview", icon: User },
    { id: "orders", label: "My Orders", icon: Package, badge: orders.length || null },
    { id: "wishlist", label: "Liked Crafts", icon: Heart, badge: wishlistCount || null },
    { id: "reviews", label: "Creator Reviews", icon: Star, badge: customerReviews.length || null },
    { id: "cart", label: "Shopping Cart", icon: ShoppingBag, badge: cartCount || null },
    { id: "requirements", label: "My Requirements", icon: Sparkles, badge: requirements.length || null },
    { id: "payments", label: "Payments", icon: CreditCard },
    { id: "conversations", label: "Conversations", icon: MessageSquare, badge: chatUnreadCount || null },
    { id: "notifications", label: "Notifications", icon: Bell, badge: unreadNotifCount || null },
    { id: "settings", label: "Account Settings", icon: Settings },
  ];

  const renderSidebarMenu = () => (
    <div className="bg-white border border-border rounded-3xl p-3 space-y-1 shadow-xs">
      <div className="px-3 py-3 mb-2 border-b border-border flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-ink text-cream flex items-center justify-center font-display text-lg overflow-hidden border border-border shrink-0">
          {customerInfo.avatar ? (
            <img src={customerInfo.avatar} alt={customerInfo.name} className="w-full h-full object-cover" />
          ) : (
            (customerInfo.name || "C").charAt(0).toUpperCase()
          )}
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-sm text-ink truncate">{customerInfo.name}</p>
          <p className="text-[11px] text-forest font-medium truncate">Customer Account</p>
        </div>
      </div>

      {sidebarItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => selectTab(item.id)}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm text-left transition-colors ${
              isActive
                ? "bg-cream text-ink font-semibold shadow-2xs"
                : "text-ink-soft hover:bg-cream/60 hover:text-ink"
            }`}
          >
            <Icon size={17} className={isActive ? "text-amber-dark shrink-0" : "shrink-0"} />
            <span className="flex-1 truncate">{item.label}</span>
            {item.badge > 0 && (
              <span className="ml-auto px-2 py-0.5 rounded-full bg-amber/15 text-amber-dark text-[10px] font-bold">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}

      <Link
        to="/customer/profile"
        className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm text-ink-soft hover:bg-cream/60 hover:text-ink transition-colors"
      >
        <Pencil size={17} className="shrink-0" />
        <span className="flex-1 truncate">My Profile &amp; Edit</span>
      </Link>

      <div className="h-px bg-border my-2" />

      <button
        type="button"
        onClick={handleLogout}
        className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm text-rose hover:bg-rose/5 transition-colors text-left"
      >
        <LogOut size={17} className="shrink-0" />
        <span>Logout</span>
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-cream font-body text-ink overflow-x-hidden flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {/* TOP MOBILE MENU BAR */}
        <div className="flex items-center justify-between gap-3 mb-6 lg:hidden">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-forest font-semibold">
              Customer Dashboard
            </p>
            <h1 className="font-display text-2xl text-ink">
              {sidebarItems.find((s) => s.id === activeTab)?.label || "Dashboard"}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white border border-border text-xs font-semibold text-ink shadow-2xs"
          >
            {mobileNavOpen ? <X size={16} /> : <Menu size={16} />}
            <span>{mobileNavOpen ? "Close Menu" : "Menu"}</span>
          </button>
        </div>

        {mobileNavOpen && <div className="mb-6 lg:hidden">{renderSidebarMenu()}</div>}

        <div className="grid lg:grid-cols-[260px_1fr] gap-6 lg:gap-8 items-start">
          <aside className="hidden lg:block sticky top-24">{renderSidebarMenu()}</aside>

          <section className="min-w-0 space-y-6">
            {/* OVERVIEW TAB */}
            {activeTab === "overview" && (
              <>
                <div className="bg-ink text-cream rounded-3xl p-6 sm:p-8 relative overflow-hidden">
                  <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-amber font-semibold">
                        Customer Dashboard
                      </p>
                      <h1 className="font-display text-3xl sm:text-4xl mt-1">
                        Welcome, {customerInfo.name}
                      </h1>
                      <p className="text-sm text-cream/70 mt-2 max-w-xl">
                        Track your handmade commissions, manage custom requirements, review your favorite creators, and handle payments.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5 shrink-0">
                      <Link
                        to="/customer/profile"
                        className="px-4 py-2.5 rounded-full bg-white/10 text-cream text-xs font-semibold hover:bg-white/20 transition"
                      >
                        View My Profile
                      </Link>
                      <Link
                        to="/explore"
                        className="px-5 py-2.5 rounded-full bg-cream text-ink text-xs font-semibold hover:bg-amber-light transition"
                      >
                        Explore Crafts
                      </Link>
                    </div>
                  </div>
                </div>

                {/* 4 CUSTOMER STAT CARDS */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
                  <button
                    type="button"
                    onClick={() => selectTab("orders")}
                    className="group min-w-0 text-left bg-white border border-border rounded-2xl p-4 sm:p-5 hover:border-amber/40 transition-all shadow-sm"
                  >
                    <Package size={20} className="text-amber-dark" />
                    <p className="font-display text-2xl sm:text-3xl mt-3">{orders.length}</p>
                    <p className="text-xs text-ink-soft mt-1 truncate">My Orders</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectTab("wishlist")}
                    className="group min-w-0 text-left bg-white border border-border rounded-2xl p-4 sm:p-5 hover:border-rose/40 transition-all shadow-sm"
                  >
                    <Heart size={20} className="text-rose" />
                    <p className="font-display text-2xl sm:text-3xl mt-3">{wishlistCount}</p>
                    <p className="text-xs text-ink-soft mt-1 truncate">Liked Crafts</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectTab("reviews")}
                    className="group min-w-0 text-left bg-white border border-border rounded-2xl p-4 sm:p-5 hover:border-amber/40 transition-all shadow-sm"
                  >
                    <Star size={20} className="text-amber-dark fill-amber" />
                    <p className="font-display text-2xl sm:text-3xl mt-3">{customerReviews.length}</p>
                    <p className="text-xs text-ink-soft mt-1 truncate">Creator Reviews</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectTab("cart")}
                    className="group min-w-0 text-left bg-white border border-border rounded-2xl p-4 sm:p-5 hover:border-forest/40 transition-all shadow-sm"
                  >
                    <ShoppingBag size={20} className="text-forest" />
                    <p className="font-display text-2xl sm:text-3xl mt-3">{cartCount}</p>
                    <p className="text-xs text-ink-soft mt-1 truncate">Shopping Cart</p>
                  </button>
                </div>

                {/* PERSONAL DETAILS SUMMARY */}
                <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">
                  <div className="flex items-center justify-between mb-5">
                    <h2 className="font-display text-2xl">Account Summary</h2>
                    <Link
                      to="/customer/profile"
                      className="text-xs font-semibold text-amber-dark hover:underline"
                    >
                      Edit Profile Details →
                    </Link>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                    <div className="p-3.5 rounded-2xl bg-cream border border-border">
                      <p className="text-ink-soft flex items-center gap-1.5"><User size={13} /> Name</p>
                      <p className="font-semibold text-sm mt-1 truncate">{customerInfo.name}</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-cream border border-border">
                      <p className="text-ink-soft flex items-center gap-1.5"><Mail size={13} /> Email</p>
                      <p className="font-semibold text-sm mt-1 truncate">{customerInfo.email}</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-cream border border-border">
                      <p className="text-ink-soft flex items-center gap-1.5"><Phone size={13} /> Phone</p>
                      <p className="font-semibold text-sm mt-1 truncate">{customerInfo.phone || "Not added"}</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-cream border border-border">
                      <p className="text-ink-soft flex items-center gap-1.5"><MapPin size={13} /> Location</p>
                      <p className="font-semibold text-sm mt-1 truncate">
                        {[customerInfo.city, customerInfo.state].filter(Boolean).join(", ") || "Not added"}
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* MY ORDERS TAB */}
            {activeTab === "orders" && (
              <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                      Orders &amp; Production Tracking
                    </p>
                    <h2 className="font-display text-3xl mt-1">My Orders ({orders.length})</h2>
                  </div>
                  <Link
                    to="/orders"
                    className="text-xs font-semibold text-amber-dark hover:underline"
                  >
                    Open full orders page →
                  </Link>
                </div>

                {orders.length === 0 ? (
                  <p className="text-sm text-ink-soft py-10 text-center">
                    No orders placed yet. Explore handmade crafts to place your first order.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {orders.map((order) => {
                      const orderId = order.id || order.orderNumber;
                      const isTrackingOpen = String(expandedTrackOrderId) === String(orderId);
                      const isPendingPay =
                        String(order.paymentStatus || order.payment_status || "").toLowerCase() === "pending" &&
                        String(order.rawStatus || order.status || "").toLowerCase() !== "cancelled";
                      return (
                        <div key={orderId} className="rounded-2xl border border-border overflow-hidden">
                          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <Link to={`/orders/${orderId}`} className="flex items-center gap-3.5 min-w-0 flex-1">
                              <img
                                src={order.image}
                                alt={order.craftName}
                                className="w-14 h-14 rounded-xl object-cover border border-border shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-sm truncate">
                                  #{order.orderNumber || orderId} — {order.craftName}
                                </p>
                                <p className="text-xs text-ink-soft mt-0.5">
                                  {order.production_stage_label || order.status} · Payment: {order.paymentStatus || order.payment_status || "Paid"}
                                </p>
                              </div>
                            </Link>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <span className="font-display text-lg">
                                ₹{Number(order.total || order.total_amount || 0).toLocaleString("en-IN")}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedTrackOrderId(isTrackingOpen ? null : orderId)
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border text-xs font-semibold hover:border-amber"
                              >
                                <Truck size={13} className="text-forest" />
                                {isTrackingOpen ? "Hide Tracking" : "Production Tracking"}
                              </button>
                              {isPendingPay && (
                                <RazorpayCheckoutButton
                                  orderId={order.backendId || order.id}
                                  orderNumber={order.orderNumber || orderId}
                                  amount={order.total || order.total_amount}
                                  label="Pay"
                                  onSuccess={() => refreshOrders?.()}
                                  onError={(msg) => alert(msg)}
                                />
                              )}
                            </div>
                          </div>

                          {isTrackingOpen && (
                            <div className="p-4 border-t border-border bg-cream/30">
                              <ProductionTrackingPanel
                                orderId={order.backendId || order.id}
                                initialOrder={order}
                                mode="customer"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* LIKED CRAFTS TAB */}
            {activeTab === "wishlist" && (
              <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-rose font-semibold">
                      Saved Collection
                    </p>
                    <h2 className="font-display text-3xl mt-1">Liked Crafts ({wishlistCount})</h2>
                  </div>
                  <Link to="/wishlist" className="text-xs font-semibold text-amber-dark hover:underline">
                    View full wishlist →
                  </Link>
                </div>
                {wishlist.length === 0 ? (
                  <p className="text-sm text-ink-soft py-10 text-center">No liked crafts saved yet.</p>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {wishlist.map((craft) => (
                      <Link key={craft.id} to={`/craft/${craft.id}`} className="group block">
                        <div className="aspect-square rounded-2xl overflow-hidden bg-cream border border-border">
                          <img
                            src={craft.image}
                            alt={craft.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                        </div>
                        <p className="text-sm font-medium mt-2 truncate">{craft.name}</p>
                        <p className="font-display text-base">₹{Number(craft.price || 0).toLocaleString("en-IN")}</p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* CREATOR REVIEWS TAB */}
            {activeTab === "reviews" && (
              <div className="space-y-6">
                <ReviewForm creators={creators} orders={orders} />
                <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">
                  <h2 className="font-display text-2xl mb-4">Your Submitted Reviews ({customerReviews.length})</h2>
                  {customerReviews.length === 0 ? (
                    <p className="text-sm text-ink-soft">No reviews submitted yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {customerReviews.map((rev) => (
                        <div key={rev.id} className="p-4 rounded-2xl bg-cream/50 border border-border">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-sm">{rev.creatorName}</span>
                            <span className="text-xs text-amber-dark font-bold">{rev.rating}★</span>
                          </div>
                          <p className="text-xs text-ink-soft mt-1">{rev.review}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SHOPPING CART TAB */}
            {activeTab === "cart" && (
              <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="font-display text-3xl">Shopping Cart ({cartCount})</h2>
                  <div className="flex gap-2">
                    <Link to="/cart" className="px-4 py-2 rounded-full border border-border text-xs font-semibold">
                      Manage Cart
                    </Link>
                    {cartItems.length > 0 && (
                      <Link to="/checkout" className="px-5 py-2 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark">
                        Proceed to Checkout
                      </Link>
                    )}
                  </div>
                </div>
                {cartItems.length === 0 ? (
                  <p className="text-sm text-ink-soft py-8 text-center">Your cart is currently empty.</p>
                ) : (
                  <div className="space-y-3">
                    {cartItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-cream/40 p-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <img src={item.image} alt={item.name} className="w-14 h-14 rounded-xl object-cover border border-border shrink-0" />
                          <div className="min-w-0">
                            <p className="font-semibold text-sm truncate">{item.name}</p>
                            <p className="text-xs text-ink-soft">Qty: {item.quantity}</p>
                          </div>
                        </div>
                        <span className="font-display text-lg">₹{Number(item.price * item.quantity).toLocaleString("en-IN")}</span>
                      </div>
                    ))}
                    <div className="flex justify-between pt-4 border-t border-border font-semibold">
                      <span>Subtotal</span>
                      <span className="font-display text-2xl text-forest">₹{Number(cartSubtotal || 0).toLocaleString("en-IN")}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* MY REQUIREMENTS TAB */}
            {activeTab === "requirements" && (
              <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="font-display text-3xl">My Requirements ({requirements.length})</h2>
                  <Link to="/requirements" className="px-5 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark">
                    Post Requirement / Compare Quotes
                  </Link>
                </div>
                {requirements.length === 0 ? (
                  <p className="text-sm text-ink-soft py-8 text-center">No custom requirements submitted yet.</p>
                ) : (
                  <div className="space-y-3">
                    {requirements.map((req) => (
                      <div key={req.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-cream/40 p-4">
                        <div>
                          <span className="text-[11px] font-semibold uppercase text-forest">{req.status}</span>
                          <p className="font-display text-lg">{req.title}</p>
                          <p className="text-xs text-ink-soft">Budget: ₹{Number(req.budget || 0).toLocaleString("en-IN")} · Qty: {req.quantity}</p>
                        </div>
                        <Link to="/requirements?tab=dashboard" className="px-4 py-2 rounded-full border border-border bg-white text-xs font-semibold hover:border-amber">
                          View Quotations
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* PAYMENTS TAB */}
            {activeTab === "payments" && <PaymentsPanel role="customer" />}

            {/* CONVERSATIONS TAB */}
            {activeTab === "conversations" && <ChatWorkspace role="customer" embedded />}

            {/* NOTIFICATIONS TAB */}
            {activeTab === "notifications" && (
              <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-3xl">Notifications ({unreadNotifCount} unread)</h2>
                  <div className="flex gap-2">
                    <button type="button" onClick={markAllAsRead} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-border text-xs font-semibold">
                      <CheckCheck size={14} /> Mark all read
                    </button>
                    <button type="button" onClick={clearNotifications} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-rose/30 text-rose text-xs font-semibold">
                      <Trash2 size={14} /> Clear all
                    </button>
                  </div>
                </div>
                {notifications.length === 0 ? (
                  <p className="text-sm text-ink-soft py-8 text-center">No notifications right now.</p>
                ) : (
                  <div className="space-y-3">
                    {notifications.map((notif, idx) => (
                      <NotificationItem key={notif.id} notification={notif} index={idx} onRead={markAsRead} onDelete={deleteNotification} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ACCOUNT SETTINGS TAB */}
            {activeTab === "settings" && (
              <AccountSettingsPanel
                roleLabel="Customer"
                onLogout={handleLogout}
                onForceRedirectLogin={() => {
                  if (clearAuthStorage) clearAuthStorage();
                  navigate("/login");
                }}
              />
            )}
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
