import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  Mail,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Clock,
} from "lucide-react";
import AuthLayout from "../components/auth/AuthLayout";
import useAuth from "../hooks/useAuth";
import { resendEmailOTP, verifyEmailOTP } from "../services/authService";

export default function EmailVerification() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { login } = useAuth();

  const initialEmail =
    location.state?.email || searchParams.get("email") || "";

  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState("");
  const [expiryLeft, setExpiryLeft] = useState(
    location.state?.expiresIn || 180
  );
  const [cooldownLeft, setCooldownLeft] = useState(
    location.state?.cooldown ?? 30
  );
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState(
    initialEmail
      ? `We sent a 6-digit verification code to ${initialEmail}. It is valid for 3 minutes.`
      : "Enter your registered email and the 6-digit OTP code."
  );
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (expiryLeft <= 0) return;
    const timer = setInterval(() => {
      setExpiryLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [expiryLeft]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = setInterval(() => {
      setCooldownLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownLeft]);

  const formatSeconds = (secs) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  async function handleVerify(e) {
    e.preventDefault();
    setError("");

    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Please enter the 6-digit numeric OTP code.");
      return;
    }
    if (expiryLeft === 0) {
      setError("Your 3-minute OTP has expired. Click Resend OTP to get a fresh code.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await verifyEmailOTP({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        purpose: "register",
      });

      setVerified(true);
      if (res?.access && res?.user) {
        login(res.user, res.access, res.refresh);
        const role = res.user.role;
        setTimeout(() => {
          if (role === "creator") navigate("/creator/dashboard");
          else if (role === "admin") navigate("/admin");
          else navigate("/customer/dashboard");
        }, 900);
      } else {
        setTimeout(() => navigate("/login"), 1000);
      }
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        "Verification failed. Please check the OTP and try again.";
      if (msg.toLowerCase().includes("expired")) {
        setExpiryLeft(0);
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setError("");
    if (!email.trim()) {
      setError("Enter your email address first to resend OTP.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    setResending(true);
    try {
      const res = await resendEmailOTP({
        email: email.trim().toLowerCase(),
        purpose: "register",
      });
      setOtp("");
      setExpiryLeft(res?.expires_in_seconds || 180);
      setCooldownLeft(res?.resend_cooldown_seconds ?? 30);
      setInfo(`A fresh 6-digit OTP has been sent to ${email.trim().toLowerCase()}. Valid for 3 minutes.`);
    } catch (err) {
      const data = err?.response?.data;
      if (data?.retry_after) {
        setCooldownLeft(Number(data.retry_after));
      }
      setError(data?.error || "Could not resend OTP. Please try again.");
    } finally {
      setResending(false);
    }
  }

  if (verified) {
    return (
      <AuthLayout>
        <div className="text-center py-8 space-y-4">
          <div className="w-16 h-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center mx-auto">
            <CheckCircle2 size={32} />
          </div>
          <h1 className="font-display text-3xl text-ink">Email Verified!</h1>
          <p className="text-sm text-ink-soft">
            Your CraftConnect account is now active. Redirecting you to your dashboard...
          </p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber/15 text-amber-dark text-xs font-semibold mb-4">
          <ShieldCheck size={14} />
          Email Verification
        </div>

        <h1 className="font-display text-3xl text-ink mb-2">
          Verify your email
        </h1>
        <p className="text-ink-soft text-sm mb-6 leading-relaxed">{info}</p>

        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <label htmlFor="verify-email" className="block text-sm font-medium text-ink mb-1.5">
              Email address
            </label>
            <div className="relative">
              <Mail
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-soft"
              />
              <input
                id="verify-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-border bg-cream/40 text-sm text-ink outline-none focus:border-amber"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="otp-code" className="block text-sm font-medium text-ink">
                6-digit OTP code
              </label>
              <span className="inline-flex items-center gap-1 text-xs text-ink-soft">
                <Clock size={12} />
                {expiryLeft > 0
                  ? `Expires in ${formatSeconds(expiryLeft)}`
                  : "OTP expired"}
              </span>
            </div>
            <input
              id="otp-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="Enter 6-digit OTP"
              className="w-full px-4 py-3.5 rounded-xl border border-border bg-cream/40 text-center tracking-[0.4em] text-lg font-semibold text-ink outline-none focus:border-amber"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || expiryLeft === 0}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-ink text-cream font-medium py-3.5 hover:bg-amber-dark disabled:opacity-60 transition-colors"
          >
            {submitting ? (
              <>
                <Loader2 size={17} className="animate-spin" />
                Verifying...
              </>
            ) : (
              <>
                Verify & Activate Account
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-border flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={handleResend}
            disabled={resending || cooldownLeft > 0}
            className="inline-flex items-center gap-1.5 font-semibold text-amber-dark hover:underline disabled:opacity-50 disabled:no-underline"
          >
            <RefreshCw size={13} className={resending ? "animate-spin" : ""} />
            {cooldownLeft > 0
              ? `Resend OTP in ${cooldownLeft}s`
              : "Resend OTP"}
          </button>

          <Link to="/login" className="text-ink-soft hover:text-ink">
            Back to Sign in
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
