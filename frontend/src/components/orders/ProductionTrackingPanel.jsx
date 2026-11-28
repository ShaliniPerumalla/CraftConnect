import { useEffect, useState } from "react";
import {
  Calendar,
  Camera,
  CheckCircle2,
  Clock3,
  Loader2,
  Package,
  Truck,
  X,
} from "lucide-react";
import {
  createProductionUpdate,
  fetchProductionUpdates,
} from "../../services/member4Service";
import { uploadMarketplaceImage } from "../../services/marketplaceService";

export const PRODUCTION_STAGES = [
  { key: "order_confirmed", label: "Order Confirmed" },
  { key: "materials_purchased", label: "Materials Purchased" },
  { key: "production_started", label: "Production Started" },
  { key: "production_in_progress", label: "Production in Progress" },
  { key: "almost_completed", label: "Craft Almost Completed" },
  { key: "quality_checking", label: "Quality Checking" },
  { key: "craft_completed", label: "Craft Completed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

export function getProductionStageIndex(stageKey) {
  const idx = PRODUCTION_STAGES.findIndex((s) => s.key === stageKey);
  return idx >= 0 ? idx : 0;
}

export default function ProductionTrackingPanel({
  orderId,
  initialOrder = null,
  mode = "customer", // 'customer' | 'creator'
  onOrderUpdated,
}) {
  const [trackingData, setTrackingData] = useState({
    current_stage: initialOrder?.production_stage || "order_confirmed",
    estimated_completion_date: initialOrder?.estimated_completion_date || "",
    expected_dispatch_date: initialOrder?.expected_dispatch_date || "",
    courier_name: initialOrder?.courier_name || "",
    tracking_number: initialOrder?.tracking_number || "",
    updates: initialOrder?.production_updates || [],
  });
  const [loading, setLoading] = useState(false);

  // Creator update form state
  const [stage, setStage] = useState(initialOrder?.production_stage || "materials_purchased");
  const [description, setDescription] = useState("");
  const [estCompletion, setEstCompletion] = useState(
    initialOrder?.estimated_completion_date || ""
  );
  const [expDispatch, setExpDispatch] = useState(
    initialOrder?.expected_dispatch_date || ""
  );
  const [courierName, setCourierName] = useState(initialOrder?.courier_name || "");
  const [trackingNumber, setTrackingNumber] = useState(
    initialOrder?.tracking_number || ""
  );
  const [progressImages, setProgressImages] = useState([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  useEffect(() => {
    if (!orderId) return;
    setLoading(true);
    fetchProductionUpdates(orderId)
      .then((res) => {
        setTrackingData({
          current_stage: res.current_stage || "order_confirmed",
          estimated_completion_date: res.estimated_completion_date || "",
          expected_dispatch_date: res.expected_dispatch_date || "",
          courier_name: res.courier_name || "",
          tracking_number: res.tracking_number || "",
          updates: Array.isArray(res.updates) ? res.updates : [],
        });
        const curIdx = getProductionStageIndex(res.current_stage);
        const nextStage = PRODUCTION_STAGES[Math.min(curIdx + 1, PRODUCTION_STAGES.length - 1)]?.key;
        if (nextStage) setStage(nextStage);
        if (res.estimated_completion_date) setEstCompletion(res.estimated_completion_date);
        if (res.expected_dispatch_date) setExpDispatch(res.expected_dispatch_date);
        if (res.courier_name) setCourierName(res.courier_name);
        if (res.tracking_number) setTrackingNumber(res.tracking_number);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [orderId]);

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setUploadingPhoto(true);
    setUploadPct(0);
    setFeedback({ type: "", text: "" });
    try {
      const urls = [];
      for (const file of files) {
        const res = await uploadMarketplaceImage(file, {
          folder: "production_progress",
          onProgress: (pct) => setUploadPct(pct),
        });
        if (res?.url) urls.push(res.url);
      }
      setProgressImages((prev) => [...prev, ...urls]);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.response?.data?.error || err?.message || "Photo upload failed.",
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCreatorSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: "", text: "" });
    setSubmitting(true);
    try {
      const res = await createProductionUpdate(orderId, {
        stage,
        description,
        progress_images: progressImages,
        estimated_completion_date: estCompletion || null,
        expected_dispatch_date: expDispatch || null,
        courier_name: courierName,
        tracking_number: trackingNumber,
      });

      const updatedOrder = res.order;
      setTrackingData((prev) => ({
        current_stage: updatedOrder?.production_stage || stage,
        estimated_completion_date: updatedOrder?.estimated_completion_date || estCompletion,
        expected_dispatch_date: updatedOrder?.expected_dispatch_date || expDispatch,
        courier_name: updatedOrder?.courier_name || courierName,
        tracking_number: updatedOrder?.tracking_number || trackingNumber,
        updates: updatedOrder?.production_updates || [...prev.updates, res.update],
      }));
      setDescription("");
      setProgressImages([]);
      setFeedback({ type: "success", text: "Production progress saved & customer notified." });
      if (onOrderUpdated && updatedOrder) onOrderUpdated(updatedOrder);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err?.response?.data?.error || "Failed to update production progress.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const currentIdx = getProductionStageIndex(trackingData.current_stage);

  return (
    <div className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-forest font-semibold">
            11-Stage Craft Production Tracker
          </p>
          <h3 className="font-display text-2xl text-ink mt-1">
            {PRODUCTION_STAGES[currentIdx]?.label || "Order Confirmed"}
          </h3>
        </div>

        <div className="flex flex-wrap gap-3 text-xs">
          {trackingData.estimated_completion_date && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream border border-border text-ink-soft">
              <Calendar size={13} className="text-amber-dark" />
              Est. Completion: <strong className="text-ink">{trackingData.estimated_completion_date}</strong>
            </span>
          )}
          {trackingData.expected_dispatch_date && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream border border-border text-ink-soft">
              <Truck size={13} className="text-forest" />
              Est. Dispatch: <strong className="text-ink">{trackingData.expected_dispatch_date}</strong>
            </span>
          )}
        </div>
      </div>

      {/* 11-STAGE VISUAL TIMELINE */}
      {loading ? (
        <div className="py-6 text-center text-xs text-ink-soft">
          Loading production milestones...
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {PRODUCTION_STAGES.map((st, idx) => {
            const done = idx < currentIdx || (idx === currentIdx && st.key === "delivered");
            const active = idx === currentIdx && st.key !== "delivered";
            return (
              <div
                key={st.key}
                className={`rounded-2xl border px-3 py-2.5 text-xs transition ${
                  done
                    ? "bg-forest/10 border-forest/30 text-forest font-semibold"
                    : active
                    ? "bg-amber/15 border-amber text-amber-dark font-semibold"
                    : "bg-cream/40 border-border text-ink-soft"
                }`}
              >
                <div className="flex items-center gap-2">
                  {done ? (
                    <CheckCircle2 size={14} className="shrink-0" />
                  ) : active ? (
                    <Clock3 size={14} className="shrink-0" />
                  ) : (
                    <span className="w-3.5 h-3.5 rounded-full border border-border-dark inline-flex items-center justify-center text-[9px] shrink-0">
                      {idx + 1}
                    </span>
                  )}
                  <span className="truncate">{st.label}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SHIPPING DETAILS BANNER */}
      {(trackingData.courier_name || trackingData.tracking_number) && (
        <div className="rounded-2xl bg-cream border border-border p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <Truck size={18} className="text-forest" />
            <div>
              <p className="text-ink-soft">Shipping &amp; Tracking</p>
              <p className="font-semibold text-ink">
                {trackingData.courier_name || "Courier"}
                {trackingData.tracking_number ? ` · Tracking #${trackingData.tracking_number}` : ""}
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-forest/10 text-forest font-semibold">
            {PRODUCTION_STAGES[currentIdx]?.label}
          </span>
        </div>
      )}

      {/* CREATOR UPDATE FORM */}
      {mode === "creator" && (
        <form
          onSubmit={handleCreatorSubmit}
          className="rounded-2xl bg-cream/60 border border-border p-5 space-y-4"
        >
          <h4 className="font-display text-lg text-ink">Post Production Update</h4>

          {feedback.text && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.type === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-700"
                  : "bg-green-50 border-green-200 text-green-700"
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-ink mb-1">Stage *</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-xs outline-none focus:border-amber"
              >
                {PRODUCTION_STAGES.map((st, idx) => (
                  <option key={st.key} value={st.key}>
                    {idx + 1}. {st.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">
                Est. Completion Date
              </label>
              <input
                type="date"
                value={estCompletion}
                onChange={(e) => setEstCompletion(e.target.value)}
                className="w-full rounded-xl border border-border bg-white px-3 py-2 text-xs outline-none focus:border-amber"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">
                Expected Dispatch Date
              </label>
              <input
                type="date"
                value={expDispatch}
                onChange={(e) => setExpDispatch(e.target.value)}
                className="w-full rounded-xl border border-border bg-white px-3 py-2 text-xs outline-none focus:border-amber"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-ink mb-1">
                Courier Partner (if packed/shipped)
              </label>
              <input
                type="text"
                value={courierName}
                onChange={(e) => setCourierName(e.target.value)}
                placeholder="e.g. BlueDart, Delhivery, DTDC"
                className="w-full rounded-xl border border-border bg-white px-3 py-2 text-xs outline-none focus:border-amber"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink mb-1">
                Tracking Number
              </label>
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Tracking / AWB Number"
                className="w-full rounded-xl border border-border bg-white px-3 py-2 text-xs outline-none focus:border-amber"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink mb-1">
              Progress Notes for Customer
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share craftsmanship details, carving/glazing progress, or dispatch info..."
              className="w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-xs outline-none focus:border-amber resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border bg-white text-xs font-medium text-ink cursor-pointer hover:border-amber transition">
              {uploadingPhoto ? (
                <Loader2 size={14} className="animate-spin text-amber-dark" />
              ) : (
                <Camera size={14} className="text-amber-dark" />
              )}
              {uploadingPhoto ? `Uploading ${uploadPct}%` : "Upload Progress Photos"}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handlePhotoUpload}
                disabled={uploadingPhoto}
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={submitting || uploadingPhoto}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-cream text-xs font-semibold hover:bg-amber-dark transition disabled:opacity-50"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Package size={14} />}
              Save Progress Update
            </button>
          </div>

          {progressImages.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {progressImages.map((url, idx) => (
                <div key={idx} className="relative w-16 h-16 rounded-xl overflow-hidden border border-border">
                  <img src={url} alt="Progress" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() =>
                      setProgressImages((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>
      )}

      {/* PROGRESS UPDATES FEED WITH PHOTOS */}
      <div className="border-t border-border pt-5 space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">
          Production Logs &amp; Workshop Photos ({trackingData.updates.length})
        </p>

        {trackingData.updates.length === 0 ? (
          <p className="text-xs text-ink-soft bg-cream/50 rounded-2xl p-4">
            No detailed production milestone photos posted yet. Updates appear here as the creator works on your craft.
          </p>
        ) : (
          <div className="space-y-3">
            {[...trackingData.updates].reverse().map((upd) => (
              <div
                key={upd.id}
                className="rounded-2xl border border-border bg-cream/30 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-forest">
                    {upd.stage_label || upd.stage}
                  </span>
                  <span className="text-[11px] text-ink-muted">
                    {new Date(upd.created_at).toLocaleString("en-IN")}
                  </span>
                </div>
                {upd.description && (
                  <p className="text-xs text-ink-soft leading-relaxed">{upd.description}</p>
                )}
                {Array.isArray(upd.progress_images) && upd.progress_images.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {upd.progress_images.map((imgUrl, idx) => (
                      <a
                        key={idx}
                        href={imgUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-20 h-20 rounded-xl overflow-hidden border border-border block hover:opacity-90"
                      >
                        <img src={imgUrl} alt="Workshop progress" className="w-full h-full object-cover" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
