import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Hammer,
  AlertCircle,
  Loader2,
} from "lucide-react";
import useAuth from "../hooks/useAuth";
import * as authService from "../services/authService";

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState("customer");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [reactivationState, setReactivationState] = useState({
    required: false,
    email: "",
    otpSent: false,
    otp: "",
    processing: false,
    message: "",
  });

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setUnverifiedEmail("");

    if (!formData.email.trim() || !formData.password) {
      setError("Please enter both email and password.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      const serverData = await authService.loginUser({
        email: formData.email.trim(),
        password: formData.password,
        role,
      });

      if (!serverData?.access || !serverData?.user) {
        setError("Authentication response was incomplete. Please try again.");
        return;
      }

      login(serverData.user, serverData.access, serverData.refresh);

      const userRole = serverData.user.role || role;
      if (userRole === "creator") {
        navigate("/creator/dashboard");
      } else if (userRole === "admin") {
        navigate("/admin");
      } else {
        navigate("/customer/dashboard");
      }
    } catch (err) {
      const data = err?.response?.data;
      if (data?.requires_verification) {
        setUnverifiedEmail(data.email || formData.email.trim());
      }
      if (data?.requires_reactivation) {
        setReactivationState({
          required: true,
          email: data.email || formData.email.trim(),
          otpSent: false,
          otp: "",
          processing: false,
          message: "",
        });
      }
      setError(
        data?.error ||
          data?.detail ||
          "Invalid credentials or unable to reach authentication server."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReactivationOTP = async () => {
    setReactivationState((prev) => ({ ...prev, processing: true, message: "" }));
    setError("");
    try {
      const res = await authService.reactivateAccount({
        email: reactivationState.email || formData.email.trim(),
        password: formData.password,
      });
      setReactivationState((prev) => ({
        ...prev,
        otpSent: Boolean(res.otp_sent),
        processing: false,
        message: res.message || "Enter the 6-digit OTP sent to your email.",
      }));
    } catch (err) {
      setError(err?.response?.data?.error || "Could not request reactivation OTP.");
      setReactivationState((prev) => ({ ...prev, processing: false }));
    }
  };

  const handleConfirmReactivation = async () => {
    if (!reactivationState.otp.trim()) {
      setError("Please enter the 6-digit reactivation OTP.");
      return;
    }
    setReactivationState((prev) => ({ ...prev, processing: true }));
    setError("");
    try {
      const serverData = await authService.reactivateAccount({
        email: reactivationState.email || formData.email.trim(),
        password: formData.password,
        otp: reactivationState.otp.trim(),
      });
      if (serverData?.access && serverData?.user) {
        login(serverData.user, serverData.access, serverData.refresh);
        const userRole = serverData.user.role || role;
        navigate(userRole === "creator" ? "/creator/dashboard" : userRole === "admin" ? "/admin" : "/customer/dashboard");
      }
    } catch (err) {
      setError(err?.response?.data?.error || "Invalid or expired reactivation OTP.");
      setReactivationState((prev) => ({ ...prev, processing: false }));
    }
  };

  return (
    <div className="min-h-screen bg-cream flex items-center justify-center px-4 py-10">
      <div className="fixed top-0 left-0 w-72 h-72 bg-terracotta-light/30 rounded-full blur-3xl -z-0" />
      <div className="fixed bottom-0 right-0 w-80 h-80 bg-sage-light/30 rounded-full blur-3xl -z-0" />

      <div className="relative z-10 w-full max-w-5xl grid lg:grid-cols-2 bg-white rounded-[2rem] overflow-hidden shadow-xl border border-border">
        {/* LEFT SIDE */}
        <div className="hidden lg:flex relative bg-ink text-cream p-12 flex-col justify-between overflow-hidden">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-terracotta/20 blur-2xl" />
          <div className="absolute -bottom-20 -left-20 w-64 h-64 rounded-full bg-sage/20 blur-2xl" />

          <div className="relative">
            <Link to="/" className="flex items-center gap-2">
              <span className="font-display italic text-3xl">Craft</span>
              <span className="font-display font-semibold text-3xl text-terracotta-light -ml-2">
                Connect
              </span>
            </Link>

            <div className="mt-20 max-w-md">
              <div className="w-14 h-14 rounded-2xl bg-terracotta/20 flex items-center justify-center">
                <Hammer size={27} className="text-terracotta-light" />
              </div>

              <h1 className="font-display text-5xl leading-tight mt-7">
                Welcome back to the
                <span className="italic text-terracotta-light"> workshop.</span>
              </h1>

              <p className="text-cream/65 mt-6 text-base leading-relaxed">
                Discover handmade pieces, reconnect with your favourite creators, and keep the story behind every craft alive.
              </p>
            </div>
          </div>

          <p className="relative text-xs text-cream/40">
            Handmade with care. Connected with people.
          </p>
        </div>

        {/* RIGHT SIDE */}
        <div className="p-7 sm:p-10 lg:p-12">
          <div className="lg:hidden mb-8">
            <Link to="/" className="flex items-center gap-2">
              <span className="font-display italic text-2xl text-ink">Craft</span>
              <span className="font-display font-semibold text-2xl text-terracotta-dark -ml-2">
                Connect
              </span>
            </Link>
          </div>

          <div>
            <p className="text-sm font-medium text-terracotta-dark">Welcome back</p>
            <h2 className="font-display text-4xl text-ink mt-2">
              Sign in to CraftConnect
            </h2>
            <p className="text-sm text-ink-soft mt-3">
              Continue discovering and supporting independent creators.
            </p>
          </div>

          {/* Role Selection */}
          <div className="mt-7">
            <label className="text-sm font-medium text-ink">I am a</label>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <button
                type="button"
                onClick={() => setRole("customer")}
                className={`p-4 rounded-xl border text-left transition-all ${
                  role === "customer"
                    ? "border-terracotta bg-terracotta-light/20"
                    : "border-border hover:border-terracotta/50"
                }`}
              >
                <p className="font-medium text-ink">Customer</p>
                <p className="text-xs text-ink-soft mt-1">
                  I want to discover crafts
                </p>
              </button>

              <button
                type="button"
                onClick={() => setRole("creator")}
                className={`p-4 rounded-xl border text-left transition-all ${
                  role === "creator"
                    ? "border-sage bg-sage-light/30"
                    : "border-border hover:border-sage/50"
                }`}
              >
                <p className="font-medium text-ink">Creator</p>
                <p className="text-xs text-ink-soft mt-1">
                  I want to sell my work
                </p>
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-6 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {unverifiedEmail && (
                <button
                  type="button"
                  onClick={() =>
                    navigate("/verify-email", {
                      state: { email: unverifiedEmail, role },
                    })
                  }
                  className="inline-flex items-center gap-1 font-semibold underline text-amber-dark"
                >
                  Verify your email with OTP →
                </button>
              )}

              {reactivationState.required && (
                <div className="pt-2 border-t border-rose-200 space-y-2.5">
                  {!reactivationState.otpSent ? (
                    <button
                      type="button"
                      disabled={reactivationState.processing}
                      onClick={handleRequestReactivationOTP}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-dark text-white text-xs font-semibold hover:bg-amber-800"
                    >
                      {reactivationState.processing ? "Sending OTP..." : "Send Reactivation OTP to Email"}
                    </button>
                  ) : (
                    <div className="space-y-2">
                      {reactivationState.message && (
                        <p className="text-forest font-medium">{reactivationState.message}</p>
                      )}
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={reactivationState.otp}
                          onChange={(e) =>
                            setReactivationState((prev) => ({ ...prev, otp: e.target.value }))
                          }
                          placeholder="6-digit OTP"
                          maxLength={6}
                          className="flex-1 px-3 py-2 rounded-xl border border-border bg-white text-ink text-xs"
                        />
                        <button
                          type="button"
                          disabled={reactivationState.processing}
                          onClick={handleConfirmReactivation}
                          className="px-4 py-2 rounded-xl bg-forest text-white text-xs font-semibold hover:bg-forest/90"
                        >
                          {reactivationState.processing ? "Restoring..." : "Reactivate & Sign In"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label htmlFor="email" className="text-sm font-medium text-ink">
                Email address
              </label>
              <div className="relative mt-2">
                <Mail
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"
                />
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="you@example.com"
                  className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-border bg-cream/40 text-ink placeholder:text-ink-soft/60 outline-none focus:border-terracotta focus:ring-2 focus:ring-terracotta/10 transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-ink">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-terracotta-dark hover:underline"
                >
                  Forgot password?
                </Link>
              </div>

              <div className="relative mt-2">
                <Lock
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"
                />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Enter your password"
                  className="w-full pl-11 pr-12 py-3.5 rounded-xl border border-border bg-cream/40 text-ink placeholder:text-ink-soft/60 outline-none focus:border-terracotta focus:ring-2 focus:ring-terracotta/10 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-ink text-cream font-medium hover:bg-terracotta-dark disabled:opacity-60 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>

          <div className="mt-7 text-center">
            <p className="text-sm text-ink-soft">
              Don't have an account?{" "}
              <Link
                to="/register"
                className="font-medium text-terracotta-dark hover:underline"
              >
                Create one
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
