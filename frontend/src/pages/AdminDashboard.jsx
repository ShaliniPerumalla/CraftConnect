import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  Palette,
  ShoppingBag,
  Package,
  MessageSquareWarning,
  Star,
  Bell,
  TrendingUp,
  Trash2,
} from "lucide-react";

import { useComplaints } from "../context/ComplaintContext";
import { useOrders } from "../context/OrdersContext";
import {
  fetchAdminStatistics,
  fetchAdminUsers,
  updateAdminUser,
  fetchAdminCreators,
  fetchAdminOrders,
  verifyAdminCreator,
  fetchAdminProducts,
  updateAdminProduct,
  deleteAdminProduct,
  fetchAdminReviews,
  deleteAdminReview,
} from "../services/member4Service";

const sidebarItems = [
  { label: "Dashboard", id: "dashboard", icon: LayoutDashboard },
  { label: "Users", id: "users", icon: Users },
  { label: "Creators", id: "creators", icon: Palette },
  { label: "Products", id: "products", icon: Package },
  { label: "Orders", id: "orders", icon: ShoppingBag },
  { label: "Reviews", id: "reviews", icon: Star },
  { label: "Complaints", id: "complaints", icon: MessageSquareWarning, link: "/admin/complaints" },
];

function StatCard({ label, value, icon: Icon, color = "text-forest" }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs text-ink-soft">{label}</p>
          <p className="mt-2 text-2xl font-semibold text-ink">{value}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl bg-cream ${color}`}>
          <Icon size={19} />
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const s = (status || "").toLowerCase();
  let style = "bg-cream text-ink-soft";
  if (s === "delivered" || s === "active" || s === "verified" || s === "resolved") {
    style = "bg-green-50 text-green-700";
  } else if (s === "pending" || s === "design" || s === "in review") {
    style = "bg-amber/15 text-amber-dark";
  } else if (s === "production" || s === "processing" || s === "shipped") {
    style = "bg-blue-50 text-blue-700";
  } else if (s === "cancelled") {
    style = "bg-red-50 text-red-600";
  }

  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${style}`}>
      {status}
    </span>
  );
}

