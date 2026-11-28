import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";

import { useEffect } from "react";

// ======================================================
// ROUTE PROTECTION
// ======================================================

import ProtectedRoute from "./routes/ProtectedRoute";
import RoleRoute, { getRoleDashboardPath } from "./routes/RoleRoute";
import ProfileRoute from "./routes/ProfileRoute";
import { Navigate } from "react-router-dom";
import useAuth from "./hooks/useAuth";

// ======================================================
// CONTEXT PROVIDERS
// ======================================================

import { CartProvider } from "./context/CartContext";
import { CraftsProvider } from "./context/CraftsContext";
import { WishlistProvider } from "./context/WishlistContext";
import { OrdersProvider } from "./context/OrdersContext";
import { NotificationProvider } from "./context/NotificationContext";
import { RequirementQuotationProvider } from "./context/RequirementQuotationContext";
import { ComplaintProvider } from "./context/ComplaintContext";
import { ReviewProvider } from "./context/ReviewContext";

// ======================================================
// MAIN PAGES
// ======================================================

import Home from "./pages/Home";
import Explore from "./pages/Explore";
import Categories from "./pages/Categories";
import Creators from "./pages/Creators";

// ======================================================
// CRAFT
// ======================================================

import CraftDetails from "./pages/CraftDetails";
import Wishlist from "./pages/Wishlist";

// ======================================================
// CREATOR
// ======================================================

import CreatorProfile from "./pages/CreatorProfile";
import CreatorDashboard from "./pages/CreatorDashboard";
import AddCraft from "./pages/AddCraft";
import MyCrafts from "./pages/MyCrafts";
import EditCraft from "./pages/EditCraft";
import CreatorOrders from "./pages/CreatorOrders";
import CustomerRequests from "./pages/CustomerRequests";
import MyBids from "./pages/MyBids";

// ======================================================
// CART / CHECKOUT
// ======================================================

import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import OrderSuccess from "./pages/OrderSuccess";

// ======================================================
// AUTH
// ======================================================

import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import EmailVerification from "./pages/EmailVerification";

// ======================================================
// CUSTOMER / OTHER / ADMIN
// ======================================================

import Requirements from "./pages/Requirements";
import Orders from "./pages/Orders";
import OrderDetails from "./pages/OrderDetails";
import CustomerDashboard from "./pages/CustomerDashboard";
import CustomerProfile from "./pages/CustomerProfile";
import Notifications from "./pages/Notifications";
import Complaints from "./pages/Complaints";
import AdminDashboard from "./pages/AdminDashboard";
import AdminComplaints from "./pages/AdminComplaints";
import CustomerChat from "./pages/chat";
import CreatorChat from "./pages/CreatorChat";

// ======================================================
// ERROR
// ======================================================

import NotFound from "./pages/NotFound";

function DashboardRoute() {
  const { user, isAuthenticated, loading } = useAuth();
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={getRoleDashboardPath(user?.role)} replace />;
}

// ======================================================
// SCROLL TO TOP
// ======================================================

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant",
    });
  }, [pathname]);

  return null;
}

// ======================================================
// APP
// ======================================================

