import { useState } from "react";
import { CreditCard, Loader2, ShieldCheck } from "lucide-react";
import {
  createPaymentOrder,
  reportPaymentFailure,
  verifyPayment,
} from "../../services/member4Service";

function loadRazorpayCheckoutScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function RazorpayCheckoutButton({
  orderId,
  amount,
  orderNumber,
  label = "Pay Securely Online",
  className = "",
  onSuccess,
  onError,
}) {
  const [processing, setProcessing] = useState(false);

  const handlePayClick = async () => {
    setProcessing(true);
    try {
      const rpOrder = await createPaymentOrder(orderId);
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        const msg =
          "Could not load Razorpay Checkout SDK. Check your internet connection or ad blocker.";
        if (onError) onError(msg);
        return;
      }

      const options = {
        key: rpOrder.key_id,
        amount: rpOrder.amount_paise,
        currency: rpOrder.currency || "INR",
        name: "CraftConnect Marketplace",
        description: `Payment for Order #${rpOrder.order_number || orderNumber || orderId}`,
        order_id: rpOrder.gateway_order_id,
        prefill: rpOrder.prefill || {},
        theme: { color: "#C87D32" },
        modal: {
          ondismiss: async () => {
            try {
              await reportPaymentFailure({
                razorpay_order_id: rpOrder.gateway_order_id,
                status: "cancelled",
                reason: "Checkout window closed by customer.",
              });
            } catch {}
            if (onError) onError("Payment checkout was cancelled before completion.");
            setProcessing(false);
          },
        },
        handler: async (response) => {
          try {
            const verified = await verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (onSuccess) onSuccess(verified);
          } catch (err) {
            const msg =
              err?.response?.data?.error || "Server payment verification failed.";
            if (onError) onError(msg);
          } finally {
            setProcessing(false);
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", async (resp) => {
        const reason = resp?.error?.description || "Payment declined at gateway.";
        try {
          await reportPaymentFailure({
            razorpay_order_id: rpOrder.gateway_order_id,
            status: "failed",
            reason,
          });
        } catch {}
        if (onError) onError(reason);
        setProcessing(false);
      });
      rzp.open();
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        "Could not initiate payment. Please check gateway configuration.";
      if (onError) onError(msg);
      setProcessing(false);
    }
  };

  return (
    <button
      type="button"
      disabled={processing}
      onClick={handlePayClick}
      className={
        className ||
        "inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-forest text-white text-xs font-semibold hover:bg-forest/90 transition disabled:opacity-50"
      }
    >
      {processing ? <Loader2 size={14} className="animate-spin" /> : <CreditCard size={14} />}
      <span>
        {processing
          ? "Opening Razorpay..."
          : amount
          ? `${label} (₹${Number(amount).toLocaleString("en-IN")})`
          : label}
      </span>
      <ShieldCheck size={13} className="opacity-80" />
    </button>
  );
}
