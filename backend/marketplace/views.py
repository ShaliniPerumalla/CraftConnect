
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status, views, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import (
    AllowAny,
    IsAuthenticated,
    IsAuthenticatedOrReadOnly,
)
from rest_framework.response import Response

from accounts.permissions import IsVerifiedCreator, IsVerifiedUser
from accounts.services import determine_user_role
from .cloudinary_utils import (
    delete_marketplace_image,
    get_max_image_size_bytes,
    upload_marketplace_image,
)
from .models import CartItem, Category, CreatorProfile, Product, WishlistItem
from .permissions import IsOwnerOrReadOnly
from .serializers import (
    CartItemSerializer,
    CategorySerializer,
    CreatorProfileSerializer,
    ProductSerializer,
    WishlistItemSerializer,
)


class CategoryViewSet(viewsets.ModelViewSet):
    """List, retrieve, and manage craft categories."""

    queryset = Category.objects.all().order_by("name")
    serializer_class = CategorySerializer
    permission_classes = [IsAuthenticatedOrReadOnly]
    lookup_field = "id"

    def get_object(self):
        lookup_value = self.kwargs.get(self.lookup_field)
        if lookup_value and str(lookup_value).isdigit():
            return get_object_or_404(Category, id=lookup_value)
        return get_object_or_404(Category, slug=lookup_value)


class CreatorProfileViewSet(viewsets.ModelViewSet):
    """Manage and search creator profiles."""

    queryset = (
        CreatorProfile.objects.all()
        .select_related("user")
        .prefetch_related("categories", "products")
    )
    serializer_class = CreatorProfileSerializer
    permission_classes = [IsOwnerOrReadOnly]

    def get_queryset(self):
        queryset = super().get_queryset().filter(
            Q(user__is_active=True)
            & (
                Q(user__account_state__isnull=True)
                | Q(user__account_state__is_deactivated=False, user__account_state__is_deleted=False)
            )
        )

        search_query = (
            self.request.query_params.get("search")
            or self.request.query_params.get("q")
        )
        if search_query:
            query = search_query.strip()
            queryset = queryset.filter(
                Q(name__icontains=query)
                | Q(specialty__icontains=query)
                | Q(bio__icontains=query)
                | Q(skills__icontains=query)
                | Q(location__icontains=query)
            )

        location = self.request.query_params.get("location")
        if location:
            queryset = queryset.filter(location__icontains=location.strip())

        category = self.request.query_params.get("category")
        if category:
            queryset = queryset.filter(
                Q(categories__slug=category.strip())
                | Q(categories__name__icontains=category.strip())
            ).distinct()

        ordering = self.request.query_params.get("ordering")
        allowed_ordering = [
            "name", "-name", "rating", "-rating",
            "created_at", "-created_at",
        ]
        if ordering in allowed_ordering:
            queryset = queryset.order_by(ordering)

        return queryset

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(
        detail=False,
        methods=["get", "put", "patch"],
        permission_classes=[IsVerifiedCreator],
    )
    def me(self, request):
        """Get or update the logged-in creator's profile."""
        profile, _ = CreatorProfile.objects.get_or_create(
            user=request.user,
            defaults={
                "name": request.user.get_full_name()
                or request.user.username
            },
        )

        if request.method in ["PUT", "PATCH"]:
            serializer = self.get_serializer(
                profile,
                data=request.data,
                partial=request.method == "PATCH",
            )
            serializer.is_valid(raise_exception=True)
            updated = serializer.save()
            if updated.name and updated.name != request.user.first_name:
                request.user.first_name = updated.name[:150]
                request.user.save(update_fields=["first_name"])
            return Response(serializer.data)

        return Response(self.get_serializer(profile).data)


