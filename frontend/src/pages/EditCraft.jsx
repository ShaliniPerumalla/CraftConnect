import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Save,
  Image as ImageIcon,
  Package,
  Upload,
  Loader2,
  X,
  Star,
  AlertCircle,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

import { useCrafts } from "../context/CraftsContext";
import {
  deleteMarketplaceImage,
  fetchProductById,
  MAX_IMAGE_UPLOAD_MB,
  uploadMarketplaceImage,
} from "../services/marketplaceService";

export default function EditCraft() {
  const { id } = useParams();
  const navigate = useNavigate();

  const { getCraftById, updateCraft, categories } = useCrafts();

  const [craft, setCraft] = useState(() => getCraftById(id) || null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price: "",
    stock: "",
    category: "woodwork",
    tag: "New",
    materials: "",
    image: "",
    image_urls: [],
  });

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const existing = getCraftById(id);
    if (existing) {
      setCraft(existing);
    } else {
      fetchProductById(id)
        .then((data) => {
          if (data) setCraft(data);
        })
        .catch(() => {});
    }
  }, [id, getCraftById]);

  useEffect(() => {
    if (!craft) return;
    const gallery = Array.isArray(craft.images) && craft.images.length > 0
      ? craft.images.map((img) => img.image_url || img).filter(Boolean)
      : craft.image
      ? [craft.image]
      : [];

    setFormData({
      name: craft.name || "",
      description: craft.description || "",
      price: craft.price ?? "",
      stock: craft.stock ?? 10,
      category: craft.category || "woodwork",
      tag: craft.tag || "New",
      materials: craft.materials || "",
      image: craft.image || gallery[0] || "",
      image_urls: gallery,
    });
  }, [craft]);

  function handleChange(event) {
    const { name, value } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
    if (errorMsg) setErrorMsg("");
  }

  async function handleImageFiles(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    setUploading(true);
    setUploadProgress(0);
    setErrorMsg("");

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
        if (res?.url) newUrls.push(res.url);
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
        err?.response?.data?.error || err?.message || "Image upload failed."
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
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

  async function handleSubmit(event) {
    event.preventDefault();
    if (!craft) return;
    setErrorMsg("");
    setSaving(true);

    const gallery = formData.image_urls.length
      ? formData.image_urls
      : formData.image.trim()
      ? [formData.image.trim()]
      : [];

    try {
      await updateCraft(craft.id, {
        ...formData,
        price: Number(formData.price) || 0,
        stock: Math.max(0, Number(formData.stock) || 0),
        image: gallery[0] || formData.image,
        image_urls: gallery,
      });

      navigate("/creator/my-crafts");
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.error ||
          err?.message ||
          "Could not update craft."
      );
    } finally {
      setSaving(false);
    }
  }

  if (!craft) {
    return (
      <div className="min-h-screen bg-cream font-body text-ink">
        <Navbar />
        <main className="max-w-7xl mx-auto px-4 py-20 text-center">
          <Package size={40} className="mx-auto text-ink-soft" />
          <h1 className="font-display text-3xl mt-5">Craft not found</h1>
          <p className="text-sm text-ink-soft mt-2">
            This craft may have been deleted.
          </p>
          <Link
            to="/creator/my-crafts"
            className="inline-flex items-center gap-2 mt-6 px-5 py-3 rounded-full bg-ink text-cream text-sm font-medium"
          >
            <ArrowLeft size={16} />
            Back to My Crafts
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream font-body text-ink">
      <Navbar />

      <main>
        <section className="border-b border-border bg-cream">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <Link
              to="/creator/my-crafts"
              className="inline-flex items-center gap-2 text-sm text-ink-soft hover:text-amber-dark transition-colors"
            >
              <ArrowLeft size={16} />
              Back to My Crafts
            </Link>

            <p className="text-xs uppercase tracking-[0.18em] text-amber-dark font-semibold mt-7">
              Creator Studio
            </p>
            <h1 className="font-display text-4xl sm:text-5xl mt-2">Edit Craft</h1>
            <p className="text-sm text-ink-soft mt-2">
              Update your product information, images, and inventory.
            </p>
          </div>
        </section>

        <section className="py-10">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <form
              onSubmit={handleSubmit}
              className="bg-white border border-border rounded-[28px] p-6 sm:p-8"
            >
              {errorMsg && (
                <div className="mb-6 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-5 pb-7 border-b border-border">
                <div className="w-full sm:w-40 aspect-square rounded-2xl overflow-hidden bg-gray-100">
                  {formData.image ? (
                    <img
                      src={formData.image}
                      alt={formData.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ImageIcon size={30} className="text-ink-soft" />
                    </div>
                  )}
                </div>

                <div className="flex-1">
                  <p className="text-xs uppercase tracking-[0.15em] text-forest font-semibold">
                    {craft.creator || "Creator"}
                  </p>
                  <h2 className="font-display text-2xl mt-2">
                    {formData.name || "Your craft"}
                  </h2>
                  <p className="text-sm text-ink-soft mt-2">
                    Changes will immediately reflect across the customer marketplace.
                  </p>
                </div>
              </div>

              <div className="mt-7">
                <label className="block text-sm font-medium">Craft Name</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                  className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/30 outline-none focus:border-amber transition-colors"
                />
              </div>

              <div className="mt-5">
                <label className="block text-sm font-medium">Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows={4}
                  className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/30 outline-none focus:border-amber transition-colors resize-y"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-5 mt-5">
                <div>
                  <label className="block text-sm font-medium">Price</label>
                  <div className="relative mt-2">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft">
                      ₹
                    </span>
                    <input
                      type="number"
                      name="price"
                      value={formData.price}
                      onChange={handleChange}
                      min="1"
                      required
                      className="w-full pl-9 pr-4 py-3 rounded-xl border border-border bg-cream/30 outline-none focus:border-amber transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium">Stock</label>
                  <input
                    type="number"
                    name="stock"
                    value={formData.stock}
                    onChange={handleChange}
                    min="0"
                    required
                    className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/30 outline-none focus:border-amber transition-colors"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-5 mt-5">
                <div>
                  <label className="block text-sm font-medium">Category</label>
                  <select
                    name="category"
                    value={formData.category}
                    onChange={handleChange}
                    className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/30 outline-none focus:border-amber transition-colors"
                  >
                    {categories?.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium">Tag</label>
                  <select
                    name="tag"
                    value={formData.tag}
                    onChange={handleChange}
                    className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/30 outline-none focus:border-amber transition-colors"
                  >
                    <option value="New">New</option>
                    <option value="Bestseller">Bestseller</option>
                    <option value="Limited">Limited</option>
                    <option value="">No Tag</option>
                  </select>
                </div>
              </div>

              <div className="mt-5">
                <label className="block text-sm font-medium">Materials</label>
                <textarea
                  name="materials"
                  value={formData.materials}
                  onChange={handleChange}
                  rows={2}
                  className="w-full mt-2 px-4 py-3 rounded-xl border border-border bg-cream/30 outline-none focus:border-amber transition-colors resize-none"
                />
              </div>

              <div className="mt-5">
                <label className="block text-sm font-medium">
                  Product Images (Up to {MAX_IMAGE_UPLOAD_MB}MB each)
                </label>

                <div className="mt-2 flex flex-col sm:flex-row gap-3">
                  <input
                    type="url"
                    name="image"
                    value={formData.image}
                    onChange={handleChange}
                    className="w-full px-4 py-3 rounded-xl border border-border bg-cream/30 outline-none focus:border-amber transition-colors text-sm"
                    placeholder="https://... or upload files"
                  />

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

              <div className="flex flex-col sm:flex-row gap-3 mt-8 pt-7 border-t border-border">
                <Link
                  to="/creator/my-crafts"
                  className="flex-1 inline-flex items-center justify-center px-5 py-3.5 rounded-full border border-border text-sm font-medium hover:border-amber transition-colors"
                >
                  Cancel
                </Link>

                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-ink text-cream text-sm font-medium hover:bg-amber-dark disabled:opacity-60 transition-colors"
                >
                  <Save size={17} />
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
