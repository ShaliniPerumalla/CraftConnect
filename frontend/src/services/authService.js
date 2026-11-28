import api from "./api";

export const loginUser = async (credentials) => {
  const response = await api.post("/auth/login/", credentials);
  return response.data;
};

export const registerUser = async (userData) => {
  const response = await api.post("/auth/register/", userData);
  return response.data;
};

export const verifyEmailOTP = async ({ email, otp, purpose = "register" }) => {
  const response = await api.post("/auth/verify-otp/", { email, otp, purpose });
  return response.data;
};

export const resendEmailOTP = async ({ email, purpose = "register" }) => {
  const response = await api.post("/auth/resend-otp/", { email, purpose });
  return response.data;
};

export const logoutUser = async (refreshToken) => {
  const response = await api.post("/auth/logout/", { refresh: refreshToken });
  return response.data;
};

export const forgotPassword = async (email) => {
  const response = await api.post("/auth/forgot-password/", { email });
  return response.data;
};

export const resetPassword = async ({ email, otp, password }) => {
  const response = await api.post("/auth/reset-password/", {
    email,
    otp,
    password,
  });
  return response.data;
};

export const verifyEmail = async (token) => {
  const response = await api.post("/auth/verify-otp/", { otp: token });
  return response.data;
};

export const getCurrentUser = async () => {
  const response = await api.get("/auth/me/");
  return response.data;
};

export const updateCurrentUser = async (profileData) => {
  const response = await api.patch("/auth/me/", profileData);
  return response.data;
};

export const logoutAllDevices = async () => {
  const response = await api.post("/auth/logout-all/");
  return response.data;
};

export const fetchActiveSessions = async () => {
  const response = await api.get("/auth/sessions/");
  return response.data;
};

export const deactivateAccount = async ({ password, reason = "" }) => {
  const response = await api.post("/auth/account/deactivate/", { password, reason });
  return response.data;
};

export const reactivateAccount = async ({ email, password, otp = "" }) => {
  const payload = { email, password };
  if (otp) payload.otp = otp;
  const response = await api.post("/auth/account/reactivate/", payload);
  return response.data;
};

export const deleteAccountPermanently = async ({ password, confirm_text }) => {
  const response = await api.post("/auth/account/delete/", {
    password,
    confirm_text,
    confirm: confirm_text === "DELETE",
  });
  return response.data;
};