export default function AdminDashboard() {
  const { complaints, statistics: complaintStats } = useComplaints();
  const { orders: contextOrders } = useOrders();

  const [activeTab, setActiveTab] = useState("dashboard");
  const [stats, setStats] = useState({
    users: 0,
    creators: 0,
    orders: 0,
    revenue: 0,
    pending_complaints: 0,
    rating: 5.0,
  });

  const [usersList, setUsersList] = useState([]);
  const [creatorsList, setCreatorsList] = useState([]);
  const [productsList, setProductsList] = useState([]);
  const [reviewsList, setReviewsList] = useState([]);
  const [ordersList, setOrdersList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadAdminData() {
      try {
        const [
          statsData,
          usersData,
          creatorsData,
          ordersData,
          productsData,
          reviewsData,
        ] = await Promise.allSettled([
          fetchAdminStatistics(),
          fetchAdminUsers(),
          fetchAdminCreators(),
          fetchAdminOrders(),
          fetchAdminProducts(),
          fetchAdminReviews(),
        ]);

        if (statsData.status === "fulfilled" && statsData.value) {
          setStats(statsData.value);
        }
        if (usersData.status === "fulfilled" && Array.isArray(usersData.value)) {
          setUsersList(usersData.value);
        }
        if (creatorsData.status === "fulfilled" && Array.isArray(creatorsData.value)) {
          setCreatorsList(creatorsData.value);
        }
        if (ordersData.status === "fulfilled" && Array.isArray(ordersData.value)) {
          setOrdersList(ordersData.value);
        }
        if (productsData.status === "fulfilled" && Array.isArray(productsData.value)) {
          setProductsList(productsData.value);
        }
        if (reviewsData.status === "fulfilled" && Array.isArray(reviewsData.value)) {
          setReviewsList(reviewsData.value);
        }
      } catch (err) {
        console.warn("Failed loading admin portal remote data:", err);
      } finally {
        setLoading(false);
      }
    }
    loadAdminData();
  }, []);

  const handleToggleVerify = async (creatorId, currentStatus) => {
    try {
      await verifyAdminCreator(creatorId, !currentStatus);
      setCreatorsList((prev) =>
        prev.map((c) => (c.id === creatorId ? { ...c, is_verified: !currentStatus } : c))
      );
    } catch (err) {
      alert("Verification update failed: " + (err?.response?.data?.error || err.message));
    }
  };

  const handleToggleUserActive = async (userId, currentStatus) => {
    try {
      await updateAdminUser(userId, { is_active: !currentStatus });
      setUsersList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, is_active: !currentStatus } : u))
      );
    } catch (err) {
      alert("User update failed: " + (err?.response?.data?.error || err.message));
    }
  };

  const handleToggleProductActive = async (productId, currentStatus) => {
    try {
      const updated = await updateAdminProduct(productId, { is_active: !currentStatus });
      setProductsList((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, is_active: updated.is_active ?? !currentStatus } : p))
      );
    } catch (err) {
      alert("Product update failed: " + (err?.response?.data?.error || err.message));
    }
  };

  const handleDeleteProduct = async (productId) => {
    if (!window.confirm("Delete this product from the marketplace?")) return;
    try {
      await deleteAdminProduct(productId);
      setProductsList((prev) => prev.filter((p) => p.id !== productId));
    } catch (err) {
      alert("Delete failed: " + (err?.response?.data?.error || err.message));
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm("Remove this review?")) return;
    try {
      await deleteAdminReview(reviewId);
      setReviewsList((prev) => prev.filter((r) => r.id !== reviewId));
    } catch (err) {
      alert("Review delete failed: " + (err?.response?.data?.error || err.message));
    }
  };

  const displayOrders = ordersList.length > 0 ? ordersList : contextOrders;

  return (
    <main className="min-h-screen bg-cream font-body text-ink">
      <div className="flex min-h-screen">

        {/* SIDEBAR */}
        <aside className="hidden w-64 shrink-0 border-r border-border bg-white lg:block">
          <div className="sticky top-0 p-6 flex flex-col justify-between h-screen">
            <div>
              <div className="flex items-center gap-2 mb-8">
                <div className="w-8 h-8 rounded-lg bg-forest text-white flex items-center justify-center font-bold text-sm">
                  CC
                </div>
                <div>
                  <h2 className="font-semibold text-sm">CraftConnect</h2>
                  <p className="text-[10px] text-amber-dark font-medium uppercase tracking-wider">
                    Admin Portal
                  </p>
                </div>
              </div>

              <nav className="space-y-1">
                {sidebarItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  if (item.link) {
                    return (
                      <Link
                        key={item.label}
                        to={item.link}
                        className="flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-xs font-medium text-ink-soft hover:bg-cream hover:text-ink transition"
                      >
                        <Icon size={17} />
                        {item.label}
                      </Link>
                    );
                  }
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-xs font-medium transition ${
                        isActive
                          ? "bg-forest text-white"
                          : "text-ink-soft hover:bg-cream hover:text-ink"
                      }`}
                    >
                      <Icon size={17} />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-border">
              <Link
                to="/"
                className="text-xs text-ink-soft hover:text-amber-dark transition block"
              >
                ← Return to Platform
              </Link>
            </div>
          </div>
        </aside>

        {/* MAIN SECTION */}
        <section className="min-w-0 flex-1">
          {/* TOP BAR */}
          <header className="border-b border-border bg-white px-6 py-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-wider font-semibold text-amber-dark">
                Administration
              </p>
              <h2 className="text-xl font-display mt-0.5 capitalize">
                {activeTab} Management
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/notifications"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-border text-ink-soft hover:bg-cream"
                title="Notifications"
              >
                <Bell size={16} />
              </Link>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-forest text-xs font-semibold text-white">
                A
              </div>
            </div>
          </header>

          <div className="p-6 sm:p-8 space-y-8">

            {/* DASHBOARD TAB */}
            {activeTab === "dashboard" && (
              <>
                {/* STATS OVERVIEW */}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    label="Platform Users"
                    value={stats.users ?? usersList.length ?? 0}
                    icon={Users}
                    color="text-amber-dark"
                  />
                  <StatCard
                    label="Registered Creators"
                    value={stats.creators ?? creatorsList.length ?? 0}
                    icon={Palette}
                    color="text-purple-600"
                  />
                  <StatCard
                    label="Orders Processed"
                    value={stats.orders ?? displayOrders.length ?? 0}
                    icon={ShoppingBag}
                    color="text-blue-600"
                  />
                  <StatCard
                    label="Pending Issues"
                    value={stats.pending_complaints ?? complaintStats.pending ?? 0}
                    icon={MessageSquareWarning}
                    color="text-red-500"
                  />
                </div>

                {/* REVENUE & QUALITY SUMMARY */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="bg-white border border-border rounded-2xl p-5 shadow-sm flex items-center justify-between">
                    <div>
                      <p className="text-xs text-ink-soft">Delivered Revenue</p>
                      <p className="text-3xl font-display text-forest mt-1">
                        ₹{Number(stats.revenue || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-forest/10 text-forest flex items-center justify-center">
                      <TrendingUp size={22} />
                    </div>
                  </div>

                  <div className="bg-white border border-border rounded-2xl p-5 shadow-sm flex items-center justify-between">
                    <div>
                      <p className="text-xs text-ink-soft">Average Platform Rating</p>
                      <div className="flex items-center gap-2 mt-1">
                        <p className="text-3xl font-display text-ink">{stats.rating ?? 5.0}</p>
                        <div className="flex text-amber-dark">
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} size={15} className="fill-amber-dark text-amber-dark" />
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-amber/15 text-amber-dark flex items-center justify-center">
                      <Star size={22} />
                    </div>
                  </div>
                </div>

                {/* RECENT ORDERS */}
                <section className="bg-white border border-border rounded-3xl p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-amber-dark">
                        Live Transactions
                      </p>
                      <h3 className="font-display text-xl mt-0.5">Recent Platform Orders</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("orders")}
                      className="text-xs font-semibold text-forest hover:underline"
                    >
                      View All Orders →
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-ink-soft uppercase tracking-wider">
                          <th className="py-3 px-3">Order #</th>
                          <th className="py-3 px-3">Customer</th>
                          <th className="py-3 px-3">Creator</th>
                          <th className="py-3 px-3">Amount</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {displayOrders.slice(0, 6).map((order) => (
                          <tr key={order.id} className="hover:bg-cream/40 transition">
                            <td className="py-3 px-3 font-semibold text-ink">
                              #{order.order_number || order.orderNumber || order.id}
                            </td>
                            <td className="py-3 px-3 text-ink-soft">
                              {order.customer?.name || order.customer?.username || order.customerName || "Customer"}
                            </td>
                            <td className="py-3 px-3 text-ink-soft">
                              {order.creator?.name || order.creator?.username || order.creator || "Artisan"}
                            </td>
                            <td className="py-3 px-3 font-medium text-forest">
                              ₹{order.total_amount || order.total || order.price || 0}
                            </td>
                            <td className="py-3 px-3">
                              <StatusBadge status={order.status} />
                            </td>
                            <td className="py-3 px-3 text-right">
                              <Link
                                to={`/orders/${order.id}`}
                                className="text-amber-dark hover:underline font-medium"
                              >
                                Details
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* RECENT COMPLAINTS */}
                <section className="bg-white border border-border rounded-3xl p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-amber-dark">
                        Customer Support
                      </p>
                      <h3 className="font-display text-xl mt-0.5">Support Tickets & Issues</h3>
                    </div>
                    <Link
                      to="/admin/complaints"
                      className="text-xs font-semibold text-forest hover:underline"
                    >
                      Resolve Issues ({complaintStats.pending} pending) →
                    </Link>
                  </div>

                  {complaints.length === 0 ? (
                    <div className="py-8 text-center text-ink-soft text-xs">
                      No unresolved customer complaints right now.
                    </div>
                  ) : (
                    <div className="divide-y divide-border">
                      {complaints.slice(0, 4).map((c) => (
                        <div key={c.id} className="py-3 flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-xs">{c.ticketId || c.id}</span>
                              <StatusBadge status={c.status} />
                              <span className="text-[10px] text-ink-soft">· {c.category}</span>
                            </div>
                            <p className="text-xs text-ink-soft mt-1">{c.subject}</p>
                          </div>
                          <Link
                            to="/admin/complaints"
                            className="px-3 py-1 rounded-full border border-border text-[11px] hover:bg-cream"
                          >
                            Manage
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* USERS TAB */}
            {activeTab === "users" && (
              <section className="bg-white border border-border rounded-3xl p-6 shadow-sm">
                <h3 className="font-display text-xl mb-4">Platform Users & Roles</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-ink-soft uppercase tracking-wider">
                        <th className="py-3 px-3">Username</th>
                        <th className="py-3 px-3">Email</th>
                        <th className="py-3 px-3">Role</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {usersList.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 px-3 font-semibold text-ink">{u.username}</td>
                          <td className="py-3 px-3 text-ink-soft">{u.email}</td>
                          <td className="py-3 px-3 capitalize font-medium text-amber-dark">{u.role}</td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${u.is_active ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                              {u.is_active ? "Active" : "Disabled"}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleUserActive(u.id, u.is_active)}
                              className="px-3 py-1 rounded-full border border-border text-xs hover:bg-cream"
                            >
                              {u.is_active ? "Disable" : "Activate"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* CREATORS TAB */}
            {activeTab === "creators" && (
              <section className="bg-white border border-border rounded-3xl p-6 shadow-sm">
                <h3 className="font-display text-xl mb-4">Creator Verification & Profiles</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-ink-soft uppercase tracking-wider">
                        <th className="py-3 px-3">Creator Name</th>
                        <th className="py-3 px-3">Specialty</th>
                        <th className="py-3 px-3">Rating</th>
                        <th className="py-3 px-3">Verification</th>
                        <th className="py-3 px-3 text-right">Toggle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {creatorsList.map((c) => (
                        <tr key={c.id}>
                          <td className="py-3 px-3 font-semibold text-ink">{c.name}</td>
                          <td className="py-3 px-3 text-ink-soft">{c.specialty || "Custom Crafts"}</td>
                          <td className="py-3 px-3 text-amber-dark font-medium">{c.rating}★ ({c.reviews_count} reviews)</td>
                          <td className="py-3 px-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${c.is_verified ? "bg-green-50 text-green-700" : "bg-amber-100 text-amber-800"}`}>
                              {c.is_verified ? "Verified" : "Pending"}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleVerify(c.id, c.is_verified)}
                              className="px-3 py-1 rounded-full border border-border text-xs hover:bg-cream"
                            >
                              {c.is_verified ? "Unverify" : "Verify"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* PRODUCTS TAB */}
            {activeTab === "products" && (
              <section className="bg-white border border-border rounded-3xl p-6 shadow-sm">
                <h3 className="font-display text-xl mb-4">Marketplace Products</h3>
                {productsList.length === 0 ? (
                  <p className="text-sm text-ink-soft py-6 text-center">No products published yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border text-ink-soft uppercase tracking-wider">
                          <th className="py-3 px-3">Craft</th>
                          <th className="py-3 px-3">Creator</th>
                          <th className="py-3 px-3">Price</th>
                          <th className="py-3 px-3">Stock</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {productsList.map((p) => (
                          <tr key={p.id}>
                            <td className="py-3 px-3 font-semibold text-ink">{p.name}</td>
                            <td className="py-3 px-3 text-ink-soft">{p.creator_name || "Creator"}</td>
                            <td className="py-3 px-3 font-semibold text-forest">₹{Number(p.price).toLocaleString("en-IN")}</td>
                            <td className="py-3 px-3">{p.stock}</td>
                            <td className="py-3 px-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${p.is_active ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                                {p.is_active ? "Published" : "Hidden"}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => handleToggleProductActive(p.id, p.is_active)}
                                className="px-3 py-1 rounded-full border border-border text-xs hover:bg-cream"
                              >
                                {p.is_active ? "Hide" : "Publish"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(p.id)}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-red-200 text-red-600 text-xs hover:bg-red-50"
                              >
                                <Trash2 size={12} /> Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* REVIEWS TAB */}
            {activeTab === "reviews" && (
              <section className="bg-white border border-border rounded-3xl p-6 shadow-sm">
                <h3 className="font-display text-xl mb-4">Customer Reviews Moderation</h3>
                {reviewsList.length === 0 ? (
                  <p className="text-sm text-ink-soft py-6 text-center">No customer reviews submitted yet.</p>
                ) : (
                  <div className="divide-y divide-border">
                    {reviewsList.map((r) => (
                      <div key={r.id} className="py-4 flex items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-ink">{r.customer?.name || r.customer?.username || "Customer"}</span>
                            <span className="text-ink-soft">→ {r.creator?.name || r.creator?.username || "Creator"}</span>
                            {r.product_title && <span className="text-forest font-medium">({r.product_title})</span>}
                            <span className="text-amber-dark font-semibold">{r.rating}★</span>
                          </div>
                          <p className="text-sm text-ink-soft mt-1">{r.comment}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteReview(r.id)}
                          className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-red-200 text-red-600 text-xs hover:bg-red-50"
                        >
                          <Trash2 size={12} /> Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ORDERS TAB */}
            {activeTab === "orders" && (
              <section className="bg-white border border-border rounded-3xl p-6 shadow-sm">
                <h3 className="font-display text-xl mb-4">All Platform Orders</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-border text-ink-soft uppercase tracking-wider">
                        <th className="py-3 px-3">Order Number</th>
                        <th className="py-3 px-3">Customer</th>
                        <th className="py-3 px-3">Creator</th>
                        <th className="py-3 px-3">Amount</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3 text-right">Tracker</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {displayOrders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-3 px-3 font-semibold text-ink">#{o.order_number || o.orderNumber || o.id}</td>
                          <td className="py-3 px-3 text-ink-soft">{o.customer?.name || o.customer?.username || "Customer"}</td>
                          <td className="py-3 px-3 text-ink-soft">{o.creator?.name || o.creator?.username || "Creator"}</td>
                          <td className="py-3 px-3 font-semibold text-forest">₹{o.total_amount || o.total || o.price}</td>
                          <td className="py-3 px-3"><StatusBadge status={o.status} /></td>
                          <td className="py-3 px-3 text-right">
                            <Link to={`/orders/${o.id}`} className="text-amber-dark hover:underline">
                              View Order
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

          </div>
        </section>

      </div>
    </main>
  );
}