class ProductViewSet(viewsets.ModelViewSet):
    """List, search, create, update, and delete craft products."""

    queryset = (
        Product.objects.filter(is_active=True)
        .select_related("creator", "category")
        .prefetch_related("images")
    )
    serializer_class = ProductSerializer

    def get_permissions(self):
        if self.action == "my_crafts":
            return [IsVerifiedCreator()]
        if self.action == "create":
            return [IsAuthenticated()]
        return [IsOwnerOrReadOnly()]

    def get_queryset(self):
        queryset = super().get_queryset()

        if (
            self.action in ["retrieve", "update", "partial_update", "destroy"]
            and self.request.user.is_authenticated
        ):
            queryset = Product.objects.select_related(
                "creator", "category"
            ).prefetch_related("images")
        else:
            queryset = queryset.filter(
                Q(creator__user__is_active=True)
                & (
                    Q(creator__user__account_state__isnull=True)
                    | Q(
                        creator__user__account_state__is_deactivated=False,
                        creator__user__account_state__is_deleted=False,
                    )
                )
            )

        search_query = (
            self.request.query_params.get("search")
            or self.request.query_params.get("q")
        )
        if search_query:
            query = search_query.strip()
            queryset = queryset.filter(
                Q(name__icontains=query)
                | Q(description__icontains=query)
                | Q(materials__icontains=query)
                | Q(creator__name__icontains=query)
                | Q(creator__location__icontains=query)
            )

        category = self.request.query_params.get("category")
        if category and category.lower() != "all crafts":
            queryset = queryset.filter(
                Q(category__slug__iexact=category)
                | Q(category__name__icontains=category)
            )

        creator = self.request.query_params.get("creator")
        if creator:
            queryset = queryset.filter(creator_id=creator)

        location = self.request.query_params.get("location")
        if location:
            queryset = queryset.filter(
                creator__location__icontains=location
            )

        min_price = self.request.query_params.get("min_price")
        if min_price:
            try:
                queryset = queryset.filter(price__gte=float(min_price))
            except (ValueError, TypeError):
                pass

        max_price = self.request.query_params.get("max_price")
        if max_price:
            try:
                queryset = queryset.filter(price__lte=float(max_price))
            except (ValueError, TypeError):
                pass

        rating = self.request.query_params.get("rating")
        if rating:
            try:
                queryset = queryset.filter(rating__gte=float(rating))
            except (ValueError, TypeError):
                pass

        tag = self.request.query_params.get("tag")
        if tag:
            queryset = queryset.filter(tag__iexact=tag)

        ordering = (
            self.request.query_params.get("ordering")
            or self.request.query_params.get("sort")
        )
        if ordering:
            sort_map = {
                "featured": "-rating",
                "price-asc": "price",
                "price-desc": "-price",
                "rating": "-rating",
                "newest": "-created_at",
            }
            order_field = sort_map.get(ordering, ordering)
            allowed_fields = {
                "name", "-name", "price", "-price",
                "rating", "-rating", "created_at", "-created_at",
            }
            if order_field in allowed_fields:
                queryset = queryset.order_by(order_field)

        return queryset

    def perform_create(self, serializer):
        if not self.request.user.is_authenticated:
            raise PermissionDenied(
                "Authentication required to create a product."
            )
        role = determine_user_role(self.request.user)
        if role not in ("creator", "admin"):
            raise PermissionDenied(
                "Only verified creators can publish products."
            )

        profile, _ = CreatorProfile.objects.get_or_create(
            user=self.request.user,
            defaults={
                "name": self.request.user.get_full_name()
                or self.request.user.username
            },
        )
        serializer.save(creator=profile)

    @action(
        detail=False,
        methods=["get"],
        permission_classes=[IsVerifiedCreator],
    )
    def my_crafts(self, request):
        """List products belonging to the logged-in creator."""
        try:
            profile = request.user.creator_profile
        except CreatorProfile.DoesNotExist:
            return Response([])

        products = Product.objects.filter(creator=profile)
        serializer = self.get_serializer(products, many=True)
        return Response(serializer.data)


