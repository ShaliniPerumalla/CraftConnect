import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CheckCircle, ShoppingBag, ArrowRight, Package } from "lucide-react";
import RazorpayCheckoutButton from "../components/payments/RazorpayCheckoutButton";

export default function OrderSuccess() {
  const location = useLocation();
  const createdOrders = location.state?.orders || [];
  const paymentMethod = location.state?.paymentMethod || "cod";
  const [paidIds, setPaidIds] = useState({});
  const [payError, setPayError] = useState("");

  return (
    <div className="min-h-screen bg-cream flex items-center justify-center px-4">
      <div className="w-full max-w-lg">
        <div className="bg-white border border-border rounded-[32px] p-8 sm:p-12 text-center shadow-sm">
          <div className="w-20 h-20 mx-auto rounded-full bg-green-100 flex items-center justify-center">
            <CheckCircle size={44} className="text-green-600" />
          </div>

          <p className="text-xs uppercase tracking-[0.2em] text-forest font-medium mt-7">
            Order Confirmed
          </p>

          <h1 className="font-display text-4xl sm:text-5xl text-ink mt-3">
            Thank You!
          </h1>

          <p className="text-ink-soft leading-relaxed mt-4">
            Your handmade order has been placed and saved in your order history.
            Thank you for supporting independent creators.
          </p>

          {createdOrders.length > 0 && (
            <div className="mt-7 p-4 rounded-2xl bg-cream space-y-3 text-left">
              <p className="text-xs text-ink-soft text-center">
                {createdOrders.length === 1 ? "Order Number" : "Order Numbers"}
              </p>
              {createdOrders.map((o) => {
                const isOnlinePending =
                  paymentMethod !== "cod" &&
                  String(o.paymentStatus || "Pending").toLowerCase() === "pending" &&
                  !paidIds[o.id];
                return (
                  <div
                    key={o.id || o.orderNumber}
                    className="flex flex-col gap-2 rounded-xl bg-white border border-border p-3 text-sm font-medium text-ink"
                  >
                    <div className="flex items-center justify-between">
                      <span>#{o.orderNumber || o.id}</span>
                      {o.total != null && (
                        <span className="text-forest">
                          ₹{Number(o.total).toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                    {paidIds[o.id] ? (
                      <span className="text-xs font-semibold text-forest">
                        Payment Verified ✓
                      </span>
                    ) : (
                      isOnlinePending && (
                        <RazorpayCheckoutButton
                          orderId={o.id}
                          orderNumber={o.orderNumber}
                          amount={o.total}
                          label="Complete Online Payment"
                          onSuccess={() =>
                            setPaidIds((prev) => ({ ...prev, [o.id]: true }))
                          }
                          onError={(msg) => setPayError(msg)}
                        />
                      )
                    )}
                  </div>
                );
              })}
              {payError && (
                <p className="text-xs text-rose-700 text-center">{payError}</p>
              )}
            </div>
          )}

          <div className="mt-7 space-y-3">
            <Link
              to="/orders"
              className="w-full flex items-center justify-center gap-2 py-4 rounded-xl bg-ink text-white font-medium hover:bg-amber-dark transition-colors"
            >
              <Package size={18} />
              View My Orders
            </Link>

            <Link
              to="/explore"
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-ink font-medium hover:bg-cream transition-colors"
            >
              <ShoppingBag size={18} />
              Continue Shopping
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
