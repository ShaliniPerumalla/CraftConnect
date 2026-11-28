// src/pages/CustomerProfile.jsx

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
  Check,
  X,
  LogOut,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Star,
  CheckCircle,
  AlertCircle,
  Camera,
  Trash2,
  Loader2,
  CreditCard,
  MessageSquare,
  Bell,
  Settings,
  Menu,
  CheckCheck,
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
import { getCurrentUser, updateCurrentUser } from "../services/authService";
import {
  deleteMarketplaceImage,
  uploadMarketplaceImage,
} from "../services/marketplaceService";
import ReviewForm from "../components/Reviews/ReviewForm";
import ProductionTrackingPanel from "../components/orders/ProductionTrackingPanel";
import PaymentsPanel from "../components/payments/PaymentsPanel";
import RazorpayCheckoutButton from "../components/payments/RazorpayCheckoutButton";
import ChatWorkspace from "../components/chat/ChatWorkspace";
import NotificationItem from "../components/notifications/NotificationItem";
import AccountSettingsPanel from "../components/account/AccountSettingsPanel";

const PROFILE_STORAGE_KEY = "craftconnect_customer_profile";

const defaultProfile = {
  name: "CraftConnect Customer",
  email: "customer@example.com",
  phone: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
};

export default function CustomerProfile() {
  // ======================================================
  // CONTEXTS & AUTH
  // ======================================================

  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const { user, refreshUser, logout, clearAuthStorage } = useAuth() || {};

  const { wishlist = [], wishlistCount = 0 } = useWishlist();

  const { cartItems = [], subtotal: cartSubtotal = 0 } = useCart();

  const ordersContext = useOrders();

  const orders = ordersContext?.orders || [];
  const refreshOrders = ordersContext?.refreshOrders;

  const { requirements = [] } = useRequirements();

  const { reviews = {}, getCustomerReviews } = useReviews() || {};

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

  // ======================================================
  // PROFILE STATE
  // ======================================================

  const [profile, setProfile] = useState(() => {
    try {
      const savedProfile = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (savedProfile) {
        const parsedProfile = JSON.parse(savedProfile);
        return {
          ...defaultProfile,
          ...parsedProfile,
        };
      }
    } catch (error) {
      console.error("Could not load customer profile:", error);
    }

    return {
      ...defaultProfile,
      name: user?.name || defaultProfile.name,
      email: user?.email || defaultProfile.email,
    };
  });

  const [editMode, setEditMode] = useState(false);
  const [editData, setEditData] = useState(profile);
  const [activeSection, setActiveSection] = useState(() => searchParams.get("tab") || "overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [expandedTrackOrderId, setExpandedTrackOrderId] = useState(null);

  const [loadingProfile, setLoadingProfile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [avatarPreview, setAvatarPreview] = useState("");

  // Sync with remote backend user & customer profile on mount
  useEffect(() => {
    async function loadRemoteProfile() {
      const token = localStorage.getItem("access_token");
      if (!token) return;
      setLoadingProfile(true);
      try {
        const remote = await getCurrentUser();
        if (remote) {
          const loaded = {
            name: remote.name || remote.first_name || user?.name || defaultProfile.name,
            email: remote.email || user?.email || defaultProfile.email,
            phone: remote.phone || "",
            address: remote.address || "",
            city: remote.city || "",
            state: remote.state || "",
            pincode: remote.pincode || "",
            avatar: remote.avatar || "",
          };
          setProfile(loaded);
          setEditData(loaded);
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(loaded));
        }
      } catch (e) {
        console.warn("Could not load remote profile:", e);
      } finally {
        setLoadingProfile(false);
      }
    }
    loadRemoteProfile();
  }, [user?.id]);

  // ======================================================
  // CART COUNT & REVIEWS
  // ======================================================

  const cartCount = useMemo(() => {
    return (
      cartItems?.reduce(
        (total, item) => total + Number(item.quantity || 0),
        0
      ) || 0
    );
  }, [cartItems]);

  const customerReviews = useMemo(() => {
    if (typeof getCustomerReviews === "function") {
      return getCustomerReviews(user);
    }
    return [];
  }, [getCustomerReviews, reviews, user]);

  const reviewCount = customerReviews.length;

  // ======================================================
  // ORDER COUNT
  // ======================================================

  const orderCount = orders.length;

  // ======================================================
  // PROFILE INITIAL
  // ======================================================

  const profileInitial = profile.name
    ? profile.name.charAt(0).toUpperCase()
    : "C";

  // ======================================================
  // HANDLE EDIT
  // ======================================================

  function startEditing() {
    setEditData(profile);
    setEditMode(true);
    setSaveError(null);
    setSaveSuccess(false);
  }

  function cancelEditing() {
    setEditData(profile);
    setEditMode(false);
    setSaveError(null);
  }

  function handleEditChange(event) {
    const { name, value } = event.target;

    setEditData((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // ======================================================
  // SAVE PROFILE (PERSISTS TO DJANGO BACKEND & LOCALSTORAGE)
  // ======================================================

  async function handleAvatarUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const previewUrl = URL.createObjectURL(file);
    setAvatarPreview(previewUrl);
    setAvatarUploading(true);
    setAvatarProgress(0);
    setSaveError(null);

    try {
      const uploaded = await uploadMarketplaceImage(file, {
        folder: "profiles",
        onProgress: (pct) => setAvatarProgress(pct),
      });
      if (uploaded?.url) {
        const previousUrl = profile.avatar;
        await updateCurrentUser({ avatar: uploaded.url });
        const nextProfile = { ...profile, avatar: uploaded.url };
        setProfile(nextProfile);
        setEditData((prev) => ({ ...prev, avatar: uploaded.url }));
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
        if (refreshUser) await refreshUser();
        if (previousUrl && previousUrl !== uploaded.url) {
          deleteMarketplaceImage({ url: previousUrl }).catch(() => {});
        }
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    } catch (err) {
      setSaveError(
        err?.response?.data?.error || err?.message || "Could not upload profile photo."
      );
    } finally {
      URL.revokeObjectURL(previewUrl);
      setAvatarPreview("");
      setAvatarUploading(false);
      setAvatarProgress(0);
    }
  }

  async function handleRemoveAvatar() {
    if (!profile.avatar) return;
    setAvatarUploading(true);
    setSaveError(null);
    const oldAvatar = profile.avatar;
    try {
      await updateCurrentUser({ avatar: "" });
      await deleteMarketplaceImage({ url: oldAvatar }).catch(() => {});
      const nextProfile = { ...profile, avatar: "" };
      setProfile(nextProfile);
      setEditData((prev) => ({ ...prev, avatar: "" }));
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
      if (refreshUser) await refreshUser();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      setSaveError(err?.response?.data?.error || "Failed to remove profile picture.");
    } finally {
      setAvatarUploading(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(false);

    const updatedProfile = {
      ...editData,
      name: editData.name.trim() || "CraftConnect Customer",
    };

    try {
      await updateCurrentUser({
        name: updatedProfile.name,
        phone: updatedProfile.phone,
        city: updatedProfile.city,
        state: updatedProfile.state,
        pincode: updatedProfile.pincode,
        address: updatedProfile.address,
        avatar: updatedProfile.avatar ?? "",
      });

      if (refreshUser) {
        await refreshUser();
      }

      setProfile(updatedProfile);
      localStorage.setItem(
        PROFILE_STORAGE_KEY,
        JSON.stringify(updatedProfile)
      );
      setSaveSuccess(true);
      setEditMode(false);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (error) {
      console.error("Could not save customer profile:", error);
      setSaveError(
        error?.response?.data?.error ||
          "Could not save profile changes. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  // ======================================================
  // LOGOUT
  // ======================================================

  function handleLogout() {
    const confirmed = window.confirm("Are you sure you want to logout?");
    if (!confirmed) {
      return;
    }

    if (logout) {
      logout();
    } else {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      localStorage.removeItem("craftconnect_user");
      localStorage.removeItem("makermatch_user");
    }

    window.location.href = "/login";
  }

  // ======================================================
  // FORMAT ORDER STATUS
  // ======================================================

  function getOrderStatus(order) {
    return (
      order?.status ||
      order?.orderStatus ||
      "Processing"
    );
  }

  // ======================================================
  // STATUS STYLE
  // ======================================================

  function getStatusClass(status) {
    const normalized =
      String(status).toLowerCase();

    if (
      normalized.includes("delivered") ||
      normalized.includes("complete")
    ) {
      return "bg-forest/10 text-forest-dark";
    }

    if (
      normalized.includes("cancel") ||
      normalized.includes("failed")
    ) {
      return "bg-rose/10 text-rose-dark";
    }

    return "bg-amber/10 text-amber-dark";
  }

  // ======================================================
  // RENDER
  // ======================================================

  function selectSection(sectionId) {
    setMobileNavOpen(false);
    if (sectionId === "edit-profile") {
      setActiveSection("overview");
      startEditing();
      return;
    }
    setEditMode(false);
    setActiveSection(sectionId);
    setSearchParams({ tab: sectionId }, { replace: true });
  }

  return (
    <div className="min-h-screen bg-cream font-body text-ink overflow-x-hidden">

      <Navbar />

      {/* ==================================================
          HERO / PROFILE HEADER
      ================================================== */}

      <section className="relative overflow-hidden border-b border-border">

        {/* Decorative background */}
        <div className="absolute -top-32 -right-32 w-80 h-80 rounded-full bg-amber-light/20 blur-3xl pointer-events-none" />

        <div className="absolute -bottom-32 -left-32 w-80 h-80 rounded-full bg-forest/10 blur-3xl pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">

            {/* PROFILE IDENTITY */}

            <div className="flex items-center gap-4 sm:gap-6 min-w-0 flex-1">

              {/* Avatar */}

              <div className="relative shrink-0">

                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-ink text-cream flex items-center justify-center shadow-lg overflow-hidden border-2 border-white">
                  {avatarPreview || profile.avatar ? (
                    <img
                      src={avatarPreview || profile.avatar}
                      alt={profile.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-4xl sm:text-5xl">
                      {profileInitial}
                    </span>
                  )}
                  {avatarUploading && (
                    <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center text-white text-[10px] font-semibold">
                      <Loader2 size={18} className="animate-spin mb-1" />
                      {avatarProgress}%
                    </div>
                  )}
                </div>

                <label
                  title="Upload profile picture"
                  className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-forest text-white flex items-center justify-center border-4 border-cream cursor-pointer hover:bg-amber-dark transition-colors"
                >
                  <Camera size={13} />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleAvatarUpload}
                    disabled={avatarUploading}
                    className="hidden"
                  />
                </label>

                {profile.avatar && !avatarUploading && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    title="Remove profile picture"
                    className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-white text-rose-600 border border-border shadow-sm flex items-center justify-center hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 size={12} />
                  </button>
                )}

              </div>

              {/* Name */}

              <div className="min-w-0 flex-1">

                <div className="flex items-center gap-2 mb-1">

                  <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                    Customer My Profile
                  </p>

                </div>

                <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl break-words">
                  {profile.name}
                </h1>

                <p className="text-sm text-ink-soft mt-1.5">
                  Personal details, orders, saved crafts, and account settings.
                </p>

              </div>

            </div>

            {/* EDIT BUTTON */}

            {!editMode && (
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link
                  to="/customer/dashboard"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-3 rounded-full border border-border bg-white text-ink text-sm font-medium hover:border-amber transition-all shadow-sm whitespace-nowrap"
                >
                  Open Dashboard
                </Link>
                <button
                  type="button"
                  onClick={startEditing}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-3 rounded-full bg-ink text-cream text-sm font-medium hover:bg-amber-dark transition-all shadow-sm whitespace-nowrap"
                >
                  <Pencil size={15} />
                  Edit profile
                </button>
              </div>
            )}

          </div>

        </div>

      </section>

      {/* ==================================================
          MAIN CONTENT
      ================================================== */}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">

        {/* ==================================================
            STAT CARDS
        ================================================== */}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 mb-8">

          {/* ORDERS */}

          <button
            type="button"
            onClick={() => selectSection("orders")}
            className="group min-w-0 text-left bg-white border border-border rounded-2xl p-4 sm:p-5 hover:border-amber/40 hover:-translate-y-0.5 transition-all shadow-sm"
          >

            <div className="flex items-start justify-between">

              <div className="w-10 h-10 rounded-xl bg-amber-light/25 flex items-center justify-center shrink-0">
                <Package
                  size={19}
                  className="text-amber-dark"
                />
              </div>

              <ChevronRight
                size={16}
                className="text-border group-hover:text-amber transition-colors shrink-0"
              />

            </div>

            <p className="font-display text-2xl mt-4 sm:mt-5">
              {orderCount}
            </p>

            <p className="text-xs text-ink-soft mt-1 truncate">
              Orders
            </p>

          </button>

          {/* WISHLIST */}

          <button
            type="button"
            onClick={() => selectSection("wishlist")}
            className="group min-w-0 text-left bg-white border border-border rounded-2xl p-4 sm:p-5 hover:border-rose/30 hover:-translate-y-0.5 transition-all shadow-sm"
          >

            <div className="flex items-start justify-between">

              <div className="w-10 h-10 rounded-xl bg-rose/10 flex items-center justify-center shrink-0">
                <Heart
                  size={19}
                  className="text-rose"
                />
              </div>

              <ChevronRight
                size={16}
                className="text-border group-hover:text-rose transition-colors shrink-0"
              />

            </div>

            <p className="font-display text-2xl mt-4 sm:mt-5">
              {wishlistCount}
            </p>

            <p className="text-xs text-ink-soft mt-1 truncate">
              Liked crafts
            </p>

          </button>

          {/* REVIEWS */}

          <button
            type="button"
            onClick={() => selectSection("reviews")}
            className="group min-w-0 text-left bg-white border border-border rounded-2xl p-4 sm:p-5 hover:border-amber/40 hover:-translate-y-0.5 transition-all shadow-sm"
          >

            <div className="flex items-start justify-between">

              <div className="w-10 h-10 rounded-xl bg-amber/15 flex items-center justify-center shrink-0">
                <Star
                  size={19}
                  className="text-amber-dark fill-amber"
                />
              </div>

              <ChevronRight
                size={16}
                className="text-border group-hover:text-amber transition-colors shrink-0"
              />

            </div>

            <p className="font-display text-2xl mt-4 sm:mt-5">
              {reviewCount}
            </p>

            <p className="text-xs text-ink-soft mt-1 truncate">
              Creator reviews
            </p>

          </button>

          {/* CART */}

          <button
            type="button"
            onClick={() => selectSection("cart")}
            className="group min-w-0 text-left bg-white border border-border rounded-2xl p-4 sm:p-5 hover:border-amber/40 hover:-translate-y-0.5 transition-all shadow-sm"
          >

            <div className="flex items-start justify-between">

              <div className="w-10 h-10 rounded-xl bg-forest/10 flex items-center justify-center shrink-0">
                <ShoppingBag
                  size={19}
                  className="text-forest-dark"
                />
              </div>

              <ChevronRight
                size={16}
                className="text-border group-hover:text-forest transition-colors shrink-0"
              />

            </div>

            <p className="font-display text-2xl mt-4 sm:mt-5">
              {cartCount}
            </p>

            <p className="text-xs text-ink-soft mt-1 truncate">
              Items in cart
            </p>

          </button>

        </div>

        {/* ==================================================
            CUSTOM REQUIREMENTS QUICK BANNER (MEMBER 3)
        ================================================== */}
        <div className="mb-8 bg-gradient-to-r from-amber/15 via-white to-forest/10 border border-border rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber/20 text-amber-dark flex items-center justify-center shrink-0">
              <Sparkles size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg text-ink">My Custom Requirements</h3>
                <span className="px-2 py-0.5 rounded-full bg-amber text-ink text-[11px] font-bold">
                  {requirements.length} Active
                </span>
              </div>
              <p className="text-xs text-ink-soft mt-0.5">
                Track custom order requirements, check received creator quotations, and compare offers.
              </p>
            </div>
          </div>

          <Link
            to="/requirements?tab=dashboard"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark transition-colors shrink-0"
          >
            <span>View Requirements & Quotes</span>
            <ChevronRight size={14} />
          </Link>
        </div>

        {/* MOBILE SIDEBAR TOGGLE */}
        <div className="mb-4 lg:hidden flex justify-end">
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-border text-xs font-semibold text-ink shadow-xs"
          >
            {mobileNavOpen ? <X size={15} /> : <Menu size={15} />}
            <span>{mobileNavOpen ? "Hide Menu" : "Account Menu"}</span>
          </button>
        </div>

        {/* ==================================================
            LAYOUT
        ================================================== */}

        <div className="grid lg:grid-cols-[250px_1fr] gap-6 lg:gap-8">

          {/* ==================================================
              SIDEBAR (12 OPTIONS)
          ================================================== */}

          <aside className={`${mobileNavOpen ? "block" : "hidden"} lg:block`}>

            <div className="bg-white border border-border rounded-2xl p-2 sticky top-24 space-y-0.5">

              <button
                type="button"
                onClick={() => selectSection("overview")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "overview"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <User size={17} />
                Overview
              </button>

              <button
                type="button"
                onClick={() => selectSection("orders")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "orders"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <Package size={17} />
                My Orders

                {orderCount > 0 && (
                  <span className="ml-auto text-xs font-semibold">
                    {orderCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => selectSection("wishlist")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "wishlist"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <Heart size={17} />
                Liked Crafts

                {wishlistCount > 0 && (
                  <span className="ml-auto text-xs text-rose font-semibold">
                    {wishlistCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => selectSection("reviews")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "reviews"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <Star size={17} />
                Creator Reviews

                {reviewCount > 0 && (
                  <span className="ml-auto text-xs text-amber-dark font-semibold">
                    {reviewCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => selectSection("cart")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "cart"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <ShoppingBag size={17} />
                Shopping Cart

                {cartCount > 0 && (
                  <span className="ml-auto text-xs text-amber-dark font-semibold">
                    {cartCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => selectSection("requirements")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "requirements"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <Sparkles size={17} />
                My Requirements

                {requirements.length > 0 && (
                  <span className="ml-auto text-xs text-amber-dark font-semibold">
                    {requirements.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => selectSection("payments")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "payments"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <CreditCard size={17} />
                Payments
              </button>

              <button
                type="button"
                onClick={() => selectSection("conversations")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "conversations"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <MessageSquare size={17} />
                Conversations

                {chatUnreadCount > 0 && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-amber/20 text-amber-dark text-[10px] font-bold">
                    {chatUnreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => selectSection("notifications")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "notifications"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <Bell size={17} />
                Notifications

                {unreadNotifCount > 0 && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-amber/20 text-amber-dark text-[10px] font-bold">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => selectSection("edit-profile")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  editMode
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <Pencil size={17} />
                Edit Profile
              </button>

              <button
                type="button"
                onClick={() => selectSection("settings")}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-left transition-colors ${
                  !editMode && activeSection === "settings"
                    ? "bg-cream text-ink font-semibold"
                    : "text-ink-soft hover:bg-cream"
                }`}
              >
                <Settings size={17} />
                Account Settings
              </button>

              <div className="h-px bg-border my-2" />

              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm text-rose-dark hover:bg-rose/5 transition-colors text-left"
              >
                <LogOut size={17} />
                Logout
              </button>

            </div>

          </aside>

          {/* ==================================================
              CONTENT
          ================================================== */}

          <section className="min-w-0 space-y-4">

            {/* Profile Save Feedback Alert */}
            {saveSuccess && (
              <div className="p-4 rounded-2xl bg-green-50 border border-green-200 text-green-700 text-sm flex items-center gap-2">
                <CheckCircle size={17} />
                <span>Your profile has been saved and synced with CraftConnect.</span>
              </div>
            )}

            {saveError && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
                <AlertCircle size={17} />
                <span>{saveError}</span>
              </div>
            )}

            {/* ==================================================
                EDIT PROFILE
            ================================================== */}

            {editMode ? (

              <form
                onSubmit={saveProfile}
                className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm"
              >

                <div className="flex items-start justify-between gap-4 mb-8">

                  <div>

                    <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                      Personal details
                    </p>

                    <h2 className="font-display text-3xl mt-2">
                      Edit your profile
                    </h2>

                    <p className="text-sm text-ink-soft mt-2">
                      Keep your CraftConnect information
                      up to date.
                    </p>

                  </div>

                  <button
                    type="button"
                    onClick={cancelEditing}
                    className="w-10 h-10 rounded-full bg-cream flex items-center justify-center text-ink-soft hover:text-ink transition-colors"
                    aria-label="Cancel editing"
                  >
                    <X size={18} />
                  </button>

                </div>

                <div className="grid sm:grid-cols-2 gap-5">

                  {/* NAME */}

                  <div>

                    <label
                      htmlFor="name"
                      className="block text-sm font-medium mb-2"
                    >
                      Full name
                    </label>

                    <div className="relative">

                      <User
                        size={17}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"
                      />

                      <input
                        id="name"
                        name="name"
                        type="text"
                        value={editData.name}
                        onChange={handleEditChange}
                        required
                        className="w-full rounded-xl border border-border bg-cream py-3 pl-11 pr-4 text-sm outline-none focus:border-amber transition-colors"
                      />

                    </div>

                  </div>

                  {/* EMAIL */}

                  <div>

                    <label
                      htmlFor="email"
                      className="block text-sm font-medium mb-2"
                    >
                      Email address
                    </label>

                    <div className="relative">

                      <Mail
                        size={17}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"
                      />

                      <input
                        id="email"
                        name="email"
                        type="email"
                        value={editData.email}
                        onChange={handleEditChange}
                        className="w-full rounded-xl border border-border bg-cream py-3 pl-11 pr-4 text-sm outline-none focus:border-amber transition-colors"
                      />

                    </div>

                  </div>

                  {/* PHONE */}

                  <div>

                    <label
                      htmlFor="phone"
                      className="block text-sm font-medium mb-2"
                    >
                      Phone number
                    </label>

                    <div className="relative">

                      <Phone
                        size={17}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"
                      />

                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        value={editData.phone}
                        onChange={handleEditChange}
                        placeholder="+91 98765 43210"
                        className="w-full rounded-xl border border-border bg-cream py-3 pl-11 pr-4 text-sm outline-none focus:border-amber transition-colors"
                      />

                    </div>

                  </div>

                  {/* CITY */}

                  <div>

                    <label
                      htmlFor="city"
                      className="block text-sm font-medium mb-2"
                    >
                      City
                    </label>

                    <input
                      id="city"
                      name="city"
                      type="text"
                      value={editData.city}
                      onChange={handleEditChange}
                      placeholder="Guntur"
                      className="w-full rounded-xl border border-border bg-cream py-3 px-4 text-sm outline-none focus:border-amber transition-colors"
                    />

                  </div>

                  {/* STATE */}

                  <div>

                    <label
                      htmlFor="state"
                      className="block text-sm font-medium mb-2"
                    >
                      State
                    </label>

                    <input
                      id="state"
                      name="state"
                      type="text"
                      value={editData.state}
                      onChange={handleEditChange}
                      placeholder="Andhra Pradesh"
                      className="w-full rounded-xl border border-border bg-cream py-3 px-4 text-sm outline-none focus:border-amber transition-colors"
                    />

                  </div>

                  {/* PINCODE */}

                  <div>

                    <label
                      htmlFor="pincode"
                      className="block text-sm font-medium mb-2"
                    >
                      Pincode
                    </label>

                    <input
                      id="pincode"
                      name="pincode"
                      type="text"
                      value={editData.pincode}
                      onChange={handleEditChange}
                      placeholder="522001"
                      className="w-full rounded-xl border border-border bg-cream py-3 px-4 text-sm outline-none focus:border-amber transition-colors"
                    />

                  </div>

                  {/* ADDRESS */}

                  <div className="sm:col-span-2">

                    <label
                      htmlFor="address"
                      className="block text-sm font-medium mb-2"
                    >
                      Delivery address
                    </label>

                    <div className="relative">

                      <MapPin
                        size={17}
                        className="absolute left-4 top-4 text-ink-soft"
                      />

                      <textarea
                        id="address"
                        name="address"
                        rows="3"
                        value={editData.address}
                        onChange={handleEditChange}
                        placeholder="House number, street, area..."
                        className="w-full rounded-xl border border-border bg-cream py-3 pl-11 pr-4 text-sm outline-none focus:border-amber transition-colors resize-none"
                      />

                    </div>

                  </div>

                </div>

                <div className="flex flex-wrap gap-3 mt-8 pt-6 border-t border-border">

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-cream text-sm font-medium hover:bg-amber-dark transition-colors"
                  >
                    <Check size={16} />
                    Save changes
                  </button>

                  <button
                    type="button"
                    onClick={cancelEditing}
                    className="px-6 py-3 rounded-full border border-border bg-white text-ink text-sm font-medium hover:border-amber transition-colors"
                  >
                    Cancel
                  </button>

                </div>

              </form>

            ) : (

              <>

                {/* ==================================================
                    OVERVIEW
                ================================================== */}

                {activeSection === "overview" && (

                  <div className="space-y-6">

                    {/* WELCOME CARD */}

                    <div className="relative overflow-hidden bg-ink text-cream rounded-3xl p-7 sm:p-9">

                      <div className="absolute -right-16 -top-16 w-48 h-48 rounded-full border border-white/10" />

                      <div className="absolute -right-6 -bottom-20 w-48 h-48 rounded-full border border-white/10" />

                      <div className="relative">

                        <div className="flex items-center gap-2 text-amber text-xs uppercase tracking-[0.18em] font-semibold">
                          <Sparkles size={14} />
                          Welcome back
                        </div>

                        <h2 className="font-display text-3xl sm:text-4xl mt-4 max-w-xl">
                          Discover something
                          beautifully handmade.
                        </h2>

                        <p className="text-cream/65 text-sm leading-relaxed mt-4 max-w-lg">
                          Explore independent creators,
                          save pieces you love, and find
                          handmade objects made with
                          intention.
                        </p>

                        <Link
                          to="/explore"
                          className="inline-flex items-center gap-2 mt-7 px-5 py-3 rounded-full bg-cream text-ink text-sm font-medium hover:bg-amber-light transition-colors"
                        >
                          Explore crafts
                          <ChevronRight size={16} />
                        </Link>

                      </div>

                    </div>

                    {/* PERSONAL INFORMATION */}

                    <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">

                      <div className="flex items-start justify-between gap-4">

                        <div>

                          <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                            Your information
                          </p>

                          <h2 className="font-display text-2xl mt-2">
                            Personal details
                          </h2>

                        </div>

                        <button
                          type="button"
                          onClick={startEditing}
                          className="w-10 h-10 rounded-full bg-cream flex items-center justify-center text-ink-soft hover:text-amber-dark transition-colors"
                          aria-label="Edit profile"
                        >
                          <Pencil size={16} />
                        </button>

                      </div>

                      <div className="grid sm:grid-cols-2 gap-4 mt-7">

                        <InfoItem
                          icon={<User size={17} />}
                          label="Full name"
                          value={profile.name}
                        />

                        <InfoItem
                          icon={<Mail size={17} />}
                          label="Email"
                          value={profile.email}
                        />

                        <InfoItem
                          icon={<Phone size={17} />}
                          label="Phone"
                          value={
                            profile.phone ||
                            "Not added yet"
                          }
                        />

                        <InfoItem
                          icon={<MapPin size={17} />}
                          label="Location"
                          value={
                            [
                              profile.city,
                              profile.state,
                            ]
                              .filter(Boolean)
                              .join(", ") ||
                            "Not added yet"
                          }
                        />

                      </div>

                    </div>

                    {/* ADDRESS */}

                    <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">

                      <div className="flex items-center gap-3">

                        <div className="w-10 h-10 rounded-xl bg-forest/10 flex items-center justify-center">
                          <MapPin
                            size={18}
                            className="text-forest-dark"
                          />
                        </div>

                        <div>

                          <p className="text-xs uppercase tracking-[0.15em] text-forest font-semibold">
                            Delivery
                          </p>

                          <h3 className="font-display text-xl mt-1">
                            Saved address
                          </h3>

                        </div>

                      </div>

                      <div className="mt-6 p-5 rounded-2xl bg-cream border border-border">

                        {profile.address ||
                        profile.city ||
                        profile.state ||
                        profile.pincode ? (

                          <p className="text-sm text-ink-soft leading-relaxed">

                            {profile.address && (
                              <>
                                {profile.address}
                                <br />
                              </>
                            )}

                            {[
                              profile.city,
                              profile.state,
                              profile.pincode,
                            ]
                              .filter(Boolean)
                              .join(", ")}

                          </p>

                        ) : (

                          <div>

                            <p className="text-sm text-ink">
                              No delivery address saved.
                            </p>

                            <button
                              type="button"
                              onClick={startEditing}
                              className="text-sm text-amber-dark font-medium mt-2 hover:underline"
                            >
                              Add an address
                            </button>

                          </div>

                        )}

                      </div>

                    </div>

                  </div>
                )}

                {/* ==================================================
                    ORDERS
                ================================================== */}

                {activeSection === "orders" && (

                  <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">

                    <div className="mb-8">

                      <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                        Purchase history
                      </p>

                      <h2 className="font-display text-3xl mt-2">
                        My orders
                      </h2>

                      <p className="text-sm text-ink-soft mt-2">
                        Keep track of your handmade
                        purchases.
                      </p>

                    </div>

                    {orders.length > 0 ? (

                      <div className="space-y-3">

                        {orders.slice(0, 8).map(
                          (order, index) => {

                            const orderId =
                              order.id ||
                              order.orderId ||
                              `order-${index + 1}`;

                            const status =
                              getOrderStatus(order);

                            const total =
                              Number(
                                order.total ||
                                order.grandTotal ||
                                0
                              );

                            const isTrackingOpen = String(expandedTrackOrderId) === String(orderId);
                            const isPendingPay =
                              String(order.paymentStatus || order.payment_status || "").toLowerCase() === "pending" &&
                              String(order.rawStatus || order.status || "").toLowerCase() !== "cancelled";

                            return (
                              <div
                                key={orderId}
                                className="rounded-2xl border border-border overflow-hidden bg-white"
                              >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 hover:bg-cream/40 transition-all">
                                  <Link
                                    to={`/orders/${orderId}`}
                                    className="flex items-center gap-4 min-w-0 flex-1"
                                  >
                                    <div className="w-11 h-11 rounded-xl bg-cream flex items-center justify-center shrink-0">
                                      <Package size={18} className="text-amber-dark" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-sm font-medium truncate">
                                        Order #{order.orderNumber || String(orderId).slice(-8)} — {order.craftName || "Handmade Craft"}
                                      </p>
                                      <p className="text-xs text-ink-soft mt-1">
                                        {order.production_stage_label || status} · Payment: {order.paymentStatus || order.payment_status || "Paid"}
                                      </p>
                                    </div>
                                  </Link>

                                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                                    <span
                                      className={`px-3 py-1 rounded-full text-[11px] font-medium ${getStatusClass(
                                        status
                                      )}`}
                                    >
                                      {status}
                                    </span>

                                    {total > 0 && (
                                      <span className="font-display text-lg">
                                        ₹{total.toLocaleString("en-IN")}
                                      </span>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedTrackOrderId(isTrackingOpen ? null : orderId)
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-border text-xs font-semibold hover:border-amber transition"
                                    >
                                      <Truck size={13} className="text-forest" />
                                      {isTrackingOpen ? "Hide Tracking" : "Production Tracking"}
                                    </button>

                                    {isPendingPay && (
                                      <RazorpayCheckoutButton
                                        orderId={order.backendId || order.id}
                                        orderNumber={order.orderNumber || orderId}
                                        amount={total}
                                        label="Pay"
                                        onSuccess={() => {
                                          if (refreshOrders) refreshOrders();
                                        }}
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
                          }
                        )}

                      </div>

                    ) : (

                      <EmptyState
                        icon={<Package size={24} />}
                        title="No orders yet"
                        text="Your handmade purchases will appear here."
                        actionText="Explore crafts"
                        actionLink="/explore"
                      />

                    )}

                  </div>
                )}

                {/* ==================================================
                    WISHLIST
                ================================================== */}

                {activeSection === "wishlist" && (

                  <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">

                    <div className="flex items-start justify-between gap-4 mb-8">

                      <div>

                        <p className="text-xs uppercase tracking-[0.18em] text-rose font-semibold">
                          Your collection
                        </p>

                        <h2 className="font-display text-3xl mt-2">
                          Liked crafts
                        </h2>

                        <p className="text-sm text-ink-soft mt-2">
                          Pieces you've saved for later.
                        </p>

                      </div>

                      <Link
                        to="/wishlist"
                        className="hidden sm:inline-flex items-center gap-1 text-sm font-medium text-amber-dark hover:text-amber transition-colors"
                      >
                        View all
                        <ChevronRight size={15} />
                      </Link>

                    </div>

                    {wishlist.length > 0 ? (

                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">

                        {wishlist
                          .slice(0, 6)
                          .map((craft) => (

                            <Link
                              key={craft.id}
                              to={`/craft/${craft.id}`}
                              className="group"
                            >

                              <div className="aspect-square rounded-2xl overflow-hidden bg-cream">

                                {craft.image ? (

                                  <img
                                    src={craft.image}
                                    alt={
                                      craft.name ||
                                      "Liked craft"
                                    }
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                  />

                                ) : (

                                  <div className="w-full h-full flex items-center justify-center">
                                    <Heart
                                      size={28}
                                      className="text-rose"
                                    />
                                  </div>

                                )}

                              </div>

                              <h3 className="text-sm font-medium mt-3 line-clamp-1 group-hover:text-amber-dark transition-colors">
                                {craft.name ||
                                  "Handmade craft"}
                              </h3>

                              {craft.price != null && (
                                <p className="font-display text-lg mt-1">
                                  ₹
                                  {Number(
                                    craft.price
                                  ).toLocaleString(
                                    "en-IN"
                                  )}
                                </p>
                              )}

                            </Link>

                          ))}

                      </div>

                    ) : (

                      <EmptyState
                        icon={<Heart size={24} />}
                        title="Nothing saved yet"
                        text="When you find a craft you love, save it here."
                        actionText="Discover crafts"
                        actionLink="/explore"
                      />

                    )}

                  </div>
                )}

                {/* ==================================================
                    CREATOR REVIEWS
                ================================================== */}

                {activeSection === "reviews" && (
                  <div className="space-y-6">
                    {/* REVIEW FORM */}
                    <ReviewForm
                      creators={creators}
                      orders={orders}
                    />

                    {/* SUBMITTED REVIEWS LIST */}
                    <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">
                      <div className="flex items-start justify-between gap-4 mb-6">
                        <div>
                          <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                            Your Feedback
                          </p>
                          <h2 className="font-display text-2xl sm:text-3xl mt-1">
                            Creator Reviews ({customerReviews.length})
                          </h2>
                          <p className="text-sm text-ink-soft mt-1">
                            Feedback you have given to artisans and makers on CraftConnect.
                          </p>
                        </div>
                      </div>

                      {customerReviews.length > 0 ? (
                        <div className="space-y-4">
                          {customerReviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="p-5 rounded-2xl bg-cream/50 border border-border flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:border-amber/40 transition-colors"
                            >
                              <div className="space-y-2 flex-1">
                                <div className="flex items-center gap-3">
                                  <Link
                                    to={`/creator/${rev.creatorId}`}
                                    className="font-semibold text-sm text-ink hover:text-amber-dark transition-colors"
                                  >
                                    {rev.creatorName || `Creator #${rev.creatorId}`}
                                  </Link>
                                  <div className="flex items-center gap-0.5">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                      <Star
                                        key={star}
                                        size={14}
                                        className={
                                          star <= rev.rating
                                            ? "fill-amber text-amber"
                                            : "text-ink-muted/30"
                                        }
                                      />
                                    ))}
                                  </div>
                                  <span className="text-xs font-semibold text-amber-dark">
                                    {rev.rating}.0
                                  </span>
                                </div>

                                <p className="text-xs text-ink-soft leading-relaxed whitespace-pre-wrap">
                                  "{rev.review}"
                                </p>

                                {rev.orderNumber && (
                                  <p className="text-[11px] text-ink-muted">
                                    Linked Order: #{rev.orderNumber}
                                  </p>
                                )}
                              </div>

                              <div className="text-right shrink-0">
                                <span className="text-[11px] text-ink-muted">
                                  {new Date(rev.createdAt).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <EmptyState
                          icon={<Star size={24} />}
                          title="No reviews submitted yet"
                          text="Rate and review creators you have commissioned or purchased from above."
                          actionText="Explore Creators"
                          actionLink="/creators"
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* ==================================================
                    SHOPPING CART SUMMARY
                ================================================== */}
                {activeSection === "cart" && (
                  <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                          Ready to Checkout
                        </p>
                        <h2 className="font-display text-3xl mt-1">
                          Shopping Cart ({cartCount})
                        </h2>
                      </div>
                      <div className="flex gap-2">
                        <Link
                          to="/cart"
                          className="px-4 py-2 rounded-full border border-border text-xs font-semibold hover:border-amber"
                        >
                          Manage Cart
                        </Link>
                        {cartItems.length > 0 && (
                          <Link
                            to="/checkout"
                            className="px-5 py-2 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark"
                          >
                            Proceed to Checkout
                          </Link>
                        )}
                      </div>
                    </div>

                    {cartItems.length === 0 ? (
                      <EmptyState
                        icon={<ShoppingBag size={24} />}
                        title="Your cart is empty"
                        text="Explore handmade crafts and add items to your cart."
                        actionText="Explore Crafts"
                        actionLink="/explore"
                      />
                    ) : (
                      <div className="space-y-3">
                        {cartItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-cream/40 p-4"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={item.image}
                                alt={item.name}
                                className="w-14 h-14 rounded-xl object-cover border border-border shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold truncate">{item.name}</p>
                                <p className="text-xs text-ink-soft">
                                  Qty: {item.quantity} · ₹{Number(item.price).toLocaleString("en-IN")}
                                </p>
                              </div>
                            </div>
                            <span className="font-display text-lg shrink-0">
                              ₹{Number(item.price * item.quantity).toLocaleString("en-IN")}
                            </span>
                          </div>
                        ))}
                        <div className="flex items-center justify-between pt-4 border-t border-border">
                          <span className="text-sm font-medium text-ink-soft">Cart Subtotal</span>
                          <span className="font-display text-2xl text-forest">
                            ₹{Number(cartSubtotal || 0).toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ==================================================
                    MY REQUIREMENTS
                ================================================== */}
                {activeSection === "requirements" && (
                  <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-amber-dark font-semibold">
                          Custom Orders
                        </p>
                        <h2 className="font-display text-3xl mt-1">
                          My Requirements ({requirements.length})
                        </h2>
                      </div>
                      <Link
                        to="/requirements"
                        className="px-5 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark"
                      >
                        Post / Compare Quotes
                      </Link>
                    </div>

                    {requirements.length === 0 ? (
                      <EmptyState
                        icon={<Sparkles size={24} />}
                        title="No custom requirements yet"
                        text="Share your custom design idea and receive private quotations from skilled artisans."
                        actionText="Post a Requirement"
                        actionLink="/requirements"
                      />
                    ) : (
                      <div className="space-y-3">
                        {requirements.map((req) => (
                          <div
                            key={req.id}
                            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-cream/40 p-4"
                          >
                            <div className="min-w-0">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-forest">
                                {req.status}
                              </span>
                              <p className="text-base font-display mt-0.5 truncate">{req.title}</p>
                              <p className="text-xs text-ink-soft">
                                Budget: ₹{Number(req.budget || 0).toLocaleString("en-IN")} · Qty: {req.quantity}
                              </p>
                            </div>
                            <Link
                              to="/requirements?tab=dashboard"
                              className="px-4 py-2 rounded-full border border-border bg-white text-xs font-semibold hover:border-amber"
                            >
                              View Quotes ({req.quotationsCount || 0})
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ==================================================
                    PAYMENTS
                ================================================== */}
                {activeSection === "payments" && <PaymentsPanel role="customer" />}

                {/* ==================================================
                    CONVERSATIONS
                ================================================== */}
                {activeSection === "conversations" && (
                  <ChatWorkspace role="customer" embedded />
                )}

                {/* ==================================================
                    NOTIFICATIONS
                ================================================== */}
                {activeSection === "notifications" && (
                  <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-amber-dark font-semibold">
                          Updates
                        </p>
                        <h2 className="font-display text-3xl mt-1">
                          Notifications ({unreadNotifCount} unread)
                        </h2>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={markAllAsRead}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-border text-xs font-semibold hover:bg-cream"
                        >
                          <CheckCheck size={14} /> Mark all read
                        </button>
                        <button
                          type="button"
                          onClick={clearNotifications}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-rose/30 text-rose text-xs font-semibold hover:bg-rose/5"
                        >
                          <Trash2 size={14} /> Clear all
                        </button>
                      </div>
                    </div>

                    {notifications.length === 0 ? (
                      <p className="text-sm text-ink-soft py-10 text-center">
                        No notifications right now.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {notifications.map((notif, idx) => (
                          <NotificationItem
                            key={notif.id}
                            notification={notif}
                            index={idx}
                            onRead={markAsRead}
                            onDelete={deleteNotification}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ==================================================
                    ACCOUNT SETTINGS
                ================================================== */}
                {activeSection === "settings" && (
                  <AccountSettingsPanel
                    roleLabel="Customer"
                    onLogout={handleLogout}
                    onForceRedirectLogin={() => {
                      if (clearAuthStorage) clearAuthStorage();
                      navigate("/login");
                    }}
                  />
                )}

              </>

            )}

          </section>

        </div>

      </main>

      <Footer />

    </div>
  );
}

// ======================================================
// INFO ITEM
// ======================================================

function InfoItem({
  icon,
  label,
  value,
}) {
  return (
    <div className="flex items-start gap-3 p-4 rounded-2xl bg-cream border border-border">

      <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center text-ink-soft shrink-0">
        {icon}
      </div>

      <div className="min-w-0">

        <p className="text-[11px] uppercase tracking-[0.12em] text-ink-soft">
          {label}
        </p>

        <p className="text-sm font-medium mt-1 truncate">
          {value}
        </p>

      </div>

    </div>
  );
}

// ======================================================
// EMPTY STATE
// ======================================================

function EmptyState({
  icon,
  title,
  text,
  actionText,
  actionLink,
}) {
  return (
    <div className="text-center py-12 px-6 rounded-2xl bg-cream border border-border">

      <div className="w-14 h-14 mx-auto rounded-2xl bg-white flex items-center justify-center text-amber-dark shadow-sm">
        {icon}
      </div>

      <h3 className="font-display text-2xl mt-5">
        {title}
      </h3>

      <p className="text-sm text-ink-soft mt-2 max-w-sm mx-auto">
        {text}
      </p>

      <Link
        to={actionLink}
        className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 rounded-full bg-ink text-cream text-sm font-medium hover:bg-amber-dark transition-colors"
      >
        {actionText}
        <ChevronRight size={15} />
      </Link>

    </div>
  );
}