class ImageUploadView(views.APIView):
    """Upload single or multiple marketplace/profile/chat images with configurable size limit."""

    parser_classes = [MultiPartParser, FormParser]
    permission_classes = [IsVerifiedUser]

    def post(self, request, *args, **kwargs):
        files = request.FILES.getlist("images") or request.FILES.getlist("files")
        if not files:
            single = request.FILES.get("image") or request.FILES.get("file")
            if single:
                files = [single]

        if not files:
            return Response(
                {"error": "No image file provided. Attach an 'image' or 'images' file."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        folder = (request.data.get("folder") or "marketplace_uploads").strip()
        max_size_mb = int(get_max_image_size_bytes() / (1024 * 1024))

        uploaded = []
        try:
            for file_obj in files:
                result = upload_marketplace_image(file_obj, folder=folder)
                url = result["url"]
                if url and url.startswith("/"):
                    url = request.build_absolute_uri(url)
                uploaded.append(
                    {
                        "url": url,
                        "public_id": result["public_id"],
                        "size": result.get("size", 0),
                    }
                )
        except Exception as exc:
            detail = getattr(exc, "detail", None)
            msg = str(detail[0]) if isinstance(detail, list) and detail else str(detail or exc)
            return Response(
                {"error": msg or "Image upload failed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        first = uploaded[0]
        return Response(
            {
                "message": "Image uploaded successfully.",
                "url": first["url"],
                "public_id": first["public_id"],
                "files": uploaded,
                "max_size_mb": max_size_mb,
            },
            status=status.HTTP_201_CREATED,
        )


class ImageDeleteView(views.APIView):
    """Safely delete an uploaded local marketplace image."""

    permission_classes = [IsVerifiedUser]

    def post(self, request):
        url = (request.data.get("url") or "").strip()
        public_id = (request.data.get("public_id") or "").strip()
        deleted = delete_marketplace_image(image_url=url, public_id=public_id)
        return Response({"deleted": deleted}, status=status.HTTP_200_OK)


class CartView(views.APIView):
    """Persistent cart management with backend price and stock validation."""

    permission_classes = [IsVerifiedUser]

    def _serialize_cart(self, user):
        items = (
            CartItem.objects.filter(user=user, product__is_active=True)
            .select_related("product", "product__creator", "product__category")
            .prefetch_related("product__images")
        )
        serialized = CartItemSerializer(items, many=True).data
        subtotal = sum(float(i["line_total"]) for i in serialized)
        delivery_fee = 0.0 if subtotal == 0 or subtotal >= 999 else 79.0
        return {
            "items": serialized,
            "subtotal": round(subtotal, 2),
            "delivery_fee": delivery_fee,
            "total": round(subtotal + delivery_fee, 2),
        }

    def get(self, request):
        return Response(self._serialize_cart(request.user), status=status.HTTP_200_OK)

    def post(self, request):
        product_id = request.data.get("product") or request.data.get("product_id")
        quantity = int(request.data.get("quantity") or 1)
        if quantity < 1:
            return Response({"error": "Quantity must be at least 1."}, status=status.HTTP_400_BAD_REQUEST)

        product = Product.objects.filter(id=product_id, is_active=True).first()
        if not product:
            return Response({"error": "Product is unavailable or does not exist."}, status=status.HTTP_404_NOT_FOUND)

        if product.stock < 1:
            return Response({"error": "This product is out of stock."}, status=status.HTTP_400_BAD_REQUEST)

        item, created = CartItem.objects.get_or_create(
            user=request.user,
            product=product,
            defaults={"quantity": min(quantity, product.stock)},
        )
        if not created:
            new_qty = item.quantity + quantity
            if new_qty > product.stock:
                return Response(
                    {"error": f"Only {product.stock} unit(s) available in stock."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            item.quantity = new_qty
            item.save(update_fields=["quantity", "updated_at"])
        elif quantity > product.stock:
            return Response(
                {"error": f"Only {product.stock} unit(s) available in stock."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(self._serialize_cart(request.user), status=status.HTTP_200_OK)

    def delete(self, request):
        CartItem.objects.filter(user=request.user).delete()
        return Response(self._serialize_cart(request.user), status=status.HTTP_200_OK)


class CartItemDetailView(views.APIView):
    """Update quantity or remove a specific product from cart."""

    permission_classes = [IsVerifiedUser]

    def patch(self, request, product_id):
        item = CartItem.objects.filter(user=request.user, product_id=product_id).select_related("product").first()
        if not item:
            return Response({"error": "Cart item not found."}, status=status.HTTP_404_NOT_FOUND)

        quantity = int(request.data.get("quantity") or 0)
        if quantity <= 0:
            item.delete()
        else:
            if not item.product.is_active or item.product.stock < quantity:
                return Response(
                    {"error": f"Only {item.product.stock} unit(s) available in stock."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            item.quantity = quantity
            item.save(update_fields=["quantity", "updated_at"])

        return Response(CartView()._serialize_cart(request.user), status=status.HTTP_200_OK)

    def delete(self, request, product_id):
        CartItem.objects.filter(user=request.user, product_id=product_id).delete()
        return Response(CartView()._serialize_cart(request.user), status=status.HTTP_200_OK)


class WishlistView(views.APIView):
    """Persistent per-user wishlist endpoints."""

    permission_classes = [IsVerifiedUser]

    def get(self, request):
        items = (
            WishlistItem.objects.filter(user=request.user, product__is_active=True)
            .select_related("product", "product__creator", "product__category")
            .prefetch_related("product__images")
        )
        return Response(WishlistItemSerializer(items, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        product_id = request.data.get("product") or request.data.get("product_id")
        product = Product.objects.filter(id=product_id, is_active=True).first()
        if not product:
            return Response({"error": "Product not found."}, status=status.HTTP_404_NOT_FOUND)

        existing = WishlistItem.objects.filter(user=request.user, product=product).first()
        if existing and request.data.get("toggle", True):
            existing.delete()
            liked = False
        elif not existing:
            WishlistItem.objects.create(user=request.user, product=product)
            liked = True
        else:
            liked = True

        items = (
            WishlistItem.objects.filter(user=request.user, product__is_active=True)
            .select_related("product", "product__creator", "product__category")
            .prefetch_related("product__images")
        )
        return Response(
            {"liked": liked, "items": WishlistItemSerializer(items, many=True).data},
            status=status.HTTP_200_OK,
        )

    def delete(self, request, product_id=None):
        if product_id:
            WishlistItem.objects.filter(user=request.user, product_id=product_id).delete()
        else:
            WishlistItem.objects.filter(user=request.user).delete()
        items = (
            WishlistItem.objects.filter(user=request.user, product__is_active=True)
            .select_related("product", "product__creator", "product__category")
            .prefetch_related("product__images")
        )
        return Response(WishlistItemSerializer(items, many=True).data, status=status.HTTP_200_OK)
