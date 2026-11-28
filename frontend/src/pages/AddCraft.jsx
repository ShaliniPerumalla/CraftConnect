import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  ArrowLeft,
  Plus,
  Image as ImageIcon,
  Check,
  Upload,
  Loader2,
  X,
  AlertCircle,
  Star,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

import { useCrafts } from "../context/CraftsContext";
import {
  deleteMarketplaceImage,
  MAX_IMAGE_UPLOAD_MB,
  uploadMarketplaceImage,
} from "../services/marketplaceService";

export default function AddCraft() {
  const navigate = useNavigate();
  const { addCraft, categories } = useCrafts();

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price: "",
    stock: "10",
    category: categories?.[0]?.id || "woodwork",
    materials: "",
    image: "",
    image_urls: [],
    tag: "New",
  });

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [notification, setNotification] = useState(false);

  async function handleImageFiles(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    setErrorMsg("");
    setUploading(true);
    setUploadProgress(0);

    const newUrls = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const res = await uploadMarketplaceImage(files[i], {
          folder: "products",
          onProgress: (pct) => {
            const overall = Math.round(((i + pct / 100) / files.length) * 100);
            setUploadProgress(overall);
          },
        });
        if (res?.url) {
          newUrls.push(res.url);
        }
      }

      if (newUrls.length > 0) {
        setFormData((prev) => {
          const combined = [...prev.image_urls, ...newUrls];
          return {
            ...prev,
            image: prev.image || combined[0],
            image_urls: combined,
          };
        });
      }
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.error ||
          err?.message ||
          "Image upload failed. Please try again."
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  }

  function handleAddUrlImage() {
    const url = formData.image.trim();
    if (!url) return;
    if (!formData.image_urls.includes(url)) {
      setFormData((prev) => ({
        ...prev,
        image_urls: [...prev.image_urls, url],
      }));
    }
  }

  function handleRemoveImage(idx) {
    const targetUrl = formData.image_urls[idx];
    const remaining = formData.image_urls.filter((_, i) => i !== idx);
    setFormData((prev) => ({
      ...prev,
      image_urls: remaining,
      image: prev.image === targetUrl ? remaining[0] || "" : prev.image,
    }));
    if (targetUrl) {
      deleteMarketplaceImage({ url: targetUrl }).catch(() => {});
    }
  }

  function handleSetPrimary(url) {
    const reordered = [url, ...formData.image_urls.filter((u) => u !== url)];
    setFormData((prev) => ({
      ...prev,
      image: url,
      image_urls: reordered,
    }));
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
    if (errorMsg) setErrorMsg("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMsg("");

    if (!formData.name.trim()) {
      setErrorMsg("Product name is required.");
      return;
    }
    if (!formData.price || Number(formData.price) <= 0) {
      setErrorMsg("Please enter a valid price greater than 0.");
      return;
    }
    if (formData.stock === "" || Number(formData.stock) < 0) {
      setErrorMsg("Stock quantity cannot be negative.");
      return;
    }

    const gallery = formData.image_urls.length
      ? formData.image_urls
      : formData.image.trim()
      ? [formData.image.trim()]
      : [];

    if (gallery.length === 0) {
      setErrorMsg("Please upload at least one product image.");
      return;
    }

    setSubmitting(true);
    try {
      await addCraft({
        name: formData.name.trim(),
        description: formData.description.trim(),
        price: Number(formData.price),
        stock: Number(formData.stock),
        category: formData.category,
        materials: formData.materials.trim() || "Hand-selected quality materials",
        image: gallery[0],
        image_urls: gallery,
        tag: formData.tag || "New",
      });

      setNotification(true);
      setTimeout(() => {
        navigate("/creator/my-crafts");
      }, 900);
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.error ||
          err?.response?.data?.detail ||
          err?.message ||
          "Could not publish craft to marketplace."
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-cream font-body text-ink">
      <Navbar />

      <main>
        <section className="border-b border-border">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <Link
              to="/creator/my-crafts"
              className="inline-flex items-center gap-2 text-sm text-ink-soft hover:text-amber-dark"
            >
              <ArrowLeft size={16} />
              Back to My Crafts
            </Link>

            <p className="text-xs uppercase tracking-[0.18em] text-amber-dark font-semibold mt-7">
              Creator Studio
            </p>
            <h1 className="font-display text-4xl sm:text-5xl mt-2">
              Add New Craft
            </h1>
            <p className="text-sm text-ink-soft mt-2">
              Publish your handmade product permanently to the CraftConnect marketplace.
            </p>
          </div>
        </section>

        <section className="py-10">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <form
              onSubmit={handleSubmit}
              className="bg-white border border-border rounded-3xl p-6 sm:p-8 shadow-sm"
            >
              {errorMsg && (
                <div className="mb-6 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-6">
                {/* NAME */}
                <div className="sm:col-span-2">
                  <label className="text-sm font-semibold">Product Name *</label>
                  <input
                    type="text"
                    name="name"
                    required
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Handcrafted Wooden Bowl"
                    className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/40 outline-none focus:border-amber"
                  />
                </div>

                {/* DESCRIPTION */}
                <div className="sm:col-span-2">
                  <label className="text-sm font-semibold">Description *</label>
                  <textarea
                    name="description"
                    rows={4}
                    required
                    value={formData.description}
                    onChange={handleChange}
                    placeholder="Describe the craftsmanship, dimensions, finish, and story behind this piece..."
                    className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/40 outline-none focus:border-amber resize-y"
                  />
                </div>

                {/* PRICE */}
                <div>
                  <label className="text-sm font-semibold">Price (₹) *</label>
                  <div className="relative mt-2">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-ink-soft">
                      ₹
                    </span>
                    <input
                      type="number"
                      name="price"
                      min="1"
                      required
                      value={formData.price}
                      onChange={handleChange}
                      placeholder="699"
                      className="w-full pl-8 pr-4 py-3 rounded-xl border border-border bg-cream/40 outline-none focus:border-amber"
                    />
                  </div>
                </div>

                {/* STOCK */}
                <div>
                  <label className="text-sm font-semibold">Available Quantity *</label>
                  <input
                    type="number"
                    name="stock"
                    min="0"
                    required
                    value={formData.stock}
                    onChange={handleChange}
                    className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/40 outline-none focus:border-amber"
                  />
                </div>

                {/* CATEGORY */}
                <div>
                  <label className="text-sm font-semibold">Category</label>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/40 outline-none focus:border-amber"
                  >
                    {categories?.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* TAG */}
                <div>
                  <label className="text-sm font-semibold">Tag</label>
                  <select
                    name="tag"
                    value={formData.tag}
                    onChange={handleChange}
                    className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/40 outline-none focus:border-amber"
                  >
                    <option value="New">New</option>
                    <option value="Bestseller">Bestseller</option>
                    <option value="Limited">Limited</option>
                    <option value="">No tag</option>
                  </select>
                </div>

                {/* MATERIALS */}
                <div className="sm:col-span-2">
                  <label className="text-sm font-semibold">Materials</label>
                  <input
                    type="text"
                    name="materials"
                    value={formData.materials}
                    onChange={handleChange}
                    placeholder="Walnut wood, natural beeswax finish"
                    className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/40 outline-none focus:border-amber"
                  />
                </div>

                {/* MULTIPLE IMAGES */}
                <div className="sm:col-span-2">
                  <label className="text-sm font-semibold">
                    Product Images * (Supports multiple images up to {MAX_IMAGE_UPLOAD_MB}MB each)
                  </label>

                  <div className="mt-2 flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1 flex gap-2">
                      <div className="relative flex-1">
                        <ImageIcon
                          size={17}
                          className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"
                        />
                        <input
                          type="url"
                          name="image"
                          value={formData.image}
                          onChange={handleChange}
                          placeholder="Paste image URL or upload files"
                          className="w-full pl-11 pr-4 py-3 rounded-xl border border-border bg-cream/40 outline-none focus:border-amber text-sm"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleAddUrlImage}
                        className="px-3.5 py-2.5 rounded-xl border border-border text-xs font-medium hover:bg-cream"
                      >
                        Add URL
                      </button>
                    </div>

                    <label className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-border bg-white hover:bg-cream cursor-pointer text-sm font-medium transition-colors shrink-0">
                      {uploading ? (
                        <Loader2 size={16} className="animate-spin text-amber" />
                      ) : (
                        <Upload size={16} className="text-amber-dark" />
                      )}
                      <span>
                        {uploading
                          ? `Uploading ${uploadProgress}%`
                          : "Upload Images"}
                      </span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handleImageFiles}
                        disabled={uploading}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {uploading && (
                    <div className="w-full h-1.5 bg-border rounded-full overflow-hidden mt-3">
                      <div
                        className="h-full bg-amber-dark transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}

                  {formData.image_urls.length > 0 && (
                    <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {formData.image_urls.map((url, idx) => {
                        const isPrimary = idx === 0;
                        return (
                          <div
                            key={`${url}-${idx}`}
                            className="relative group rounded-2xl overflow-hidden border border-border bg-cream aspect-square"
                          >
                            <img
                              src={url}
                              alt={`Product ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              title="Remove image"
                              className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/95 text-rose-600 flex items-center justify-center shadow-sm hover:bg-rose-50"
                            >
                              <X size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetPrimary(url)}
                              className={`absolute bottom-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 ${
                                isPrimary
                                  ? "bg-forest text-white"
                                  : "bg-black/60 text-white hover:bg-ink"
                              }`}
                            >
                              <Star size={10} className={isPrimary ? "fill-white" : ""} />
                              {isPrimary ? "Primary" : "Set Primary"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 mt-8 pt-6 border-t border-border">
                <Link
                  to="/creator/my-crafts"
                  className="flex-1 inline-flex items-center justify-center py-3.5 rounded-full border border-border text-sm font-medium"
                >
                  Cancel
                </Link>

                <button
                  type="submit"
                  disabled={submitting || uploading}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-ink text-cream text-sm font-medium hover:bg-amber-dark disabled:opacity-60 transition-colors"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={17} className="animate-spin" />
                      Publishing...
                    </>
                  ) : (
                    <>
                      <Plus size={17} />
                      Publish Craft
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </section>
      </main>

      <Footer />

      {notification && (
        <div className="fixed bottom-6 right-6 z-[9999] w-[330px] max-w-[calc(100vw-32px)]">
          <div className="bg-white border border-border rounded-2xl shadow-2xl p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-forest/10 flex items-center justify-center">
                <Check size={20} className="text-forest" />
              </div>
              <div>
                <p className="font-semibold text-sm">Craft published!</p>
                <p className="text-xs text-ink-soft mt-1">
                  Now live on the CraftConnect marketplace.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
