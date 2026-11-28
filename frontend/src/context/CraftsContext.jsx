import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  fetchProducts,
  fetchCategories,
  fetchCreators,
  createProduct,
  updateProduct as apiUpdateProduct,
  deleteProduct as apiDeleteProduct,
} from "../services/marketplaceService";

const CraftsContext = createContext(null);

export function CraftsProvider({ children }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [crafts, setCrafts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [creators, setCreators] = useState([]);

  function normalizeCraft(craft) {
    const gallery = Array.isArray(craft.images) && craft.images.length > 0
      ? craft.images
      : craft.image
      ? [{ image_url: craft.image, is_primary: true }]
      : [];

    return {
      ...craft,
      id: craft.id !== undefined ? String(craft.id) : "",
      name: craft.name || craft.title || "Untitled Craft",
      creator: craft.creator || craft.creator_name || "Independent Creator",
      creatorId: craft.creatorId ? String(craft.creatorId) : "",
      creator_user_id: craft.creator_user_id || null,
      price: Number(craft.price) || 0,
      stock:
        craft.stock !== undefined && craft.stock !== null && craft.stock !== ""
          ? Math.max(0, Number(craft.stock))
          : 0,
      rating: Number(craft.rating) || 5,
      reviews: Number(craft.reviews || craft.reviews_count) || 0,
      category: craft.category || craft.category_slug || "woodwork",
      tag: craft.tag || "",
      materials: craft.materials || "",
      image: craft.image || gallery[0]?.image_url || "/botanical-wall-art.jpg",
      images: gallery,
      description: craft.description || "",
      is_active: craft.is_active !== false,
    };
  }

  function normalizeCreator(c) {
    const defaultCover =
      "https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=80";
    const defaultAvatar =
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80";
    return {
      ...c,
      id: String(c.id),
      user_id: c.user_id || c.user,
      name: c.name || "Independent Creator",
      specialty: c.specialty || "Custom handmade crafts",
      location: c.location || "Independent Studio",
      avatar: c.avatar || defaultAvatar,
      cover: c.cover || defaultCover,
      rating: Number(c.rating) || 5.0,
      products: Number(c.products || c.products_count) || 0,
      bio: c.bio || "",
      skills: c.skills || "",
    };
  }

  const loadBackendData = useCallback(async () => {
    setLoading(true);
    try {
      const [backendProducts, backendCategories, backendCreators] =
        await Promise.allSettled([
          fetchProducts(),
          fetchCategories(),
          fetchCreators(),
        ]);

      if (backendProducts.status === "fulfilled" && Array.isArray(backendProducts.value)) {
        setCrafts(backendProducts.value.map(normalizeCraft));
      }

      if (backendCategories.status === "fulfilled" && Array.isArray(backendCategories.value)) {
        setCategories(
          backendCategories.value.map((c) => ({
            id: c.slug || String(c.id),
            name: c.name,
            icon: c.icon || "Package",
            count: c.count || c.pieces_count || 0,
            description: c.description,
            image_url: c.image_url,
          }))
        );
      }

      if (backendCreators.status === "fulfilled" && Array.isArray(backendCreators.value)) {
        setCreators(backendCreators.value.map(normalizeCreator));
      }

      setError(null);
    } catch (err) {
      setError("Unable to load marketplace data from server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBackendData();
  }, [loadBackendData]);

  async function addCraft(craftData) {
    const apiResponse = await createProduct({
      name: craftData.name,
      description: craftData.description || "",
      price: Number(craftData.price),
      stock: Number(craftData.stock ?? 10),
      materials: craftData.materials || "",
      category: craftData.category,
      tag: craftData.tag || "New",
      image: craftData.image || "",
      image_urls: craftData.image_urls || (craftData.image ? [craftData.image] : []),
    });

    const newCraft = normalizeCraft(apiResponse);
    setCrafts((previousCrafts) => [newCraft, ...previousCrafts]);
    loadBackendData();
    return newCraft;
  }

  async function updateCraft(craftId, updatedData) {
    const updated = await apiUpdateProduct(craftId, {
      name: updatedData.name,
      description: updatedData.description,
      price: updatedData.price !== undefined ? Number(updatedData.price) : undefined,
      stock: updatedData.stock !== undefined ? Number(updatedData.stock) : undefined,
      materials: updatedData.materials,
      category: updatedData.category,
      tag: updatedData.tag,
      image: updatedData.image,
      image_urls: updatedData.image_urls,
    });

    const normalized = normalizeCraft(updated);
    setCrafts((previousCrafts) =>
      previousCrafts.map((craft) =>
        String(craft.id) === String(craftId) ? normalized : craft
      )
    );
    loadBackendData();
    return normalized;
  }

  async function deleteCraft(craftId) {
    await apiDeleteProduct(craftId);
    setCrafts((previousCrafts) =>
      previousCrafts.filter((craft) => String(craft.id) !== String(craftId))
    );
  }

  function getCraftById(craftId) {
    return crafts.find((craft) => String(craft.id) === String(craftId));
  }

  function reduceStock(craftId, quantity) {
    setCrafts((previousCrafts) =>
      previousCrafts.map((craft) =>
        String(craft.id) === String(craftId)
          ? {
              ...craft,
              stock: Math.max(0, Number(craft.stock || 0) - Number(quantity || 0)),
            }
          : craft
      )
    );
  }

  const value = {
    crafts,
    categories,
    creators,
    loading,
    error,
    addCraft,
    updateCraft,
    deleteCraft,
    getCraftById,
    reduceStock,
    refreshCrafts: loadBackendData,
  };

  return (
    <CraftsContext.Provider value={value}>{children}</CraftsContext.Provider>
  );
}

export function useCrafts() {
  const context = useContext(CraftsContext);
  if (!context) {
    throw new Error("useCrafts must be used inside a CraftsProvider");
  }
  return context;
}
