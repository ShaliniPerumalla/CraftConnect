import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  CreditCard,
  IndianRupee,
  RefreshCcw,
  Wallet,
} from "lucide-react";
import {
  fetchCreatorEarnings,
  fetchCustomerPayments,
  fetchPaymentConfig,
} from "../../services/member4Service";
import { useOrders } from "../../context/OrdersContext";
import RazorpayCheckoutButton from "./RazorpayCheckoutButton";

export default function PaymentsPanel({ role = "customer" }) {
  const { orders = [], refreshOrders } = useOrders() || {};
  const [data, setData] = useState({ summary: {}, transactions: [] });
  const [gatewayConfig, setGatewayConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const loadFinancials = async () => {
    setLoading(true);
    try {
      const [finRes, cfgRes] = await Promise.allSettled([
        role === "creator" ? fetchCreatorEarnings() : fetchCustomerPayments(),
        fetchPaymentConfig(),
      ]);
      if (finRes.status === "fulfilled" && finRes.value) {
        setData(finRes.value);
      }
      if (cfgRes.status === "fulfilled" && cfgRes.value) {
        setGatewayConfig(cfgRes.value);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFinancials();
  }, [role]);

  const summary = data.summary || {};
  const transactions = Array.isArray(data.transactions) ? data.transactions : [];

  const pendingPayOrders =
    role === "customer"
      ? (orders || []).filter(
          (o) =>
            String(o.paymentStatus || o.payment_status || "").toLowerCase() === "pending" &&
            String(o.rawStatus || o.status || "").toLowerCase() !== "cancelled"
        )
      : [];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-forest font-semibold">
            {role === "creator" ? "Creator Financials" : "Payment Records"}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl mt-1">
            {role === "creator" ? "Payments & Earnings" : "My Payments & Receipts"}
          </h2>
          <p className="text-sm text-ink-soft mt-1">
            {role === "creator"
              ? "Verified earnings, platform fees, available payout balance, and customer settlements."
              : "Complete online payments via UPI, cards, or net banking and track payment receipts."}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-border bg-cream text-xs">
          <span
            className={`w-2 h-2 rounded-full ${
              gatewayConfig?.configured ? "bg-forest" : "bg-amber-dark"
            }`}
          />
          <span>
            {gatewayConfig?.configured
              ? "Razorpay Gateway Active"
              : "Gateway Credentials Pending (.env)"}
          </span>
        </div>
      </div>

      {feedback.text && (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm flex items-center gap-2 ${
            feedback.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-700"
              : "bg-green-50 border-green-200 text-green-700"
          }`}
        >
          {feedback.type === "error" ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SUMMARY CARDS */}
      {role === "creator" ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Total Net Earnings"
            value={`₹${Number(summary.total_earnings || 0).toLocaleString("en-IN")}`}
            icon={IndianRupee}
            tone="bg-forest/10 text-forest"
          />
          <MetricCard
            label="Available Balance"
            value={`₹${Number(summary.available_balance || 0).toLocaleString("en-IN")}`}
            icon={Wallet}
            tone="bg-amber/15 text-amber-dark"
          />
          <MetricCard
            label="Pending Payments"
            value={`₹${Number(summary.pending_payments || 0).toLocaleString("en-IN")}`}
            icon={Clock3}
            tone="bg-blue-50 text-blue-700"
          />
          <MetricCard
            label="Refunded Amount"
            value={`₹${Number(summary.refunded_amount || 0).toLocaleString("en-IN")}`}
            icon={RefreshCcw}
            tone="bg-rose/10 text-rose"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricCard
            label="Total Paid Online"
            value={`₹${Number(summary.total_paid || 0).toLocaleString("en-IN")}`}
            icon={CreditCard}
            tone="bg-forest/10 text-forest"
          />
          <MetricCard
            label="Pending Payments"
            value={`₹${Number(summary.pending_amount || 0).toLocaleString("en-IN")}`}
            icon={Clock3}
            tone="bg-amber/15 text-amber-dark"
          />
          <MetricCard
            label="Refunded Amount"
            value={`₹${Number(summary.refunded_amount || 0).toLocaleString("en-IN")}`}
            icon={RefreshCcw}
            tone="bg-rose/10 text-rose"
          />
        </div>
      )}

      {/* PENDING ONLINE PAYMENTS FOR CUSTOMER */}
      {role === "customer" && pendingPayOrders.length > 0 && (
        <div className="bg-white border border-amber/40 rounded-3xl p-6 shadow-sm space-y-4">
          <h3 className="font-display text-xl text-ink">
            Orders Awaiting Online Payment ({pendingPayOrders.length})
          </h3>
          <div className="space-y-3">
            {pendingPayOrders.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-border bg-cream/40 p-4"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">
                    Order #{ord.orderNumber || ord.id} — {ord.craftName}
                  </p>
                  <p className="text-xs text-ink-soft mt-0.5">
                    Creator: {ord.creator} · Amount: ₹{Number(ord.total || ord.total_amount || 0).toLocaleString("en-IN")}
                  </p>
                </div>
                <RazorpayCheckoutButton
                  orderId={ord.backendId || ord.id}
                  orderNumber={ord.orderNumber || ord.id}
                  amount={ord.total || ord.total_amount}
                  onSuccess={() => {
                    setFeedback({
                      type: "success",
                      text: `Payment verified for Order #${ord.orderNumber || ord.id}.`,
                    });
                    loadFinancials();
                    if (refreshOrders) refreshOrders();
                  }}
                  onError={(msg) => setFeedback({ type: "error", text: msg })}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TRANSACTIONS TABLE */}
      <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm">
        <h3 className="font-display text-xl text-ink mb-4">Transaction History</h3>
        {loading ? (
          <p className="text-xs text-ink-soft py-6 text-center">Loading transactions...</p>
        ) : transactions.length === 0 ? (
          <div className="rounded-2xl bg-cream/60 border border-border p-8 text-center">
            <CreditCard size={28} className="mx-auto text-ink-muted mb-2" />
            <p className="text-sm text-ink-soft">No verified payment transactions recorded yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-ink-soft uppercase tracking-wider">
                  <th className="py-3 px-2.5">Ref ID</th>
                  <th className="py-3 px-2.5">Order</th>
                  <th className="py-3 px-2.5">
                    {role === "creator" ? "Customer" : "Creator"}
                  </th>
                  <th className="py-3 px-2.5">Method</th>
                  <th className="py-3 px-2.5">Amount</th>
                  {role === "creator" && <th className="py-3 px-2.5">Net Payout</th>}
                  <th className="py-3 px-2.5">Status</th>
                  <th className="py-3 px-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {transactions.map((txn) => (
                  <tr key={txn.id} className="hover:bg-cream/30">
                    <td className="py-3 px-2.5 font-mono font-semibold text-ink">
                      {txn.transaction_id}
                    </td>
                    <td className="py-3 px-2.5">
                      <Link
                        to={`/orders/${txn.order}`}
                        className="text-amber-dark font-medium hover:underline"
                      >
                        #{txn.order_number || txn.order}
                      </Link>
                    </td>
                    <td className="py-3 px-2.5 text-ink-soft">
                      {role === "creator" ? txn.customer_name : txn.creator_name}
                    </td>
                    <td className="py-3 px-2.5 uppercase text-ink-soft">
                      {txn.payment_method || "razorpay"}
                    </td>
                    <td className="py-3 px-2.5 font-semibold text-ink">
                      ₹{Number(txn.amount).toLocaleString("en-IN")}
                    </td>
                    {role === "creator" && (
                      <td className="py-3 px-2.5 font-semibold text-forest">
                        ₹{Number(txn.creator_payout_amount || 0).toLocaleString("en-IN")}
                      </td>
                    )}
                    <td className="py-3 px-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                          txn.status === "captured"
                            ? "bg-green-50 text-green-700"
                            : txn.status === "refunded"
                            ? "bg-purple-50 text-purple-700"
                            : txn.status === "failed" || txn.status === "cancelled"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-amber/15 text-amber-dark"
                        }`}
                      >
                        {txn.status === "captured" ? "Completed" : txn.status}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 text-ink-muted whitespace-nowrap">
                      {new Date(txn.created_at).toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({ label, value, icon: Icon, tone }) {
  return (
    <div className="bg-white border border-border rounded-2xl p-4 sm:p-5 shadow-sm">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${tone}`}>
        <Icon size={18} />
      </div>
      <p className="font-display text-2xl text-ink mt-4 truncate">{value}</p>
      <p className="text-xs text-ink-soft mt-1">{label}</p>
    </div>
  );
}
