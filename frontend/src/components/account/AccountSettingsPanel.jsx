import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LogOut,
  MonitorSmartphone,
  PauseCircle,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  deactivateAccount,
  deleteAccountPermanently,
  fetchActiveSessions,
  logoutAllDevices,
} from "../../services/authService";

export default function AccountSettingsPanel({
  roleLabel = "Account",
  onLogout,
  onForceRedirectLogin,
}) {
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const [deactPassword, setDeactPassword] = useState("");
  const [deactReason, setDeactReason] = useState("");
  const [deactConfirm, setDeactConfirm] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const [loggingOutAll, setLoggingOutAll] = useState(false);
  const [statusMessage, setStatusMessage] = useState({ type: "", text: "" });

  useEffect(() => {
    setLoadingSessions(true);
    fetchActiveSessions()
      .then((list) => {
        if (Array.isArray(list)) setSessions(list);
      })
      .catch(() => {})
      .finally(() => setLoadingSessions(false));
  }, []);

  const clearFeedback = () => setStatusMessage({ type: "", text: "" });

  const handleLogoutAll = async () => {
    clearFeedback();
    if (
      !window.confirm(
        "Sign out from all active browsers and devices? You will need to sign in again everywhere."
      )
    ) {
      return;
    }
    setLoggingOutAll(true);
    try {
      await logoutAllDevices();
      if (onForceRedirectLogin) {
        onForceRedirectLogin();
      } else if (onLogout) {
        await onLogout();
      }
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err?.response?.data?.error || "Failed to log out from all devices.",
      });
    } finally {
      setLoggingOutAll(false);
    }
  };

  const handleDeactivate = async (e) => {
    e.preventDefault();
    clearFeedback();
    if (!deactPassword) {
      setStatusMessage({ type: "error", text: "Enter your password to deactivate your account." });
      return;
    }
    if (!deactConfirm) {
      setStatusMessage({
        type: "error",
        text: "Please check the confirmation box before deactivating.",
      });
      return;
    }

    setDeactivating(true);
    try {
      await deactivateAccount({ password: deactPassword, reason: deactReason });
      setStatusMessage({
        type: "success",
        text: "Your account has been deactivated. Signing out...",
      });
      setTimeout(() => {
        if (onForceRedirectLogin) {
          onForceRedirectLogin();
        } else if (onLogout) {
          onLogout();
        }
      }, 1000);
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err?.response?.data?.error || "Could not deactivate account.",
      });
    } finally {
      setDeactivating(false);
    }
  };

  const handlePermanentDelete = async (e) => {
    e.preventDefault();
    clearFeedback();
    if (!deletePassword) {
      setStatusMessage({ type: "error", text: "Password is required for permanent deletion." });
      return;
    }
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      setStatusMessage({
        type: "error",
        text: 'Type "DELETE" in the confirmation box to proceed.',
      });
      return;
    }
    if (
      !window.confirm(
        "Are you sure you want to permanently delete your CraftConnect account? This anonymizes your profile and cannot be undone."
      )
    ) {
      return;
    }

    setDeleting(true);
    try {
      await deleteAccountPermanently({
        password: deletePassword,
        confirm_text: deleteConfirmText.trim().toUpperCase(),
      });
      setStatusMessage({
        type: "success",
        text: "Account permanently deleted. Completed transaction records remain archived per retention policy.",
      });
      setTimeout(() => {
        if (onForceRedirectLogin) {
          onForceRedirectLogin();
        } else if (onLogout) {
          onLogout();
        }
      }, 1200);
    } catch (err) {
      setStatusMessage({
        type: "error",
        text: err?.response?.data?.error || "Could not permanently delete account.",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">
        <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
          Security & Privacy
        </p>
        <h2 className="font-display text-2xl sm:text-3xl mt-1">
          {roleLabel} Account Settings
        </h2>
        <p className="text-sm text-ink-soft mt-1">
          Manage your active sessions, temporary account deactivation, or permanent account deletion.
        </p>
      </div>

      {statusMessage.text && (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm flex items-center gap-2 ${
            statusMessage.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-700"
              : "bg-green-50 border-green-200 text-green-700"
          }`}
        >
          {statusMessage.type === "error" ? (
            <ShieldAlert size={16} />
          ) : (
            <CheckCircle2 size={16} />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* SESSION CONTROLS */}
      <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber/15 text-amber-dark flex items-center justify-center shrink-0">
              <MonitorSmartphone size={20} />
            </div>
            <div>
              <h3 className="font-display text-xl text-ink">Sessions & Sign Out</h3>
              <p className="text-xs text-ink-soft mt-0.5">
                Log out from this browser or invalidate all active sessions across every device.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-border text-xs font-semibold text-ink hover:bg-cream transition"
              >
                <LogOut size={14} />
                Logout (This Device)
              </button>
            )}
            <button
              type="button"
              disabled={loggingOutAll}
              onClick={handleLogoutAll}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark transition disabled:opacity-50"
            >
              {loggingOutAll ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <MonitorSmartphone size={14} />
              )}
              Logout From All Devices
            </button>
          </div>
        </div>

        <div className="border-t border-border pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft mb-3">
            Recent Sign-In Sessions
          </p>
          {loadingSessions ? (
            <p className="text-xs text-ink-soft">Loading session history...</p>
          ) : sessions.length === 0 ? (
            <p className="text-xs text-ink-soft">Current browser session active.</p>
          ) : (
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-cream/60 border border-border px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink truncate">
                      {s.device_label || "Web Browser"}
                    </p>
                    <p className="text-[11px] text-ink-soft">
                      {s.ip_address ? `IP: ${s.ip_address} · ` : ""}
                      {new Date(s.created_at).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                      s.is_active
                        ? "bg-green-50 text-green-700"
                        : "bg-gray-100 text-ink-soft"
                    }`}
                  >
                    {s.is_active ? "Active" : "Signed Out"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* DEACTIVATE ACCOUNT */}
      <form
        onSubmit={handleDeactivate}
        className="bg-white border border-amber/30 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber/15 text-amber-dark flex items-center justify-center shrink-0">
            <PauseCircle size={20} />
          </div>
          <div>
            <h3 className="font-display text-xl text-ink">Deactivate Account Temporarily</h3>
            <p className="text-xs text-ink-soft mt-1 leading-relaxed">
              Your profile and listings will be hidden from discovery and no new orders or custom
              requirements will be assigned. All existing orders, conversations, payments, and
              history remain preserved, and you can reactivate anytime by signing in again.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">
              Reason (optional)
            </label>
            <input
              type="text"
              value={deactReason}
              onChange={(e) => setDeactReason(e.target.value)}
              placeholder="e.g. Taking a seasonal break"
              className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">
              Current Password *
            </label>
            <input
              type="password"
              value={deactPassword}
              onChange={(e) => setDeactPassword(e.target.value)}
              placeholder="Confirm your password"
              className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-amber"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-ink-soft cursor-pointer">
          <input
            type="checkbox"
            checked={deactConfirm}
            onChange={(e) => setDeactConfirm(e.target.checked)}
            className="rounded border-border"
          />
          I confirm I want to temporarily deactivate my CraftConnect account.
        </label>

        <button
          type="submit"
          disabled={deactivating}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-amber-dark text-white text-xs font-semibold hover:bg-amber-800 transition disabled:opacity-50"
        >
          {deactivating ? <Loader2 size={14} className="animate-spin" /> : <PauseCircle size={14} />}
          Deactivate Account
        </button>
      </form>

      {/* PERMANENT DELETE ACCOUNT */}
      <form
        onSubmit={handlePermanentDelete}
        className="bg-white border border-rose/30 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose/10 text-rose flex items-center justify-center shrink-0">
            <AlertTriangle size={20} />
          </div>
          <div>
            <h3 className="font-display text-xl text-rose">Delete Account Permanently</h3>
            <p className="text-xs text-ink-soft mt-1 leading-relaxed">
              This action permanently disables your login and anonymizes your public profile, contact
              details, and open listings. Active in-progress orders and unresolved disputes must be
              settled first. Per financial &amp; legal retention policies, historical invoices, orders,
              and payment ledger records are retained safely in anonymized form.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">
              Current Password *
            </label>
            <input
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter password to verify identity"
              className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-rose"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink mb-1.5">
              Type &quot;DELETE&quot; to confirm *
            </label>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full rounded-xl border border-border bg-cream px-3.5 py-2.5 text-sm outline-none focus:border-rose"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={deleting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-rose text-white text-xs font-semibold hover:bg-rose/90 transition disabled:opacity-50"
        >
          {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
          Delete Account Permanently
        </button>
      </form>
    </div>
  );
}
