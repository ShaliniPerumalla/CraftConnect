import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Mail, AlertCircle, Loader2, Clock, RefreshCw } from "lucide-react";

import AuthLayout from "../components/auth/AuthLayout";
import PasswordInput from "../components/auth/PasswordInput";
import PasswordStrength from "../components/auth/PasswordStrength";
import AuthMessage from "../components/auth/AuthMessage";
import { resendEmailOTP, resetPassword } from "../services/authService";

function validate({ email, otp, password, confirmPassword }) {
  const errors = {};

  if (!email.trim()) {
    errors.email = "Email is required.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.email = "Enter a valid email address.";
  }

  if (!/^\d{6}$/.test(otp.trim())) {
    errors.otp = "Enter the 6-digit OTP from your email.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < 6) {
    errors.password = "Use at least 6 characters.";
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (confirmPassword !== password) {
    errors.confirmPassword = "Passwords don't match.";
  }

  return errors;
}

export default function ResetPassword() {
  const navigate = useNavigate();
  const location = useLocation();

  const [mounted, setMounted] = useState(false);

  const [form, setForm] = useState({
    email: location.state?.email || "",
    otp: "",
    password: "",
    confirmPassword: "",
  });

  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [expiryLeft, setExpiryLeft] = useState(location.state?.expiresIn || 180);
  const [cooldownLeft, setCooldownLeft] = useState(location.state?.cooldown ?? 30);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (expiryLeft <= 0) return;
    const timer = setInterval(() => setExpiryLeft((p) => Math.max(0, p - 1)), 1000);
    return () => clearInterval(timer);
  }, [expiryLeft]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = setInterval(() => setCooldownLeft((p) => Math.max(0, p - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  const formatSeconds = (secs) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((current) => ({
      ...current,
      [name]: name === "otp" ? value.replace(/\D/g, "").slice(0, 6) : value,
    }));

    if (errors[name]) {
      setErrors((current) => ({
        ...current,
        [name]: undefined,
      }));
    }
    if (serverError) setServerError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const nextErrors = validate(form);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    setServerError("");
    setInfoMessage("");
    try {
      await resetPassword({
        email: form.email.trim().toLowerCase(),
        otp: form.otp.trim(),
        password: form.password,
      });
      setDone(true);
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        "Password reset failed. Verify your OTP and try again.";
      if (msg.toLowerCase().includes("expired")) {
        setExpiryLeft(0);
      }
      setServerError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendResetOtp() {
    setServerError("");
    setInfoMessage("");
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setServerError("Enter a valid email address first to resend the reset OTP.");
      return;
    }
    setResending(true);
    try {
      const res = await resendEmailOTP({
        email: form.email.trim().toLowerCase(),
        purpose: "password_reset",
      });
      setForm((prev) => ({ ...prev, otp: "" }));
      setExpiryLeft(res?.expires_in_seconds || 180);
      setCooldownLeft(res?.resend_cooldown_seconds ?? 30);
      setInfoMessage("A fresh 6-digit password reset OTP has been sent to your email.");
    } catch (err) {
      const data = err?.response?.data;
      if (data?.retry_after) setCooldownLeft(Number(data.retry_after));
      setServerError(data?.error || "Could not resend reset OTP.");
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthLayout>
      <div
        className={`transition-all duration-500 ${
          mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
        }`}
      >
        {done ? (
          <AuthMessage
            type="success"
            title="Password updated"
            description="Your password has been successfully changed."
            action={
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="inline-flex items-center gap-2 rounded-xl bg-ink text-cream font-medium py-3 px-6 transition-all duration-200 hover:bg-amber-dark"
              >
                Sign in
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </button>
            }
          />
        ) : (
          <>
            <h1 className="font-display text-3xl text-ink mb-2">
              Set a new password
            </h1>

            <p className="text-ink-soft text-[15px] mb-6">
              Enter the OTP sent to your email and choose a new password.
            </p>

            {infoMessage && (
              <div className="mb-4 p-3 rounded-xl bg-green-50 border border-green-200 text-green-700 text-xs">
                {infoMessage}
              </div>
            )}

            {serverError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle size={15} />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft"
                  />
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-cream/40 text-sm text-ink outline-none focus:border-amber"
                  />
                </div>
                {errors.email && (
                  <p className="text-xs text-rose-600 mt-1">{errors.email}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-ink">
                    6-digit OTP
                  </label>
                  <span className="inline-flex items-center gap-1 text-xs text-ink-soft">
                    <Clock size={12} />
                    {expiryLeft > 0 ? `Expires in ${formatSeconds(expiryLeft)}` : "OTP expired"}
                  </span>
                </div>
                <input
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={form.otp}
                  onChange={handleChange}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-4 py-3 rounded-xl border border-border bg-cream/40 text-center tracking-[0.3em] font-semibold text-sm text-ink outline-none focus:border-amber"
                />
                <div className="flex items-center justify-between mt-1.5">
                  {errors.otp ? (
                    <p className="text-xs text-rose-600">{errors.otp}</p>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={handleResendResetOtp}
                    disabled={resending || cooldownLeft > 0}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-dark hover:underline disabled:opacity-50 disabled:no-underline"
                  >
                    <RefreshCw size={12} className={resending ? "animate-spin" : ""} />
                    {cooldownLeft > 0 ? `Resend OTP in ${cooldownLeft}s` : "Resend OTP"}
                  </button>
                </div>
              </div>

              <div>
                <PasswordInput
                  id="password"
                  name="password"
                  label="New password"
                  placeholder="At least 6 characters"
                  value={form.password}
                  onChange={handleChange}
                  error={errors.password}
                  autoComplete="new-password"
                />
                <PasswordStrength password={form.password} />
              </div>

              <PasswordInput
                id="confirmPassword"
                name="confirmPassword"
                label="Confirm password"
                placeholder="Re-enter your password"
                value={form.confirmPassword}
                onChange={handleChange}
                error={errors.confirmPassword}
                autoComplete="new-password"
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-ink text-cream font-medium py-3.5 transition-all duration-200 hover:bg-amber-dark disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Updating…
                  </>
                ) : (
                  <>
                    Reset password
                    <ArrowRight className="w-4 h-4" strokeWidth={2} />
                  </>
                )}
              </button>
            </form>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
