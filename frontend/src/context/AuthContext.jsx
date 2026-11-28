import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { getCurrentUser, logoutUser } from "../services/authService";

const AuthContext = createContext(null);

const USER_CACHE_KEYS = [
  "makermatch_user",
  "craftconnect_user",
  "access_token",
  "refresh_token",
  "craftconnect_customer_profile",
  "craftconnect_cart",
  "craftconnect_wishlist",
  "craftconnect_orders",
  "craftconnect_notifications",
  "craftconnect_complaints",
  "craftconnect_reviews",
  "craftconnect_conversations",
  "craftconnect_messages",
  "craftconnect_requirements_v1",
  "craftconnect_quotations_v1",
];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const storedUser = localStorage.getItem("makermatch_user");
    if (storedUser) {
      try {
        return JSON.parse(storedUser);
      } catch {
        localStorage.removeItem("makermatch_user");
      }
    }
    return null;
  });
  const [loading, setLoading] = useState(true);

  const clearAuthStorage = useCallback(() => {
    USER_CACHE_KEYS.forEach((key) => localStorage.removeItem(key));
  }, []);

  const logout = useCallback(async () => {
    const refresh = localStorage.getItem("refresh_token");
    clearAuthStorage();
    setUser(null);
    if (refresh) {
      try {
        await logoutUser(refresh);
      } catch {
        // Token already expired or blacklisted
      }
    }
  }, [clearAuthStorage]);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const serverUser = await getCurrentUser();
      if (serverUser && serverUser.id) {
        if (serverUser.is_email_verified === false) {
          clearAuthStorage();
          setUser(null);
          return null;
        }
        setUser((prev) => {
          const merged = { ...prev, ...serverUser };
          localStorage.setItem("makermatch_user", JSON.stringify(merged));
          return merged;
        });
        return serverUser;
      }
    } catch (err) {
      console.warn("Could not refresh authenticated user:", err?.response?.status || err.message);
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        clearAuthStorage();
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
    return null;
  }, [clearAuthStorage]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = (userData, accessToken = null, refreshToken = null) => {
    clearAuthStorage();
    if (accessToken) {
      localStorage.setItem("access_token", accessToken);
    }
    if (refreshToken) {
      localStorage.setItem("refresh_token", refreshToken);
    }

    localStorage.setItem("makermatch_user", JSON.stringify(userData));
    setUser(userData);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        login,
        logout,
        clearAuthStorage,
        loading,
        refreshUser,
        isAuthenticated: Boolean(user && localStorage.getItem("access_token")),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  return useContext(AuthContext);
}
