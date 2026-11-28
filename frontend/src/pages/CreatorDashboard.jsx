import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Camera,
  CheckCheck,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  IndianRupee,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  Plus,
  PlusCircle,
  Send,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Truck,
  Upload,
  X,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { useCrafts } from "../context/CraftsContext";
import { useOrders } from "../context/OrdersContext";
import { useChat } from "../context/ChatContext";
import { useNotifications } from "../context/NotificationContext";
import { useRequirementQuotation } from "../context/RequirementQuotationContext";
import useAuth from "../hooks/useAuth";
import {
  deleteMarketplaceImage,
  fetchCurrentCreatorProfile,
  updateCreatorProfile,
  uploadMarketplaceImage,
} from "../services/marketplaceService";

import QuotationForm from "../components/requirements/QuotationForm";
import ProductionTrackingPanel from "../components/orders/ProductionTrackingPanel";
import PaymentsPanel from "../components/payments/PaymentsPanel";
import ChatWorkspace from "../components/chat/ChatWorkspace";
import NotificationItem from "../components/notifications/NotificationItem";
import RatingSummary from "../components/Reviews/RatingSummary";
import ReviewList from "../components/Reviews/ReviewList";
import AccountSettingsPanel from "../components/account/AccountSettingsPanel";

export default function CreatorDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const { user, logout, clearAuthStorage, refreshUser } = useAuth();
  const { crafts = [], categories = [], creators = [], addCraft, deleteCraft, refreshCrafts } = useCrafts();
  const { orders = [], refreshOrders } = useOrders() || {};
  const { totalUnreadCount: chatUnreadCount = 0 } = useChat() || {};
  const {
    notifications = [],
    unreadCount: unreadNotifCount = 0,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearNotifications,
  } = useNotifications() || {};
  const {
    requirements = [],
    quotations = [],
    submitQuotation,
  } = useRequirementQuotation() || {};

  const initialTab = searchParams.get("tab") || "overview";
  const [activeTab, setActiveTab] = useState(initialTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [currentCreator, setCurrentCreator] = useState(() => {
    if (user) {
      const match = creators?.find(
        (c) => c.user_id === user.id || c.username === user.username || c.name === user.name
      );
      if (match) return match;
      return {
        name: user.name || user.username || "Creator",
        username: user.username,
        id: user.creator_id || user.id,
        user_id: user.id,
        avatar: user.avatar || "",
        cover: user.cover || "",
        specialty: user.specialty || "",
        location: user.location || "",
        bio: user.bio || "",
        skills: user.skills || "",
      };
    }
    return { name: "Creator", id: "" };
  });

  useEffect(() => {
    const paramTab = searchParams.get("tab");
    if (paramTab && paramTab !== activeTab) {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchCurrentCreatorProfile()
      .then((profile) => {
        if (profile && profile.id) {
          setCurrentCreator(profile);
          setProfileForm({
            name: profile.name || "",
            specialty: profile.specialty || "",
            location: profile.location || "",
            bio: profile.bio || "",
            skills: profile.skills || "",
            avatar: profile.avatar || "",
            cover: profile.cover || "",
          });
        }
      })
      .catch(() => {});
  }, [user?.id]);

  const switchTab = (tabId) => {
    setActiveTab(tabId);
    setMobileNavOpen(false);
    setSearchParams({ tab: tabId }, { replace: true });
  };

  // Filtered creator datasets
  const myCrafts = useMemo(
    () =>
      crafts.filter(
        (craft) =>
          String(craft.creatorId) === String(currentCreator?.id) ||
          Number(craft.creator_user_id) === Number(user?.id) ||
          craft.creator === currentCreator?.name
      ),
    [crafts, currentCreator, user]
  );

  const openRequests = useMemo(
    () =>
      requirements.filter(
        (req) =>
          req.status === "open" ||
          req.status === "quoted" ||
          req.status === "Waiting for Quotations" ||
          req.status === "Quotations Received"
      ),
    [requirements]
  );

  const myBids = useMemo(
    () =>
      quotations.filter((q) => {
        const creatorIdMatch =
          String(q.creator?.id || "") === String(currentCreator?.id || "") ||
          String(q.creator?.userId || "") === String(user?.id || "");
        const creatorNameMatch =
          q.creator?.name === currentCreator?.name ||
          q.creator?.name === user?.name;
        return creatorIdMatch || creatorNameMatch;
      }),
    [quotations, currentCreator, user]
  );

  const creatorOrders = useMemo(
    () =>
      (orders || []).filter(
        (o) =>
          !user ||
          Number(o.creatorId) === Number(user.id) ||
          o.creator === currentCreator?.name
      ),
    [orders, user, currentCreator]
  );

  const activeOrdersCount = useMemo(
    () =>
      creatorOrders.filter(
        (o) => !["delivered", "cancelled"].includes(String(o.rawStatus || o.status || "").toLowerCase())
      ).length,
    [creatorOrders]
  );

  const acceptedBidsCount = useMemo(
    () => myBids.filter((q) => String(q.status || "").toLowerCase() === "accepted").length,
    [myBids]
  );

  // ======================================================
  // ADD NEW CRAFT IN-DASHBOARD FORM
  // ======================================================
  const [craftForm, setCraftForm] = useState({
    name: "",
    category: "woodwork",
    price: "",
    stock: 10,
    materials: "",
    tag: "New",
    description: "",
  });
  const [craftImages, setCraftImages] = useState([]);
  const [craftUploading, setCraftUploading] = useState(false);
  const [craftSaving, setCraftSaving] = useState(false);
  const [craftMsg, setCraftMsg] = useState({ type: "", text: "" });

  const handleCraftImagesUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setCraftUploading(true);
    setCraftMsg({ type: "", text: "" });
    try {
      const urls = [];
      for (const file of files) {
        const res = await uploadMarketplaceImage(file, { folder: "products" });
        if (res?.url) urls.push(res.url);
      }
      setCraftImages((prev) => [...prev, ...urls]);
    } catch (err) {
      setCraftMsg({
        type: "error",
        text: err?.response?.data?.error || err?.message || "Image upload failed.",
      });
    } finally {
      setCraftUploading(false);
    }
  };

  const handleAddCraftSubmit = async (e) => {
    e.preventDefault();
    setCraftMsg({ type: "", text: "" });
    if (!craftForm.name.trim() || !craftForm.price) {
      setCraftMsg({ type: "error", text: "Craft name and price are required." });
      return;
    }
    setCraftSaving(true);
    try {
      await addCraft({
        ...craftForm,
        price: Number(craftForm.price),
        stock: Number(craftForm.stock ?? 10),
        image: craftImages[0] || "",
        image_urls: craftImages,
      });
      setCraftForm({
        name: "",
        category: categories[0]?.id || "woodwork",
        price: "",
        stock: 10,
        materials: "",
        tag: "New",
        description: "",
      });
      setCraftImages([]);
      setCraftMsg({ type: "success", text: "Craft published to the marketplace!" });
    } catch (err) {
      setCraftMsg({
        type: "error",
        text: err?.response?.data?.error || "Could not publish craft.",
      });
    } finally {
      setCraftSaving(false);
    }
  };

  // ======================================================
  // CUSTOM REQUIREMENTS BIDDING STATE
  // ======================================================
  const [biddingReq, setBiddingReq] = useState(null);
  const [bidSuccessMsg, setBidSuccessMsg] = useState("");
  const [reqSubView, setReqSubView] = useState("open"); // 'open' | 'my-bids'

  const handleSubmitQuotation = async (payload) => {
    await submitQuotation(payload);
    setBiddingReq(null);
    setBidSuccessMsg("Quotation submitted privately to the customer!");
    setTimeout(() => setBidSuccessMsg(""), 4000);
  };

  // ======================================================
  // PRODUCTION TRACKING SELECTED ORDER
  // ======================================================
  const [selectedTrackOrderId, setSelectedTrackOrderId] = useState("");
  const activeTrackOrder = useMemo(() => {
    if (selectedTrackOrderId) {
      return creatorOrders.find((o) => String(o.id) === String(selectedTrackOrderId)) || creatorOrders[0];
    }
    return creatorOrders[0] || null;
  }, [creatorOrders, selectedTrackOrderId]);

  // ======================================================
  // EDIT PROFILE STATE
  // ======================================================
  const [profileForm, setProfileForm] = useState({
    name: currentCreator?.name || "",
    specialty: currentCreator?.specialty || "",
    location: currentCreator?.location || "",
    bio: currentCreator?.bio || "",
    skills: currentCreator?.skills || "",
    avatar: currentCreator?.avatar || "",
    cover: currentCreator?.cover || "",
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState({ type: "", text: "" });
  const [mediaUploading, setMediaUploading] = useState("");

  const handleProfileMediaUpload = async (field, e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMediaUploading(field);
    setProfileFeedback({ type: "", text: "" });
    try {
      const res = await uploadMarketplaceImage(file, {
        folder: field === "cover" ? "covers" : "profiles",
      });
      if (res?.url) {
        setProfileForm((prev) => ({ ...prev, [field]: res.url }));
      }
    } catch (err) {
      setProfileFeedback({
        type: "error",
        text: err?.response?.data?.error || "Image upload failed.",
      });
    } finally {
      setMediaUploading("");
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileFeedback({ type: "", text: "" });
    try {
      const updated = await updateCreatorProfile(currentCreator.id, profileForm);
      setCurrentCreator(updated);
      if (refreshUser) await refreshUser();
      if (refreshCrafts) await refreshCrafts();
      setProfileFeedback({ type: "success", text: "Creator profile updated successfully." });
    } catch (err) {
      setProfileFeedback({
        type: "error",
        text: err?.response?.data?.error || "Failed to update creator profile.",
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleForceRedirectLogin = () => {
    if (clearAuthStorage) clearAuthStorage();
    navigate("/login");
  };

  const sidebarItems = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "my-crafts", label: "My Crafts", icon: Package, badge: myCrafts.length || null },
    { id: "add-craft", label: "Add New Craft", icon: PlusCircle },
    { id: "requirements", label: "Custom Requirements", icon: Sparkles, badge: openRequests.length || null },
    { id: "orders", label: "Received Orders", icon: ShoppingBag, badge: activeOrdersCount || null },
    { id: "tracking", label: "Production Tracking", icon: Truck },
    { id: "earnings", label: "Payments & Earnings", icon: IndianRupee },
    { id: "conversations", label: "Customer Conversations", icon: MessageSquare, badge: chatUnreadCount || null },
    { id: "notifications", label: "Notifications", icon: Bell, badge: unreadNotifCount || null },
    { id: "reviews", label: "Reviews & Ratings", icon: Star },
    { id: "edit-profile", label: "Edit Profile", icon: Edit3 },
    { id: "settings", label: "Account Settings", icon: Settings },
  ];

  const renderSidebarLinks = () => (
    <div className="bg-white border border-border rounded-3xl p-3 space-y-1 shadow-xs">
      <div className="px-3 py-3 mb-2 border-b border-border flex items-center gap-3">
        <img
          src={
            currentCreator?.avatar ||
            "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
          }
          alt={currentCreator?.name}
          className="w-10 h-10 rounded-full object-cover border border-border shrink-0"
        />
        <div className="min-w-0">
          <p className="font-semibold text-sm text-ink truncate">
            {currentCreator?.name || "Creator"}
          </p>
          <p className="text-[11px] text-amber-dark font-medium truncate">
            Creator Studio
          </p>
        </div>
      </div>

      {sidebarItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => switchTab(item.id)}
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
            <p className="text-[10px] uppercase tracking-[0.2em] text-amber-dark font-semibold">
              Creator Studio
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
            <span>{mobileNavOpen ? "Close Menu" : "Studio Menu"}</span>
          </button>
        </div>

        {/* MOBILE COLLAPSIBLE NAV */}
        {mobileNavOpen && <div className="mb-6 lg:hidden">{renderSidebarLinks()}</div>}

        <div className="grid lg:grid-cols-[260px_1fr] gap-6 lg:gap-8 items-start">
          {/* DESKTOP SIDEBAR */}
          <aside className="hidden lg:block sticky top-24">{renderSidebarLinks()}</aside>

          {/* RIGHT WORKSPACE CONTENT */}
          <section className="min-w-0 space-y-6">
            {/* ========================================
                1. OVERVIEW
            ======================================== */}
            {activeTab === "overview" && (
              <>
                <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-amber-dark font-semibold">
                      Creator Studio
                    </p>
                    <h1 className="font-display text-3xl sm:text-4xl text-ink mt-1">
                      Welcome back, {currentCreator?.name || "Creator"}
                    </h1>
                    <p className="text-sm text-ink-soft mt-2 max-w-xl">
                      Manage your handmade crafts, answer open customer requirements, track
                      production milestones, and monitor earnings.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => switchTab("requirements")}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-border bg-cream text-xs font-semibold hover:border-amber transition"
                    >
                      <Sparkles size={15} className="text-amber-dark" />
                      Custom Requests
                    </button>
                    <button
                      type="button"
                      onClick={() => switchTab("add-craft")}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark transition"
                    >
                      <Plus size={15} />
                      Add New Craft
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white border border-border rounded-3xl p-5 shadow-xs">
                    <Package size={20} className="text-amber-dark" />
                    <p className="font-display text-3xl mt-3">{myCrafts.length}</p>
                    <p className="text-xs text-ink-soft mt-1">Published Crafts</p>
                  </div>
                  <div className="bg-white border border-border rounded-3xl p-5 shadow-xs">
                    <Sparkles size={20} className="text-forest" />
                    <p className="font-display text-3xl mt-3">{openRequests.length}</p>
                    <p className="text-xs text-ink-soft mt-1">Open Requirements</p>
                  </div>
                  <div className="bg-white border border-border rounded-3xl p-5 shadow-xs">
                    <FileText size={20} className="text-ink" />
                    <p className="font-display text-3xl mt-3">{acceptedBidsCount}/{myBids.length}</p>
                    <p className="text-xs text-ink-soft mt-1">Accepted / Total Bids</p>
                  </div>
                  <div className="bg-white border border-border rounded-3xl p-5 shadow-xs">
                    <ShoppingBag size={20} className="text-blue-700" />
                    <p className="font-display text-3xl mt-3">{creatorOrders.length}</p>
                    <p className="text-xs text-ink-soft mt-1">Received Orders</p>
                  </div>
                </div>

                <div className="grid lg:grid-cols-2 gap-6">
                  <div className="bg-white border border-border rounded-3xl p-6 shadow-xs">
                    <div className="flex items-center justify-between pb-3 border-b border-border">
                      <h2 className="font-display text-xl">Recent Custom Requirements</h2>
                      <button
                        type="button"
                        onClick={() => switchTab("requirements")}
                        className="text-xs font-semibold text-amber-dark hover:underline"
                      >
                        View all →
                      </button>
                    </div>
                    <div className="mt-4 space-y-3">
                      {openRequests.length === 0 ? (
                        <p className="text-xs text-ink-soft py-6 text-center">
                          No open customer requirements yet.
                        </p>
                      ) : (
                        openRequests.slice(0, 3).map((req) => (
                          <div
                            key={req.id}
                            className="p-3.5 rounded-2xl bg-cream/40 border border-border flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-sm truncate">{req.title}</p>
                              <p className="text-xs text-ink-soft mt-0.5">
                                Budget: ₹{Number(req.budget || 0).toLocaleString("en-IN")} · Qty: {req.quantity}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setBiddingReq(req);
                                switchTab("requirements");
                              }}
                              className="shrink-0 px-3.5 py-1.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark"
                            >
                              Bid
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="bg-white border border-border rounded-3xl p-6 shadow-xs">
                    <div className="flex items-center justify-between pb-3 border-b border-border">
                      <h2 className="font-display text-xl">Recent Orders &amp; Production</h2>
                      <button
                        type="button"
                        onClick={() => switchTab("tracking")}
                        className="text-xs font-semibold text-forest hover:underline"
                      >
                        Track production →
                      </button>
                    </div>
                    <div className="mt-4 space-y-3">
                      {creatorOrders.length === 0 ? (
                        <p className="text-xs text-ink-soft py-6 text-center">
                          No customer orders received yet.
                        </p>
                      ) : (
                        creatorOrders.slice(0, 3).map((ord) => (
                          <div
                            key={ord.id}
                            className="p-3.5 rounded-2xl bg-cream/40 border border-border flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-sm truncate">
                                #{ord.orderNumber || ord.id} — {ord.craftName}
                              </p>
                              <p className="text-xs text-ink-soft mt-0.5">
                                {ord.production_stage_label || ord.status} · ₹{Number(ord.total || ord.total_amount || 0).toLocaleString("en-IN")}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTrackOrderId(String(ord.id));
                                switchTab("tracking");
                              }}
                              className="shrink-0 px-3.5 py-1.5 rounded-full border border-border bg-white text-xs font-semibold hover:border-amber"
                            >
                              Update
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ========================================
                2. MY CRAFTS
            ======================================== */}
            {activeTab === "my-crafts" && (
              <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-xs space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                      Storefront Inventory
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl mt-1">
                      My Crafts ({myCrafts.length})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab("add-craft")}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark"
                  >
                    <Plus size={15} /> Add New Craft
                  </button>
                </div>

                {myCrafts.length === 0 ? (
                  <div className="rounded-2xl bg-cream/60 border border-border p-10 text-center">
                    <Package size={32} className="mx-auto text-ink-soft" />
                    <p className="font-display text-xl mt-3">No crafts published yet</p>
                    <button
                      type="button"
                      onClick={() => switchTab("add-craft")}
                      className="mt-4 px-5 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold"
                    >
                      Publish Your First Craft
                    </button>
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
                    {myCrafts.map((craft) => (
                      <div
                        key={craft.id}
                        className="border border-border rounded-2xl overflow-hidden bg-cream/20 flex flex-col justify-between"
                      >
                        <div>
                          <div className="aspect-[4/3] bg-cream overflow-hidden">
                            <img
                              src={craft.image}
                              alt={craft.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-4">
                            <p className="text-[11px] uppercase tracking-wider text-forest font-semibold">
                              {craft.category}
                            </p>
                            <h3 className="font-display text-lg text-ink mt-1 truncate">
                              {craft.name}
                            </h3>
                            <div className="flex items-center justify-between mt-2 text-xs">
                              <span className="font-semibold text-base">
                                ₹{Number(craft.price).toLocaleString("en-IN")}
                              </span>
                              <span className="text-ink-soft">{craft.stock} in stock</span>
                            </div>
                          </div>
                        </div>

                        <div className="p-4 pt-0 grid grid-cols-3 gap-2">
                          <Link
                            to={`/craft/${craft.id}`}
                            className="text-center py-2 rounded-xl border border-border bg-white text-xs font-medium hover:border-amber"
                          >
                            View
                          </Link>
                          <Link
                            to={`/creator/edit-craft/${craft.id}`}
                            className="text-center py-2 rounded-xl bg-ink text-cream text-xs font-medium hover:bg-amber-dark"
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete "${craft.name}"?`)) {
                                deleteCraft(craft.id);
                              }
                            }}
                            className="py-2 rounded-xl border border-rose/30 text-rose text-xs font-medium hover:bg-rose/10"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ========================================
                3. ADD NEW CRAFT
            ======================================== */}
            {activeTab === "add-craft" && (
              <form
                onSubmit={handleAddCraftSubmit}
                className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-xs space-y-5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-amber-dark font-semibold">
                      Publish Listing
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl mt-1">Add New Craft</h2>
                  </div>
                  <Link
                    to="/creator/add-craft"
                    className="text-xs font-semibold text-amber-dark hover:underline"
                  >
                    Open full page form →
                  </Link>
                </div>

                {craftMsg.text && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
                      craftMsg.type === "error"
                        ? "bg-rose-50 border-rose-200 text-rose-700"
                        : "bg-green-50 border-green-200 text-green-700"
                    }`}
                  >
                    {craftMsg.type === "error" ? (
                      <AlertCircle size={15} />
                    ) : (
                      <CheckCircle2 size={15} />
                    )}
                    <span>{craftMsg.text}</span>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Craft Name *</label>
                    <input
                      type="text"
                      required
                      value={craftForm.name}
                      onChange={(e) => setCraftForm({ ...craftForm, name: e.target.value })}
                      placeholder="e.g. Hand-Carved Teak Jewelry Box"
                      className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Category *</label>
                    <select
                      value={craftForm.category}
                      onChange={(e) => setCraftForm({ ...craftForm, category: e.target.value })}
                      className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
                    >
                      {(categories.length > 0
                        ? categories
                        : [
                            { id: "woodwork", name: "Woodwork" },
                            { id: "pottery", name: "Pottery" },
                            { id: "textiles", name: "Textiles" },
                            { id: "jewelry", name: "Jewelry" },
                          ]
                      ).map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Price (₹) *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={craftForm.price}
                      onChange={(e) => setCraftForm({ ...craftForm, price: e.target.value })}
                      placeholder="1450"
                      className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Available Stock *</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={craftForm.stock}
                      onChange={(e) => setCraftForm({ ...craftForm, stock: e.target.value })}
                      className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">Materials Used</label>
                  <input
                    type="text"
                    value={craftForm.materials}
                    onChange={(e) => setCraftForm({ ...craftForm, materials: e.target.value })}
                    placeholder="Seasoned Teakwood, Natural Beeswax Polish"
                    className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">Description</label>
                  <textarea
                    rows={3}
                    value={craftForm.description}
                    onChange={(e) => setCraftForm({ ...craftForm, description: e.target.value })}
                    placeholder="Describe dimensions, crafting process, and care instructions..."
                    className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-border bg-cream text-xs font-semibold cursor-pointer hover:border-amber">
                    {craftUploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                    {craftUploading ? "Uploading Images..." : "Upload Product Images (supports > 5 MB)"}
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleCraftImagesUpload}
                      disabled={craftUploading}
                      className="hidden"
                    />
                  </label>
                  {craftImages.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {craftImages.map((url, idx) => (
                        <div key={idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-border">
                          <img src={url} alt="Craft" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() =>
                              setCraftImages((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center"
                          >
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={craftSaving || craftUploading}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-cream text-sm font-semibold hover:bg-amber-dark transition disabled:opacity-50"
                >
                  {craftSaving ? <Loader2 size={15} className="animate-spin" /> : <PlusCircle size={15} />}
                  Publish Craft to Marketplace
                </button>
              </form>
            )}

            {/* ========================================
                4. CUSTOM REQUIREMENTS & BIDDING
            ======================================== */}
            {activeTab === "requirements" && (
              <div className="space-y-6">
                <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-xs flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-amber-dark font-semibold">
                      Custom Commissions
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl mt-1">
                      Customer Requirements &amp; Private Bids
                    </h2>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReqSubView("open");
                        setBiddingReq(null);
                      }}
                      className={`px-4 py-2 rounded-full text-xs font-semibold border ${
                        reqSubView === "open"
                          ? "bg-ink text-cream border-ink"
                          : "bg-cream border-border text-ink-soft"
                      }`}
                    >
                      Open Requests ({openRequests.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReqSubView("my-bids");
                        setBiddingReq(null);
                      }}
                      className={`px-4 py-2 rounded-full text-xs font-semibold border ${
                        reqSubView === "my-bids"
                          ? "bg-ink text-cream border-ink"
                          : "bg-cream border-border text-ink-soft"
                      }`}
                    >
                      My Submitted Bids ({myBids.length})
                    </button>
                  </div>
                </div>

                {bidSuccessMsg && (
                  <div className="rounded-2xl bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700 flex items-center gap-2">
                    <CheckCircle2 size={16} />
                    <span>{bidSuccessMsg}</span>
                  </div>
                )}

                {biddingReq ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setBiddingReq(null)}
                      className="text-xs font-semibold text-amber-dark hover:underline"
                    >
                      ← Back to requirements list
                    </button>
                    <QuotationForm
                      requirement={biddingReq}
                      currentCreator={currentCreator}
                      onSubmitQuotation={handleSubmitQuotation}
                      onCancel={() => setBiddingReq(null)}
                    />
                  </div>
                ) : reqSubView === "open" ? (
                  openRequests.length === 0 ? (
                    <div className="bg-white border border-border rounded-3xl p-10 text-center text-sm text-ink-soft">
                      No open custom requirements available right now.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {openRequests.map((req) => {
                        const alreadyBid = myBids.some(
                          (b) => String(b.requirementId) === String(req.id)
                        );
                        return (
                          <div
                            key={req.id}
                            className="bg-white border border-border rounded-3xl p-6 shadow-xs space-y-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-4">
                              <div>
                                <span className="px-2.5 py-1 rounded-full bg-amber/15 text-amber-dark text-[11px] font-semibold uppercase">
                                  {req.category}
                                </span>
                                <h3 className="font-display text-2xl mt-2">{req.title}</h3>
                                <p className="text-xs text-ink-soft mt-1">
                                  Budget: <strong>₹{Number(req.budget || 0).toLocaleString("en-IN")}</strong> · Qty:{" "}
                                  <strong>{req.quantity}</strong> · Delivery: {req.deliveryLocation || "India"}
                                </p>
                              </div>

                              {alreadyBid ? (
                                <span className="px-4 py-2 rounded-full bg-forest/10 text-forest text-xs font-semibold">
                                  Bid Already Submitted
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setBiddingReq(req)}
                                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark"
                                >
                                  <Send size={13} /> Submit Quotation
                                </button>
                              )}
                            </div>

                            {req.description && (
                              <p className="text-sm text-ink-soft leading-relaxed">{req.description}</p>
                            )}

                            {Array.isArray(req.images) && req.images.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {req.images.map((img, i) => (
                                  <a key={i} href={img} target="_blank" rel="noreferrer">
                                    <img
                                      src={img}
                                      alt="Reference"
                                      className="w-20 h-20 rounded-xl object-cover border border-border"
                                    />
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="space-y-4">
                    {myBids.length === 0 ? (
                      <div className="bg-white border border-border rounded-3xl p-10 text-center text-sm text-ink-soft">
                        You haven&apos;t submitted any quotations yet.
                      </div>
                    ) : (
                      myBids.map((bid) => (
                        <div
                          key={bid.id}
                          className="bg-white border border-border rounded-3xl p-6 shadow-xs flex flex-wrap items-center justify-between gap-4"
                        >
                          <div>
                            <span className="px-2.5 py-0.5 rounded-full bg-cream border border-border text-[11px] font-semibold">
                              {bid.status}
                            </span>
                            <h3 className="font-display text-xl mt-2">
                              {bid.requirement_title || `Requirement #${bid.requirementId}`}
                            </h3>
                            <p className="text-xs text-ink-soft mt-1">
                              Proposed: <strong>₹{Number(bid.price || 0).toLocaleString("en-IN")}</strong>
                              {bid.productionTime ? ` · Production: ${bid.productionTime}` : ""}
                              {bid.estimatedCompletionDate ? ` · Est. Delivery: ${bid.estimatedCompletionDate}` : ""}
                            </p>
                          </div>
                          <span className="text-xs font-mono text-ink-muted">{bid.quoteNumber}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ========================================
                5. RECEIVED ORDERS
            ======================================== */}
            {activeTab === "orders" && (
              <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                      Order Fulfillment
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl mt-1">
                      Received Orders ({creatorOrders.length})
                    </h2>
                  </div>
                  <Link
                    to="/creator/orders"
                    className="text-xs font-semibold text-amber-dark hover:underline"
                  >
                    Open detailed orders view →
                  </Link>
                </div>

                {creatorOrders.length === 0 ? (
                  <p className="text-sm text-ink-soft py-10 text-center">
                    No orders received yet.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {creatorOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="rounded-2xl border border-border bg-cream/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <img
                            src={ord.image}
                            alt={ord.craftName}
                            className="w-16 h-16 rounded-2xl object-cover border border-border shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-ink truncate">
                              #{ord.orderNumber || ord.id} — {ord.craftName}
                            </p>
                            <p className="text-xs text-ink-soft mt-1">
                              Customer: {ord.customer?.name || "Customer"} · Payment:{" "}
                              <strong>{ord.paymentStatus || ord.payment_status}</strong>
                            </p>
                            <p className="text-xs text-forest font-medium mt-0.5">
                              Stage: {ord.production_stage_label || ord.status}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span className="font-display text-xl text-ink mr-2">
                            ₹{Number(ord.total || ord.total_amount || 0).toLocaleString("en-IN")}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTrackOrderId(String(ord.id));
                              switchTab("tracking");
                            }}
                            className="px-4 py-2 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark"
                          >
                            Update Production
                          </button>
                          <Link
                            to={`/creator/chat?customer=${ord.customer?.id || ""}&order=${ord.id}`}
                            className="px-4 py-2 rounded-full border border-border bg-white text-xs font-semibold hover:border-amber"
                          >
                            Chat Customer
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ========================================
                6. PRODUCTION TRACKING (11 STAGES)
            ======================================== */}
            {activeTab === "tracking" && (
              <div className="space-y-6">
                <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                      Workshop Milestones
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl mt-1">
                      Production Tracking
                    </h2>
                  </div>

                  {creatorOrders.length > 0 && (
                    <select
                      value={activeTrackOrder?.id || ""}
                      onChange={(e) => setSelectedTrackOrderId(e.target.value)}
                      className="rounded-xl border border-border bg-cream px-4 py-2.5 text-xs font-semibold outline-none focus:border-amber"
                    >
                      {creatorOrders.map((ord) => (
                        <option key={ord.id} value={ord.id}>
                          #{ord.orderNumber || ord.id} — {ord.craftName} ({ord.customer?.name})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {activeTrackOrder ? (
                  <ProductionTrackingPanel
                    orderId={activeTrackOrder.backendId || activeTrackOrder.id}
                    initialOrder={activeTrackOrder}
                    mode="creator"
                    onOrderUpdated={() => {
                      if (refreshOrders) refreshOrders();
                    }}
                  />
                ) : (
                  <div className="bg-white border border-border rounded-3xl p-10 text-center text-sm text-ink-soft">
                    No active orders yet. Once a customer places an order or accepts a quotation,
                    you can log all 11 production &amp; shipping stages here.
                  </div>
                )}
              </div>
            )}

            {/* ========================================
                7. PAYMENTS & EARNINGS
            ======================================== */}
            {activeTab === "earnings" && <PaymentsPanel role="creator" />}

            {/* ========================================
                8. CUSTOMER CONVERSATIONS
            ======================================== */}
            {activeTab === "conversations" && <ChatWorkspace role="creator" embedded />}

            {/* ========================================
                9. NOTIFICATIONS
            ======================================== */}
            {activeTab === "notifications" && (
              <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-amber-dark font-semibold">
                      Activity Feed
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl mt-1">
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
                    No notifications yet. You will be alerted when customers post requirements,
                    accept quotations, pay for orders, or send messages.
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

            {/* ========================================
                10. REVIEWS & RATINGS
            ======================================== */}
            {activeTab === "reviews" && (
              <div className="space-y-6">
                <RatingSummary creatorId={user?.id || currentCreator?.user_id || currentCreator?.id} />
                <ReviewList creatorId={user?.id || currentCreator?.user_id || currentCreator?.id} />
              </div>
            )}

            {/* ========================================
                11. EDIT PROFILE
            ======================================== */}
            {activeTab === "edit-profile" && (
              <form
                onSubmit={handleProfileSave}
                className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-xs space-y-5"
              >
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
                    Public Storefront Profile
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl mt-1">Edit Creator Profile</h2>
                </div>

                {profileFeedback.text && (
                  <div
                    className={`rounded-2xl border px-4 py-3 text-xs flex items-center gap-2 ${
                      profileFeedback.type === "error"
                        ? "bg-rose-50 border-rose-200 text-rose-700"
                        : "bg-green-50 border-green-200 text-green-700"
                    }`}
                  >
                    {profileFeedback.type === "error" ? (
                      <AlertCircle size={15} />
                    ) : (
                      <CheckCircle2 size={15} />
                    )}
                    <span>{profileFeedback.text}</span>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl border border-border bg-cream/40 space-y-3">
                    <p className="text-xs font-semibold">Profile Picture</p>
                    <div className="flex items-center gap-3">
                      <img
                        src={
                          profileForm.avatar ||
                          "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
                        }
                        alt="Avatar"
                        className="w-16 h-16 rounded-full object-cover border border-border"
                      />
                      <div className="flex flex-wrap gap-2">
                        <label className="px-3.5 py-2 rounded-full bg-white border border-border text-xs font-semibold cursor-pointer hover:border-amber">
                          {mediaUploading === "avatar" ? "Uploading..." : "Upload Photo"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            onChange={(e) => handleProfileMediaUpload("avatar", e)}
                            className="hidden"
                          />
                        </label>
                        {profileForm.avatar && (
                          <button
                            type="button"
                            onClick={() => {
                              deleteMarketplaceImage({ url: profileForm.avatar }).catch(() => {});
                              setProfileForm((p) => ({ ...p, avatar: "" }));
                            }}
                            className="px-3 py-2 rounded-full text-rose text-xs font-semibold hover:bg-rose/10"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-border bg-cream/40 space-y-3">
                    <p className="text-xs font-semibold">Cover Banner</p>
                    <div className="flex items-center gap-3">
                      <img
                        src={
                          profileForm.cover ||
                          "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=600&q=80"
                        }
                        alt="Cover"
                        className="w-24 h-16 rounded-xl object-cover border border-border"
                      />
                      <div className="flex flex-wrap gap-2">
                        <label className="px-3.5 py-2 rounded-full bg-white border border-border text-xs font-semibold cursor-pointer hover:border-amber">
                          {mediaUploading === "cover" ? "Uploading..." : "Upload Cover"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            onChange={(e) => handleProfileMediaUpload("cover", e)}
                            className="hidden"
                          />
                        </label>
                        {profileForm.cover && (
                          <button
                            type="button"
                            onClick={() => {
                              deleteMarketplaceImage({ url: profileForm.cover }).catch(() => {});
                              setProfileForm((p) => ({ ...p, cover: "" }));
                            }}
                            className="px-3 py-2 rounded-full text-rose text-xs font-semibold hover:bg-rose/10"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Creator / Studio Name *</label>
                    <input
                      type="text"
                      required
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Craft Specialization</label>
                    <input
                      type="text"
                      value={profileForm.specialty}
                      onChange={(e) => setProfileForm({ ...profileForm, specialty: e.target.value })}
                      placeholder="e.g. Terracotta Pottery & Ceramics"
                      className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Workshop Location</label>
                    <input
                      type="text"
                      value={profileForm.location}
                      onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })}
                      placeholder="e.g. Jaipur, Rajasthan"
                      className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Skills (comma separated)</label>
                    <input
                      type="text"
                      value={profileForm.skills}
                      onChange={(e) => setProfileForm({ ...profileForm, skills: e.target.value })}
                      placeholder="Wheel Throwing, Natural Glazing"
                      className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">Biography</label>
                  <textarea
                    rows={3}
                    value={profileForm.bio}
                    onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                    placeholder="Share your craft journey, heritage, and techniques..."
                    className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber resize-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={profileSaving || Boolean(mediaUploading)}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-ink text-cream text-sm font-semibold hover:bg-amber-dark transition disabled:opacity-50"
                  >
                    {profileSaving ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
                    Save Profile Changes
                  </button>
                  {currentCreator?.id && (
                    <Link
                      to={`/creator/${currentCreator.id}`}
                      className="text-xs font-semibold text-amber-dark hover:underline"
                    >
                      View Public Profile →
                    </Link>
                  )}
                </div>
              </form>
            )}

            {/* ========================================
                12. ACCOUNT SETTINGS
            ======================================== */}
            {activeTab === "settings" && (
              <AccountSettingsPanel
                roleLabel="Creator"
                onLogout={handleLogout}
                onForceRedirectLogin={handleForceRedirectLogin}
              />
            )}
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
