// src/services/marketplaceService.js

import api from "./api";

/**
 * =========================================================================
 * CATEGORIES
 * =========================================================================
 */

export async function fetchCategories() {
  try {
    const response = await api.get("/marketplace/categories/");
    return response.data?.results || response.data || [];
  } catch (error) {
    console.warn("Error fetching categories from API, using fallback:", error);
    throw error;
  }
}

export async function fetchCategoryById(idOrSlug) {
  const response = await api.get(`/marketplace/categories/${idOrSlug}/`);
  return response.data;
}

/**
 * =========================================================================
 * CREATORS
 * =========================================================================
 */

export async function fetchCreators(params = {}) {
  try {
    const response = await api.get("/marketplace/creators/", { params });
    return response.data?.results || response.data || [];
  } catch (error) {
    console.warn("Error fetching creators from API, using fallback:", error);
    throw error;
  }
}

export async function fetchCreatorById(id) {
  try {
    const response = await api.get(`/marketplace/creators/${id}/`);
    return response.data;
  } catch (error) {
    console.warn(`Error fetching creator ${id} from API:`, error);
    throw error;
  }
}

export async function fetchCurrentCreatorProfile() {
  try {
    const response = await api.get("/marketplace/creator-profile/me/");
    return response.data;
  } catch (error) {
    console.warn("Error fetching current creator profile:", error);
    throw error;
  }
}

export async function updateCreatorProfile(profileData) {
  const response = await api.patch("/marketplace/creator-profile/me/", profileData);
  return response.data;
}

/**
 * =========================================================================
 * PRODUCTS / CRAFTS
 * =========================================================================
 */

export async function fetchProducts(params = {}) {
  try {
    const response = await api.get("/marketplace/products/", { params });
    return response.data?.results || response.data || [];
  } catch (error) {
    console.warn("Error fetching products from API, using fallback:", error);
    throw error;
  }
}

export async function fetchProductById(id) {
  try {
    const response = await api.get(`/marketplace/products/${id}/`);
    return response.data;
  } catch (error) {
    console.warn(`Error fetching product ${id}:`, error);
    throw error;
  }
}

export async function createProduct(productData) {
  const response = await api.post("/marketplace/products/", productData);
  return response.data;
}

export async function updateProduct(id, productData) {
  const response = await api.patch(`/marketplace/products/${id}/`, productData);
  return response.data;
}

export async function deleteProduct(id) {
  const response = await api.delete(`/marketplace/products/${id}/`);
  return response.data;
}

export async function fetchMyProducts() {
  try {
    const response = await api.get("/marketplace/creator/my-products/");
    return response.data?.results || response.data || [];
  } catch (error) {
    console.warn("Error fetching creator products:", error);
    throw error;
  }
}

/**
 * =========================================================================
 * IMAGES / UPLOAD (Supports >5MB configurable limit + progress)
 * =========================================================================
 */

export const MAX_IMAGE_UPLOAD_MB = Number(import.meta.env.VITE_MAX_IMAGE_UPLOAD_MB || 25);
export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
];

export function validateImageFile(file) {
  if (!file) {
    throw new Error("No image file selected.");
  }
  const type = (file.type || "").toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(type)) {
    throw new Error("Unsupported image format. Please choose JPG, PNG, WEBP, or GIF.");
  }
  const maxBytes = MAX_IMAGE_UPLOAD_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`Image exceeds ${MAX_IMAGE_UPLOAD_MB}MB limit.`);
  }
  return true;
}

export async function uploadMarketplaceImage(file, options = {}) {
  const { folder = "marketplace_uploads", onProgress } = options;
  validateImageFile(file);

  const formData = new FormData();
  formData.append("image", file);
  formData.append("folder", folder);

  const response = await api.post("/marketplace/upload-image/", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(percent);
      }
    },
  });

  return response.data;
}

export async function deleteMarketplaceImage({ url = "", public_id = "" }) {
  const response = await api.post("/marketplace/delete-image/", { url, public_id });
  return response.data;
}

/**
 * =========================================================================
 * CART & WISHLIST PERSISTENCE
 * =========================================================================
 */

export async function fetchCart() {
  const response = await api.get("/marketplace/cart/");
  return response.data;
}

export async function addCartItem(productId, quantity = 1) {
  const response = await api.post("/marketplace/cart/", {
    product: productId,
    quantity,
  });
  return response.data;
}

export async function updateCartItem(productId, quantity) {
  const response = await api.patch(`/marketplace/cart/${productId}/`, {
    quantity,
  });
  return response.data;
}

export async function removeCartItem(productId) {
  const response = await api.delete(`/marketplace/cart/${productId}/`);
  return response.data;
}

export async function clearRemoteCart() {
  const response = await api.delete("/marketplace/cart/");
  return response.data;
}

export async function fetchWishlist() {
  const response = await api.get("/marketplace/wishlist/");
  return response.data;
}

export async function toggleWishlistItem(productId) {
  const response = await api.post("/marketplace/wishlist/", {
    product: productId,
    toggle: true,
  });
  return response.data;
}

export async function removeWishlistItem(productId) {
  const response = await api.delete(`/marketplace/wishlist/${productId}/`);
  return response.data;
}
