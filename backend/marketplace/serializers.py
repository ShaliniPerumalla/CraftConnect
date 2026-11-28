from rest_framework import serializers
from .models import CartItem, Category, CreatorProfile, Product, ProductImage, WishlistItem


class CategorySerializer(serializers.ModelSerializer):
    count = serializers.IntegerField(source="pieces_count", read_only=True)

    class Meta:
        model = Category
        fields = [
            "id",
            "name",
            "slug",
            "icon",
            "description",
            "image_url",
            "count",
            "created_at",
            "updated_at",
        ]


class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = [
            "id",
            "product",
            "image_url",
            "cloudinary_public_id",
            "caption",
            "is_primary",
            "order",
            "created_at",
        ]
        read_only_fields = ["created_at"]


class ProductSerializer(serializers.ModelSerializer):
    creator = serializers.ReadOnlyField(source="creator.name")
    creatorId = serializers.ReadOnlyField(source="creator.id")
    creator_user_id = serializers.ReadOnlyField(source="creator.user_id")
    creator_location = serializers.ReadOnlyField(source="creator.location")
    category = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    category_id = serializers.IntegerField(required=False, allow_null=True)
    category_slug = serializers.ReadOnlyField(source="category.slug")
    category_name = serializers.ReadOnlyField(source="category.name")
    reviews = serializers.IntegerField(source="reviews_count", read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    image_urls = serializers.ListField(
        child=serializers.CharField(max_length=500),
        write_only=True,
        required=False,
    )

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "description",
            "price",
            "stock",
            "materials",
            "tag",
            "image",
            "image_urls",
            "cloudinary_public_id",
            "rating",
            "reviews",
            "category",
            "category_id",
            "category_slug",
            "category_name",
            "creator",
            "creatorId",
            "creator_user_id",
            "creator_location",
            "images",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "creator",
            "creatorId",
            "creator_user_id",
            "creator_location",
            "rating",
            "reviews",
            "created_at",
            "updated_at",
        ]

    def to_internal_value(self, data):
        # Extract category value before model field assignment
        category_raw = data.get("category") or data.get("category_id")
        ret = super().to_internal_value(data)

        if category_raw:
            cat = None
            if isinstance(category_raw, int) or (isinstance(category_raw, str) and category_raw.isdigit()):
                cat = Category.objects.filter(id=int(category_raw)).first()
            if not cat and isinstance(category_raw, str):
                cat = Category.objects.filter(slug__iexact=category_raw.strip()).first() or Category.objects.filter(name__iexact=category_raw.strip()).first()
            if cat:
                ret["category"] = cat

        return ret

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        # Ensure category representation matches string slug for frontend convenience
        if instance.category:
            data["category"] = instance.category.slug
            data["category_id"] = instance.category.id
        else:
            data["category"] = ""
            data["category_id"] = None
        if request:
            if isinstance(data.get("image"), str) and data["image"].startswith("/"):
                data["image"] = request.build_absolute_uri(data["image"])
            for img in data.get("images") or []:
                if isinstance(img.get("image_url"), str) and img["image_url"].startswith("/"):
                    img["image_url"] = request.build_absolute_uri(img["image_url"])
        return data

    def validate_name(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError("Title/name is required.")
        return value.strip()

    def validate_price(self, value):
        if value is None or value <= 0:
            raise serializers.ValidationError("Price must be greater than 0.")
        return value

    def validate_stock(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Stock cannot be negative.")
        return value

    def _sync_product_images(self, product, image_urls):
        clean_urls = [u.strip() for u in (image_urls or []) if isinstance(u, str) and u.strip()]
        if clean_urls:
            if not product.image:
                product.image = clean_urls[0]
                product.save(update_fields=["image"])
            product.images.all().delete()
            for idx, url in enumerate(clean_urls):
                ProductImage.objects.create(
                    product=product,
                    image_url=url,
                    is_primary=(idx == 0),
                    order=idx,
                )

    def create(self, validated_data):
        image_urls = validated_data.pop("image_urls", None)
        if image_urls and not validated_data.get("image"):
            validated_data["image"] = image_urls[0]
        product = super().create(validated_data)
        if image_urls is not None:
            self._sync_product_images(product, image_urls)
        elif product.image:
            ProductImage.objects.create(product=product, image_url=product.image, is_primary=True, order=0)
        return product

    def update(self, instance, validated_data):
        image_urls = validated_data.pop("image_urls", None)
        if image_urls and not validated_data.get("image"):
            validated_data["image"] = image_urls[0]
        product = super().update(instance, validated_data)
        if image_urls is not None:
            self._sync_product_images(product, image_urls)
        return product


class CreatorProfileSerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source="user.username")
    email = serializers.ReadOnlyField(source="user.email")
    user_id = serializers.ReadOnlyField(source="user.id")
    products = serializers.IntegerField(source="products_count", read_only=True)
    categories = CategorySerializer(many=True, read_only=True)
    category_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Category.objects.all(),
        write_only=True,
        source="categories",
        required=False
    )
    pieces = ProductSerializer(source="products", many=True, read_only=True)

    class Meta:
        model = CreatorProfile
        fields = [
            "id",
            "user",
            "user_id",
            "username",
            "email",
            "name",
            "specialty",
            "bio",
            "skills",
            "location",
            "avatar",
            "cover",
            "rating",
            "reviews_count",
            "is_verified",
            "products",
            "categories",
            "category_ids",
            "pieces",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "user",
            "username",
            "email",
            "rating",
            "reviews_count",
            "products",
            "created_at",
            "updated_at",
        ]

    def validate_name(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError("Creator name cannot be empty.")
        return value.strip()

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get("request")
        if request:
            for field in ("avatar", "cover"):
                val = data.get(field)
                if isinstance(val, str) and val.startswith("/"):
                    data[field] = request.build_absolute_uri(val)
        return data


class CartItemSerializer(serializers.ModelSerializer):
    product_details = ProductSerializer(source="product", read_only=True)
    line_total = serializers.SerializerMethodField()

    class Meta:
        model = CartItem
        fields = ["id", "product", "quantity", "line_total", "product_details", "updated_at"]
        read_only_fields = ["id", "line_total", "product_details", "updated_at"]

    def get_line_total(self, obj):
        return float(obj.product.price * obj.quantity)


class WishlistItemSerializer(serializers.ModelSerializer):
    product_details = ProductSerializer(source="product", read_only=True)

    class Meta:
        model = WishlistItem
        fields = ["id", "product", "product_details", "created_at"]
        read_only_fields = ["id", "product_details", "created_at"]
