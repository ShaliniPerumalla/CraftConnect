import { Navigate } from "react-router-dom";
import useAuth from "../hooks/useAuth";
import Loader from "../components/Loader";
import { getRoleProfilePath } from "./RoleRoute";

export default function ProfileRoute() {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return <Loader text="Loading profile..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getRoleProfilePath(user?.role)} replace />;
}