export default function App() {
  return (
    <BrowserRouter>
      <NotificationProvider>
        <OrdersProvider>
          <WishlistProvider>
            <CartProvider>
              <CraftsProvider>
                <ComplaintProvider>
                  <ReviewProvider>
                    <RequirementQuotationProvider>
                      <ScrollToTop />

                      <Routes>

                        {/* ==================================================
                            PUBLIC ROUTES
                        ================================================== */}

                        <Route path="/" element={<Home />} />
                        <Route path="/customer/home" element={<Home />} />
                        <Route path="/explore" element={<Explore />} />
                        <Route path="/customer/explore" element={<Explore />} />
                        <Route path="/categories" element={<Categories />} />
                        <Route path="/customer/categories" element={<Categories />} />
                        <Route path="/creators" element={<Creators />} />
                        <Route path="/customer/creators" element={<Creators />} />
                        <Route path="/craft/:id" element={<CraftDetails />} />
                        <Route path="/creator/:id" element={<CreatorProfile />} />

                        {/* ==================================================
                            AUTH ROUTES
                        ================================================== */}

                        <Route path="/login" element={<Login />} />
                        <Route path="/register" element={<Register />} />
                        <Route path="/forgot-password" element={<ForgotPassword />} />
                        <Route path="/reset-password" element={<ResetPassword />} />
                        <Route path="/reset-password/:token" element={<ResetPassword />} />
                        <Route path="/verify-email" element={<EmailVerification />} />
                        <Route path="/verify-email/:token" element={<EmailVerification />} />

                        {/* ==================================================
                            AUTHENTICATED ROUTES
                        ================================================== */}

                        <Route element={<ProtectedRoute />}>

                          {/* -------------------------------
                              SHARED AUTHENTICATED
                          ------------------------------- */}

                          <Route path="/notifications" element={<Notifications />} />
                          <Route path="/complaints" element={<Complaints />} />
                          <Route path="/orders/:id" element={<OrderDetails />} />
                          <Route path="/profile" element={<ProfileRoute />} />
                          <Route path="/dashboard" element={<DashboardRoute />} />

                          {/* ==================================================
                              CUSTOMER ONLY ROUTES
                          ================================================== */}

                          <Route element={<RoleRoute allowedRoles={["customer"]} />}>
                            <Route path="/customer/dashboard" element={<CustomerDashboard />} />
                            <Route path="/customer/profile" element={<CustomerProfile />} />
                            <Route path="/customer-profile" element={<CustomerProfile />} />
                            <Route path="/requirements" element={<Requirements />} />
                            <Route path="/wishlist" element={<Wishlist />} />
                            <Route path="/cart" element={<Cart />} />
                            <Route path="/checkout" element={<Checkout />} />
                            <Route path="/order-success" element={<OrderSuccess />} />
                            <Route path="/orders" element={<Orders />} />
                            <Route path="/chat" element={<CustomerChat />} />
                          </Route>

                          {/* ==================================================
                              CREATOR ONLY ROUTES
                          ================================================== */}

                          <Route element={<RoleRoute allowedRoles={["creator"]} />}>
                            <Route path="/creator/dashboard" element={<CreatorDashboard />} />
                            <Route path="/creator/profile" element={<CreatorProfile />} />
                            <Route path="/creator/home" element={<CreatorDashboard />} />
                            <Route path="/creator-dashboard" element={<CreatorDashboard />} />
                            <Route path="/creator/my-crafts" element={<MyCrafts />} />
                            <Route path="/creator/crafts" element={<MyCrafts />} />
                            <Route path="/creator/requests" element={<CustomerRequests />} />
                            <Route path="/creator/my-bids" element={<MyBids />} />
                            <Route path="/creator/add-craft" element={<AddCraft />} />
                            <Route path="/creator/edit-craft/:id" element={<EditCraft />} />
                            <Route path="/creator/orders" element={<CreatorOrders />} />
                            <Route path="/creator/chat" element={<CreatorChat />} />
                          </Route>

                          {/* ==================================================
                              ADMIN ONLY ROUTES
                          ================================================== */}

                          <Route element={<RoleRoute allowedRoles={["admin"]} />}>
                            <Route path="/admin" element={<AdminDashboard />} />
                            <Route path="/admin/complaints" element={<AdminComplaints />} />
                          </Route>

                        </Route>

                        {/* ==================================================
                            404
                        ================================================== */}

                        <Route path="*" element={<NotFound />} />

                      </Routes>
                    </RequirementQuotationProvider>
                  </ReviewProvider>
                </ComplaintProvider>
              </CraftsProvider>
            </CartProvider>
          </WishlistProvider>
        </OrdersProvider>
      </NotificationProvider>
    </BrowserRouter>
  );
}