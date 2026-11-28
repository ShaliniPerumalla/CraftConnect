import { useState } from "react";
import { Upload, X, Loader2, AlertCircle } from "lucide-react";
import {
  MAX_IMAGE_UPLOAD_MB,
  uploadMarketplaceImage,
} from "../../services/marketplaceService";

export default function FileUpload({
  images = [],
  onChange,
  maxFiles = 5,
  folder = "requirements",
  label = "Upload Reference Images",
  hint = `Upload sketches, inspiration, or reference photos (JPG, PNG, WEBP, GIF up to ${MAX_IMAGE_UPLOAD_MB}MB each)`,
}) {
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.length) {
      handleFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInput = (e) => {
    if (e.target.files?.length) {
      handleFiles(Array.from(e.target.files));
      e.target.value = "";
    }
  };

  const handleFiles = async (files) => {
    setErrorMsg("");
    const remainingSlots = maxFiles - images.length;
    if (remainingSlots <= 0) {
      setErrorMsg(`Maximum ${maxFiles} images allowed.`);
      return;
    }

    const toUpload = files.slice(0, remainingSlots);
    setUploading(true);
    setProgress(0);

    const uploadedUrls = [];
    try {
      for (let i = 0; i < toUpload.length; i++) {
        const res = await uploadMarketplaceImage(toUpload[i], {
          folder,
          onProgress: (pct) => {
            const overall = Math.round(((i + pct / 100) / toUpload.length) * 100);
            setProgress(overall);
          },
        });
        if (res?.url) {
          uploadedUrls.push(res.url);
        }
      }
      if (uploadedUrls.length > 0) {
        onChange([...images, ...uploadedUrls].slice(0, maxFiles));
      }
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.error || err?.message || "Failed to upload image."
      );
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const removeImage = (indexToRemove) => {
    onChange(images.filter((_, idx) => idx !== indexToRemove));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="block text-sm font-medium text-ink">{label}</label>
        <span className="text-xs text-ink-muted">
          {images.length}/{maxFiles}
        </span>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle size={14} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        className={`relative border-2 border-dashed rounded-2xl p-6 text-center transition-all cursor-pointer ${
          dragActive
            ? "border-amber bg-amber/5 scale-[1.005]"
            : "border-border hover:border-amber/60 bg-cream/30 hover:bg-cream/60"
        }`}
      >
        <input
          id="custom-file-upload"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleFileInput}
          disabled={uploading}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />

        <div className="flex flex-col items-center justify-center pointer-events-none">
          <div className="w-12 h-12 rounded-2xl bg-white border border-border shadow-xs flex items-center justify-center text-amber-dark mb-3">
            {uploading ? (
              <Loader2 size={20} className="animate-spin" />
            ) : (
              <Upload size={20} />
            )}
          </div>

          <p className="text-sm font-medium text-ink">
            {uploading ? (
              `Uploading... ${progress}%`
            ) : (
              <>
                <span className="text-amber-dark underline font-semibold">
                  Click to upload
                </span>{" "}
                or drag and drop images here
              </>
            )}
          </p>
          <p className="text-xs text-ink-soft mt-1">{hint}</p>

          {uploading && (
            <div className="w-48 h-1.5 bg-border rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-amber-dark transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          {images.map((imgUrl, index) => (
            <div
              key={`${imgUrl}-${index}`}
              className="relative group rounded-xl overflow-hidden border border-border bg-white aspect-square shadow-xs"
            >
              <img
                src={imgUrl}
                alt={`Reference ${index + 1}`}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeImage(index);
                }}
                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-white text-ink flex items-center justify-center shadow-md hover:bg-rose hover:text-white transition-colors"
                title="Remove image"
              >
                <X size={14} />
              </button>
              <span className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-black/60 text-white text-[10px] font-medium backdrop-blur-xs">
                Photo {index + 1}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
