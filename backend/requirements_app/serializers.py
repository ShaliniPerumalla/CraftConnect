from rest_framework import serializers
from .models import Requirement


class RequirementSerializer(serializers.ModelSerializer):
    customer_email = serializers.ReadOnlyField(source="customer.email")
    customer_username = serializers.ReadOnlyField(source="customer.username")
    customer_name = serializers.SerializerMethodField()
    quotations_count = serializers.IntegerField(source="quotations.count", read_only=True)

    class Meta:
        model = Requirement
        fields = [
            "id",
            "customer",
            "customer_email",
            "customer_username",
            "customer_name",
            "title",
            "description",
            "category",
            "budget",
            "quantity",
            "deadline",
            "delivery_address",
            "reference_image",
            "reference_images",
            "status",
            "quotations_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["customer", "status", "created_at", "updated_at"]

    def get_customer_name(self, obj):
        if hasattr(obj.customer, "customer_profile") and obj.customer.customer_profile.name:
            return obj.customer.customer_profile.name
        return obj.customer.first_name or obj.customer.username

    def validate(self, attrs):
        ref_imgs = attrs.get("reference_images")
        ref_img = attrs.get("reference_image")
        if ref_imgs and isinstance(ref_imgs, list) and not ref_img:
            attrs["reference_image"] = ref_imgs[0]
        elif ref_img and not ref_imgs:
            attrs["reference_images"] = [ref_img]
        return attrs
