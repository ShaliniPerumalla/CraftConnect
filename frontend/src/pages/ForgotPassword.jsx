import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, ArrowLeft, ArrowRight, AlertCircle, Loader2 } from "lucide-react";

import AuthLayout from "../components/auth/AuthLayout";
import AuthInput from "../components/auth/AuthInput";
import AuthMessage from "../components/auth/AuthMessage";
import { forgotPassword } from "../services/authService";

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [mounted, setMounted] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [otpTiming, setOtpTiming] = useState({ expiresIn: 180, cooldown: 30 });

  useEffect(() => {
    setMounted(true);
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();

    if (!email.trim()) {
      setError("Email is required.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter a valid email address.");
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      const res = await forgotPassword(email.trim().toLowerCase());
      setOtpTiming({
        expiresIn: res?.expires_in_seconds || 180,
        cooldown: res?.resend_cooldown_seconds ?? 30,
      });
      setSent(true);
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          "Could not send password reset code. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div
        className={`transition-all duration-500 ${
          mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
        }`}
      >
        {sent ? (
          <AuthMessage
            type="success"
            title="Check your inbox"
            description={`If an account exists for ${email}, we sent a 6-digit password reset OTP (valid for 3 minutes).`}
            action={
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() =>
                    navigate("/reset-password", {
                      state: {
                        email: email.trim().toLowerCase(),
                        expiresIn: otpTiming.expiresIn,
                        cooldown: otpTiming.cooldown,
                      },
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-ink text-cream font-medium py-3 px-6 hover:bg-amber-dark transition-colors"
                >
                  Enter OTP & Reset Password
                  <ArrowRight className="w-4 h-4" />
                </button>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 text-sm font-medium text-amber-dark hover:text-amber transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to sign in
                </Link>
              </div>
            }
          />
        ) : (
          <>
            <h1 className="font-display text-3xl text-ink mb-2">
              Forgot your password?
            </h1>

            <p className="text-ink-soft text-[15px] mb-6 leading-relaxed">
              Enter the email associated with your CraftConnect account and we'll send a 6-digit OTP to reset your password.
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <AuthInput
                id="email"
                name="email"
                label="Email address"
                type="email"
                icon={Mail}
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError("");
                }}
                autoComplete="email"
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-ink text-cream font-medium py-3.5 transition-all duration-200 hover:bg-amber-dark disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending OTP...
                  </>
                ) : (
                  <>
                    Send reset OTP
                    <ArrowRight className="w-4 h-4" strokeWidth={2} />
                  </>
                )}
              </button>
            </form>

            <Link
              to="/login"
              className="mt-8 inline-flex items-center gap-2 text-sm text-ink-soft hover:text-amber-dark transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
