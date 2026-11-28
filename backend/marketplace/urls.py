
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CartItemDetailView,
    CartView,
    CategoryViewSet,
    CreatorProfileViewSet,
    ImageDeleteView,
    ImageUploadView,
    ProductViewSet,
    WishlistView,
)

router = DefaultRouter()
router.register(r"categories", CategoryViewSet, basename="category")
router.register(r"creators", CreatorProfileViewSet, basename="creator")
router.register(r"products", ProductViewSet, basename="product")

urlpatterns = [
    # Categories, creators, and products
    path("", include(router.urls)),

    # Image upload & delete endpoints
    path("upload-image/", ImageUploadView.as_view(), name="upload-image"),
    path("delete-image/", ImageDeleteView.as_view(), name="delete-image"),

    # Persistent cart & wishlist
    path("cart/", CartView.as_view(), name="cart-list"),
    path("cart/<int:product_id>/", CartItemDetailView.as_view(), name="cart-item-detail"),
    path("wishlist/", WishlistView.as_view(), name="wishlist-list"),
    path("wishlist/<int:product_id>/", WishlistView.as_view(), name="wishlist-item-detail"),

    # Creator self-service endpoints
    path(
        "creator-profile/me/",
        CreatorProfileViewSet.as_view({
            "get": "me",
            "put": "me",
            "patch": "me",
        }),
        name="creator-me",
    ),
    path(
        "creator/my-products/",
        ProductViewSet.as_view({"get": "my_crafts"}),
        name="creator-my-products",
    ),
]
