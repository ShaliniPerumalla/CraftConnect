
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  ArrowLeft,
  ArrowRight,
  Heart,
  MapPin,
  Star,
  LayoutDashboard,
  Edit2,
  X,
  PlusCircle,
  Package,
  MessageSquare,
  Upload,
  Trash2,
  Loader2,
  AlertCircle,
} from "lucide-react";

import { useCrafts } from "../context/CraftsContext";
import { useWishlist } from "../context/WishlistContext";
import useAuth from "../hooks/useAuth";
import {
  deleteMarketplaceImage,
  fetchCreatorById,
  fetchCurrentCreatorProfile,
  updateCreatorProfile,
  uploadMarketplaceImage,
} from "../services/marketplaceService";

// Reviews
import RatingSummary from "../components/Reviews/RatingSummary";
import ReviewList from "../components/Reviews/ReviewList";

export default function CreatorProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { creators, crafts, refreshCrafts } = useCrafts();
  const { isLiked, toggleWishlist } = useWishlist();

  const [creatorData, setCreatorData] = useState(() => {
    if (id) {
      return creators?.find((item) => String(item.id) === String(id)) || null;
    }
    return null;
  });

  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [uploadingField, setUploadingField] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [previewUrls, setPreviewUrls] = useState({ avatar: "", cover: "" });
  const [editForm, setEditForm] = useState({
    name: "",
    specialty: "",
    bio: "",
    skills: "",
    location: "",
    avatar: "",
    cover: "",
  });

  useEffect(() => {
    setLoading(true);

    if (id) {
      const existing = creators?.find((item) => String(item.id) === String(id));
      if (existing) {
        setCreatorData(existing);
        setEditForm({
          name: existing.name || "",
          specialty: existing.specialty || "",
          bio: existing.bio || "",
          skills: existing.skills || "",
          location: existing.location || "",
          avatar: existing.avatar || "",
          cover: existing.cover || "",
        });
        setLoading(false);
      } else {
        fetchCreatorById(id)
          .then((data) => {
            setCreatorData(data);
            setEditForm({
              name: data.name || "",
              specialty: data.specialty || "",
              bio: data.bio || "",
              skills: data.skills || "",
              location: data.location || "",
              avatar: data.avatar || "",
              cover: data.cover || "",
            });
          })
          .catch(() => {
            setCreatorData(null);
          })
          .finally(() => {
            setLoading(false);
          });
      }
    } else {
      // Self profile for logged in creator
      fetchCurrentCreatorProfile()
        .then((data) => {
          if (data && data.name) {
            setCreatorData(data);
            setEditForm({
              name: data.name || "",
              specialty: data.specialty || "",
              bio: data.bio || "",
              skills: data.skills || "",
              location: data.location || "",
              avatar: data.avatar || "",
              cover: data.cover || "",
            });
          } else {
            // Fallback to user data if profile not yet completed
            const fallback = {
              name: user?.name || user?.username || "Creator",
              specialty: "Bespoke Handcrafted Artisan",
              bio: "Passionate creator dedicated to handcrafting heirloom quality items.",
              skills: "Woodwork, Joinery, Finishing",
              location: "India",
              avatar: "",
              cover: "",
              rating: 5.0,
              reviews_count: 0,
              user_id: user?.id,
              username: user?.username,
            };
            setCreatorData(fallback);
            setEditForm(fallback);
          }
        })
        .catch(() => {
          if (user) {
            const fallback = {
              name: user.name || user.username || "Creator",
              specialty: "Bespoke Handcrafted Artisan",
              bio: "Passionate creator dedicated to handcrafting heirloom quality items.",
              skills: "Woodwork, Joinery, Finishing",
              location: "India",
              avatar: "",
              cover: "",
              rating: 5.0,
              reviews_count: 0,
              user_id: user.id,
              username: user.username,
            };
            setCreatorData(fallback);
            setEditForm(fallback);
          }
        })
        .finally(() => {
          setLoading(false);
        });
    }
  }, [id, creators, user]);

  const creator = creatorData;

  const isOwner =
    user?.role === "creator" &&
    (!id ||
      user?.id === creator?.user_id ||
      user?.username === creator?.username ||
      String(user?.creator_id || "") === String(creator?.id || ""));

  // Get all crafts belonging to this creator
  const creatorCrafts = (crafts || []).filter(
    (craft) =>
      String(craft.creatorId) === String(creator?.id) ||
      craft.creator === creator?.name
  );

  async function handleProfileImageUpload(field, event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const preview = URL.createObjectURL(file);
    setPreviewUrls((prev) => ({ ...prev, [field]: preview }));
    setUploadingField(field);
    setUploadProgress(0);
    setSaveError("");

    try {
      const uploaded = await uploadMarketplaceImage(file, {
        folder: "profiles",
        onProgress: (pct) => setUploadProgress(pct),
      });
      if (uploaded?.url) {
        const previousUrl = editForm[field];
        setEditForm((prev) => ({ ...prev, [field]: uploaded.url }));
        if (previousUrl && previousUrl !== uploaded.url) {
          deleteMarketplaceImage({ url: previousUrl }).catch(() => {});
        }
      }
    } catch (err) {
      setSaveError(
        err?.response?.data?.error || err?.message || `Failed to upload ${field} image.`
      );
    } finally {
      URL.revokeObjectURL(preview);
      setPreviewUrls((prev) => ({ ...prev, [field]: "" }));
      setUploadingField("");
      setUploadProgress(0);
    }
  }

  function handleRemoveProfileImage(field) {
    const previousUrl = editForm[field];
    setEditForm((prev) => ({ ...prev, [field]: "" }));
    if (previousUrl) {
      deleteMarketplaceImage({ url: previousUrl }).catch(() => {});
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setSaving(true);
    setSaveError("");
    try {
      const updated = await updateCreatorProfile(editForm);
      setCreatorData((prev) => ({ ...prev, ...updated }));
      setIsEditing(false);
      if (refreshUser) await refreshUser();
      if (refreshCrafts) await refreshCrafts();
    } catch (err) {
      setSaveError(
        err?.response?.data?.error || "Could not save creator profile changes."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-cream font-body">

      {/* ========================================
          HEADER
      ======================================== */}

      <header className="bg-white border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 min-h-[72px] flex items-center justify-between gap-4">

          {/* Logo */}

          <Link
            to="/"
            className="font-display text-2xl text-ink shrink-0"
          >
            Craft<span className="text-amber">Connect</span>
          </Link>

          {/* Back button */}

          <Link
            to="/creators"
            className="inline-flex items-center gap-2 text-sm text-ink-soft hover:text-amber-dark transition-colors"
          >
            <ArrowLeft size={15} />

            <span className="hidden sm:inline">
              Back to creators
            </span>

            <span className="sm:hidden">
              Back
            </span>
          </Link>

        </div>
      </header>


      {/* ========================================
          MAIN CONTENT
      ======================================== */}

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">

        {loading ? (
          <div className="py-24 text-center">
            <div className="inline-block animate-spin w-9 h-9 border-4 border-amber border-t-transparent rounded-full mb-3" />
            <p className="text-sm font-medium text-ink-soft">Loading creator profile...</p>
          </div>
        ) : !creator ? (
          <div className="py-24 text-center bg-white rounded-3xl border border-border p-8 shadow-sm">
            <div className="w-16 h-16 rounded-full bg-cream mx-auto flex items-center justify-center text-ink-muted mb-4">
              <Package size={28} />
            </div>
            <h2 className="font-display text-2xl text-ink font-semibold mb-2">Creator Profile Not Found</h2>
            <p className="text-sm text-ink-soft max-w-md mx-auto mb-6">
              The requested creator profile could not be loaded or is not available.
            </p>
            <Link
              to="/creators"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ink text-white text-sm font-medium hover:bg-amber-dark transition-colors"
            >
              Browse All Creators
            </Link>
          </div>
        ) : (
          <>
            {/* ========================================
                CREATOR PROFILE CARD
            ======================================== */}

            <section className="bg-white rounded-[28px] border border-border overflow-hidden shadow-sm">

              {/* Cover image */}

              <div className="relative h-40 sm:h-52 lg:h-60 overflow-hidden bg-cream-dark">

                <img
                  src={creator.cover || "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1600&q=80"}
                  alt=""
                  className="w-full h-full object-cover"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />

              </div>


          {/* Creator information */}

          <div className="px-5 sm:px-8 lg:px-10 pb-7 relative">

            <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-6 relative z-10">

              {/* Avatar */}

              <img
                src={creator.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80"}
                alt={creator.name}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover border-[5px] border-white shadow-lg bg-white -mt-12 sm:-mt-14 shrink-0 relative z-20"
              />


              <div className="flex-1 min-w-0 pt-1 sm:pt-4 relative z-10">

                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">

                  {/* Name and specialty */}

                  <div className="min-w-0">

                    <h1 className="font-display text-3xl sm:text-4xl text-ink leading-tight break-words">
                      {creator.name}
                    </h1>

                    <p className="text-sm text-ink-soft mt-1">
                      {creator.specialty}
                    </p>

                  </div>


                  {/* Rating and pieces */}

                  <div className="flex items-center gap-2 shrink-0">

                    <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-cream border border-border text-sm">

                      <Star
                        size={14}
                        className="fill-amber text-amber"
                      />

                      <span className="font-medium text-ink">
                        {creator.rating}
                      </span>

                    </div>


                    <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-cream border border-border text-sm text-ink-soft">
                      {creator.products} pieces
                    </div>

                  </div>

                </div>


                {/* Location */}

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-xs text-ink-soft">

                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={13} />
                    {creator.location}
                  </span>

                  <span>
                    Independent creator
                  </span>

                </div>

                {creator.bio && (
                  <p className="text-sm text-ink-soft mt-3 leading-relaxed max-w-2xl">
                    {creator.bio}
                  </p>
                )}

                {creator.skills && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {creator.skills.split(",").map((skill, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-md bg-amber-light/20 text-xs text-amber-dark font-medium"
                      >
                        {skill.trim()}
                      </span>
                    ))}
                  </div>
                )}

              </div>

            </div>


            {/* ========================================
                CREATOR ACTIONS
            ======================================== */}

            <div className="flex flex-wrap gap-3 mt-7 pt-6 border-t border-border">

              {/* Edit Profile (Visible to Owner) */}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="
                    inline-flex
                    items-center
                    justify-center
                    gap-2
                    px-5
                    py-3
                    rounded-xl
                    bg-amber-light/30
                    border
                    border-amber
                    text-amber-dark
                    text-sm
                    font-medium
                    hover:bg-amber-light/50
                    transition-colors
                  "
                >
                  <Edit2 size={16} />
                  Edit Profile
                </button>
              )}

              {/* Creator Dashboard (Owner only) */}
              {isOwner && (
                <Link
                  to="/creator/dashboard"
                  className="
                    inline-flex
                    items-center
                    justify-center
                    gap-2
                    px-5
                    py-3
                    rounded-xl
                    bg-ink
                    text-cream
                    text-sm
                    font-medium
                    hover:bg-amber-dark
                    transition-colors
                  "
                >
                  <LayoutDashboard size={17} />
                  Creator Dashboard
                </Link>
              )}

              {isOwner ? (
                <>
                  <Link
                    to="/creator/my-crafts"
                    className="
                      inline-flex
                      items-center
                      justify-center
                      gap-2
                      px-5
                      py-3
                      rounded-xl
                      border
                      border-border
                      bg-white
                      text-ink
                      text-sm
                      font-medium
                      hover:bg-cream
                      hover:border-amber/40
                      transition-colors
                    "
                  >
                    <Package size={16} />
                    My Crafts
                  </Link>

                  <Link
                    to="/creator/add-craft"
                    className="
                      inline-flex
                      items-center
                      justify-center
                      gap-2
                      px-5
                      py-3
                      rounded-xl
                      bg-forest
                      text-white
                      text-sm
                      font-medium
                      hover:bg-forest/90
                      transition-colors
                    "
                  >
                    <PlusCircle size={16} />
                    Add Craft
                  </Link>

                  <Link
                    to="/creator/dashboard?tab=settings"
                    className="
                      inline-flex
                      items-center
                      justify-center
                      gap-2
                      px-5
                      py-3
                      rounded-xl
                      border
                      border-border
                      bg-cream
                      text-ink
                      text-sm
                      font-medium
                      hover:border-amber
                      transition-colors
                    "
                  >
                    Account Settings
                  </Link>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/chat?creator=${creator.user_id || creator.user || creator.id}`)
                    }
                    className="
                      inline-flex
                      items-center
                      justify-center
                      gap-2
                      px-5
                      py-3
                      rounded-xl
                      bg-ink
                      text-cream
                      text-sm
                      font-medium
                      hover:bg-amber-dark
                      transition-colors
                    "
                  >
                    <MessageSquare size={16} />
                    Message Creator
                  </button>

                  <Link
                    to="/requirements"
                    className="
                      inline-flex
                      items-center
                      justify-center
                      gap-2
                      px-5
                      py-3
                      rounded-xl
                      bg-forest
                      text-white
                      text-sm
                      font-medium
                      hover:bg-forest/90
                      transition-colors
                    "
                  >
                    Commission Custom Craft
                    <ArrowRight size={16} />
                  </Link>
                </>
              )}

            </div>

          </div>

        </section>


        {/* ========================================
            CREATOR'S CRAFTS
        ======================================== */}

        <section className="mt-12">

          <div className="flex items-end justify-between gap-5 mb-7">

            <div>

              <p className="text-xs uppercase tracking-[0.2em] text-forest font-semibold">
                From the workbench
              </p>

              <h2 className="font-display text-3xl sm:text-4xl text-ink mt-2">
                {creator.name}'s pieces
              </h2>

            </div>

            <span className="hidden sm:block text-sm text-ink-soft">
              {creatorCrafts.length} handmade pieces
            </span>

          </div>


          {/* No crafts */}

          {creatorCrafts.length === 0 ? (

            <div className="bg-white border border-border rounded-2xl p-10 text-center">

              <p className="text-ink-soft">
                No pieces available from this creator yet.
              </p>

              <Link
                to="/explore"
                className="inline-flex items-center gap-2 mt-5 text-sm font-medium text-amber-dark"
              >
                Explore all crafts

                <ArrowRight size={15} />
              </Link>

            </div>

          ) : (

            /* Craft grid */

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-5">

              {creatorCrafts.map((craft) => (

                <Link
                  key={craft.id}
                  to={`/craft/${craft.id}`}
                  className="
                    group
                    bg-white
                    rounded-[20px]
                    border
                    border-border
                    overflow-hidden
                    shadow-sm
                    hover:-translate-y-1
                    hover:shadow-lg
                    transition-all
                    duration-300
                  "
                >

                  {/* Craft image */}

                  <div className="relative aspect-square overflow-hidden bg-gray-100">

                    <img
                      src={craft.image}
                      alt={craft.name}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />


                    {/* Craft tag */}

                    {craft.tag && (
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-sm text-[10px] font-semibold text-ink shadow-sm">
                        {craft.tag}
                      </span>
                    )}


                    {/* Wishlist */}

                    <button
                      type="button"
                      aria-label={`Add ${craft.name} to wishlist`}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        toggleWishlist(craft);
                      }}
                      className={`
                        absolute
                        top-3
                        right-3
                        w-8
                        h-8
                        rounded-full
                        bg-white/95
                        flex
                        items-center
                        justify-center
                        transition-colors
                        shadow-sm
                        ${isLiked(craft.id) ? "text-rose" : "text-ink-soft hover:text-rose"}
                      `}
                    >
                      <Heart size={14} className={isLiked(craft.id) ? "fill-current" : ""} />
                    </button>

                  </div>


                  {/* Craft details */}

                  <div className="p-3.5">

                    <h3 className="font-medium text-sm text-ink leading-snug line-clamp-2 min-h-[40px]">
                      {craft.name}
                    </h3>


                    <div className="flex items-center justify-between gap-2 mt-3">

                      {/* Price */}

                      <span className="font-display text-lg text-ink">
                        ₹{Number(craft.price).toLocaleString("en-IN")}
                      </span>


                      {/* Rating */}

                      <span className="inline-flex items-center gap-1 text-xs text-ink-soft">

                        <Star
                          size={12}
                          className="fill-amber text-amber"
                        />

                        {craft.rating}

                      </span>

                    </div>

                  </div>

                </Link>

              ))}

            </div>

          )}

        </section>


        {/* ========================================
            REVIEWS & RATINGS
        ======================================== */}

        <section className="mt-16 space-y-6">

          {/* Rating summary */}

          <RatingSummary
            creatorId={creator.id}
          />


          {/* Customer reviews */}

          <ReviewList
            creatorId={creator.id}
          />


        </section>

          </>
        )}

      </main>

      {/* ========================================
          EDIT PROFILE MODAL
      ======================================== */}
      {isEditing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl my-8 relative">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <h3 className="font-display text-2xl text-ink">Edit Creator Profile</h3>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="w-8 h-8 rounded-full bg-cream flex items-center justify-center text-ink-soft hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              {saveError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle size={14} />
                  <span>{saveError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-soft mb-1">
                  Creator Name / Brand
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-cream/40 text-sm focus:outline-none focus:border-amber"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-soft mb-1">
                  Craft Specialty
                </label>
                <input
                  type="text"
                  value={editForm.specialty}
                  placeholder="e.g. Walnut & oak woodwork"
                  onChange={(e) => setEditForm({ ...editForm, specialty: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-cream/40 text-sm focus:outline-none focus:border-amber"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-soft mb-1">
                  Location / Studio City
                </label>
                <input
                  type="text"
                  value={editForm.location}
                  placeholder="e.g. Asheville, NC or Jaipur, India"
                  onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-cream/40 text-sm focus:outline-none focus:border-amber"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-soft mb-1">
                  Creator Bio / Story
                </label>
                <textarea
                  rows={3}
                  value={editForm.bio}
                  placeholder="Tell customers about your workshop, techniques, and philosophy..."
                  onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-cream/40 text-sm focus:outline-none focus:border-amber resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-ink-soft mb-1">
                  Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={editForm.skills}
                  placeholder="e.g. Hand turning, Wood carving, Joinery"
                  onChange={(e) => setEditForm({ ...editForm, skills: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-cream/40 text-sm focus:outline-none focus:border-amber"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {/* Profile Picture Upload + Preview + Remove */}
                <div className="p-3 rounded-2xl border border-border bg-cream/30 space-y-2.5">
                  <label className="block text-xs font-semibold uppercase text-ink-soft">
                    Profile Picture
                  </label>
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-full overflow-hidden bg-white border border-border shrink-0 flex items-center justify-center">
                      {previewUrls.avatar || editForm.avatar ? (
                        <img
                          src={previewUrls.avatar || editForm.avatar}
                          alt="Avatar preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-sm font-bold text-ink-soft">
                          {(editForm.name || "C").charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-border text-xs font-medium cursor-pointer hover:border-amber">
                        {uploadingField === "avatar" ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Upload size={13} />
                        )}
                        <span>
                          {uploadingField === "avatar" ? `${uploadProgress}%` : "Upload"}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          onChange={(e) => handleProfileImageUpload("avatar", e)}
                          disabled={Boolean(uploadingField)}
                          className="hidden"
                        />
                      </label>
                      {editForm.avatar && (
                        <button
                          type="button"
                          onClick={() => handleRemoveProfileImage("avatar")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 text-rose-600 text-xs hover:bg-rose-50"
                        >
                          <Trash2 size={12} />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Cover Banner Upload + Preview + Remove */}
                <div className="p-3 rounded-2xl border border-border bg-cream/30 space-y-2.5">
                  <label className="block text-xs font-semibold uppercase text-ink-soft">
                    Cover Banner
                  </label>
                  <div className="flex items-center gap-3">
                    <div className="w-20 h-14 rounded-xl overflow-hidden bg-white border border-border shrink-0 flex items-center justify-center">
                      {previewUrls.cover || editForm.cover ? (
                        <img
                          src={previewUrls.cover || editForm.cover}
                          alt="Cover preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[11px] text-ink-muted">No cover</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-border text-xs font-medium cursor-pointer hover:border-amber">
                        {uploadingField === "cover" ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Upload size={13} />
                        )}
                        <span>
                          {uploadingField === "cover" ? `${uploadProgress}%` : "Upload"}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          onChange={(e) => handleProfileImageUpload("cover", e)}
                          disabled={Boolean(uploadingField)}
                          className="hidden"
                        />
                      </label>
                      {editForm.cover && (
                        <button
                          type="button"
                          onClick={() => handleRemoveProfileImage("cover")}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 text-rose-600 text-xs hover:bg-rose-50"
                        >
                          <Trash2 size={12} />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border mt-5">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2.5 rounded-xl border border-border text-sm text-ink-soft hover:text-ink font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-ink hover:bg-amber-dark text-cream text-sm font-medium transition-colors"
                >
                  {saving ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}