import { Navigate, Outlet } from "react-router-dom";
import useAuth from "../hooks/useAuth";
import Loader from "../components/Loader";

export function getRoleDashboardPath(role) {
  if (role === "creator") return "/creator/dashboard";
  if (role === "admin") return "/admin";
  return "/customer/dashboard";
}

export function getRoleProfilePath(role) {
  if (role === "creator") return "/creator/profile";
  if (role === "admin") return "/admin";
  return "/customer/profile";
}

export default function RoleRoute({ allowedRoles }) {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return <Loader text="Loading..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user?.role)) {
    return <Navigate to={getRoleDashboardPath(user?.role)} replace />;
  }

  return <Outlet />;
}
