import { useState } from "react";
import { Send, Sparkles, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

import FileUpload from "./FileUpload";
import BudgetInput from "./BudgetInput";

const CATEGORIES = [
  "Resin Art",
  "Woodwork",
  "Pottery & Ceramics",
  "Jewelry",
  "Textiles & Fiber Art",
  "Wall Art & Prints",
  "Home Decor",
  "Candles & Bath",
  "Leather Goods",
  "Metal & Brass Craft",
];

export default function RequirementForm({
  onSubmitSuccess,
  onCancel,
  initialData = null,
}) {
  const defaultDeadline = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split("T")[0];

  const [formData, setFormData] = useState({
    category: initialData?.category || "Resin Art",
    title: initialData?.title || "",
    description: initialData?.description || "",
    budget: initialData?.budget || 1500,
    quantity: initialData?.quantity || 1,
    requiredDate: initialData?.requiredDate || defaultDeadline,
    deliveryLocation: initialData?.deliveryLocation || "",
    images: initialData?.images || [],
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    if (errorMsg) setErrorMsg("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!formData.category) {
      setErrorMsg("Please select a product category.");
      return;
    }
    if (!formData.title.trim()) {
      setErrorMsg("Please enter a requirement title.");
      return;
    }
    if (!formData.description.trim()) {
      setErrorMsg("Please provide a description of your custom craft requirement.");
      return;
    }
    if (!formData.budget || Number(formData.budget) <= 0) {
      setErrorMsg("Please enter a valid budget amount.");
      return;
    }
    if (!formData.quantity || Number(formData.quantity) < 1) {
      setErrorMsg("Quantity must be at least 1.");
      return;
    }
    if (!formData.deliveryLocation.trim()) {
      setErrorMsg("Please enter your delivery location or city.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (onSubmitSuccess) {
        await onSubmitSuccess({
          ...formData,
          title: formData.title.trim(),
          description: formData.description.trim(),
          budget: Number(formData.budget),
          quantity: Number(formData.quantity),
          deliveryLocation: formData.deliveryLocation.trim(),
        });
      }
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.error ||
          err?.response?.data?.detail ||
          err?.message ||
          "Failed to submit requirement. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-border rounded-3xl p-6 sm:p-10 shadow-sm relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-amber via-amber-dark to-forest" />

      <div className="pb-6 border-b border-border">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber/10 border border-amber/20 text-amber-dark text-xs font-semibold uppercase tracking-wider mb-2">
          <Sparkles size={12} />
          Custom Craft Requirement
        </div>
        <h2 className="font-display text-2xl sm:text-3xl text-ink font-semibold">
          Create Custom Requirement
        </h2>
        <p className="text-sm text-ink-soft mt-1">
          Describe what you need and verified creators will submit tailored quotations.
        </p>
      </div>

      {errorMsg && (
        <div className="mt-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Requirement Title */}
          <div>
            <label
              htmlFor="requirement-title"
              className="block text-sm font-medium text-ink mb-2"
            >
              Requirement Title <span className="text-amber-dark">*</span>
            </label>
            <input
              id="requirement-title"
              type="text"
              name="title"
              required
              value={formData.title}
              onChange={handleChange}
              placeholder="e.g. Custom Resin Name Plate"
              className="w-full px-4 py-3 rounded-xl border border-border bg-white text-ink text-sm placeholder:text-ink-muted focus:border-amber focus:ring-2 focus:ring-amber/15 outline-none shadow-2xs"
            />
          </div>

          {/* Product Category */}
          <div>
            <label
              htmlFor="product-category"
              className="block text-sm font-medium text-ink mb-2"
            >
              Product Category <span className="text-amber-dark">*</span>
            </label>
            <select
              id="product-category"
              name="category"
              value={formData.category}
              onChange={handleChange}
              required
              className="w-full px-4 py-3 rounded-xl border border-border bg-white text-ink text-sm outline-none focus:border-amber focus:ring-2 focus:ring-amber/15 shadow-2xs cursor-pointer"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Description */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="custom-description"
              className="block text-sm font-medium text-ink"
            >
              Description <span className="text-amber-dark">*</span>
            </label>
            <span className="text-xs text-ink-muted">
              {formData.description.length} characters
            </span>
          </div>
          <textarea
            id="custom-description"
            name="description"
            rows="4"
            required
            value={formData.description}
            onChange={handleChange}
            placeholder="Describe dimensions, colors, materials, personalization text, or finish preferences..."
            className="w-full p-4 rounded-xl border border-border bg-white text-ink text-sm placeholder:text-ink-muted focus:border-amber focus:ring-2 focus:ring-amber/15 outline-none shadow-2xs resize-y"
          />
        </div>

        {/* Reference Images */}
        <FileUpload
          images={formData.images}
          onChange={(newImages) =>
            setFormData((prev) => ({ ...prev, images: newImages }))
          }
          folder="requirements"
          label="Reference Images"
          hint="Upload sketches, inspiration, or reference photos"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5 pt-2">
          {/* Budget */}
          <div>
            <BudgetInput
              value={formData.budget}
              onChange={(val) =>
                setFormData((prev) => ({
                  ...prev,
                  budget: val,
                }))
              }
              category={formData.category}
              label="Budget (₹)"
            />
          </div>

          {/* Quantity */}
          <div>
            <label
              htmlFor="req-quantity"
              className="block text-sm font-medium text-ink mb-2"
            >
              Quantity <span className="text-amber-dark">*</span>
            </label>
            <input
              id="req-quantity"
              type="number"
              name="quantity"
              min="1"
              required
              value={formData.quantity}
              onChange={handleChange}
              className="w-full px-4 py-3 rounded-xl border border-border bg-white text-ink text-sm focus:border-amber focus:ring-2 focus:ring-amber/15 outline-none shadow-2xs"
            />
          </div>

          {/* Required Date */}
          <div>
            <label
              htmlFor="required-date"
              className="block text-sm font-medium text-ink mb-2"
            >
              Required By <span className="text-amber-dark">*</span>
            </label>
            <input
              id="required-date"
              type="date"
              name="requiredDate"
              required
              min={new Date().toISOString().split("T")[0]}
              value={formData.requiredDate}
              onChange={handleChange}
              className="w-full px-4 py-3 rounded-xl border border-border bg-white text-ink text-sm focus:border-amber focus:ring-2 focus:ring-amber/15 outline-none shadow-2xs"
            />
          </div>

          {/* Delivery Location */}
          <div>
            <label
              htmlFor="delivery-location"
              className="block text-sm font-medium text-ink mb-2"
            >
              Delivery City <span className="text-amber-dark">*</span>
            </label>
            <input
              id="delivery-location"
              type="text"
              name="deliveryLocation"
              required
              value={formData.deliveryLocation}
              onChange={handleChange}
              placeholder="e.g. Hyderabad, India"
              className="w-full px-4 py-3 rounded-xl border border-border bg-white text-ink text-sm placeholder:text-ink-muted focus:border-amber focus:ring-2 focus:ring-amber/15 outline-none shadow-2xs"
            />
          </div>
        </div>

        <div className="pt-6 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-ink-soft">
            <CheckCircle2 size={16} className="text-forest" />
            <span>You only commit once you review and accept a creator's quotation.</span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 sm:flex-none px-6 py-3.5 rounded-full border border-border bg-white text-ink text-sm font-medium hover:bg-cream transition-colors"
              >
                Cancel
              </button>
            )}

            <button
              id="submit-requirement-btn"
              type="submit"
              disabled={isSubmitting}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-full bg-ink text-cream text-sm font-medium hover:bg-amber-dark shadow-md transition-all disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Publishing...
                </>
              ) : (
                <>
                  <Send size={16} />
                  Submit Requirement
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
