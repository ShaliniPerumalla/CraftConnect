from decimal import Decimal
from rest_framework import serializers
from .models import Quotation


class QuotationSerializer(serializers.ModelSerializer):
    creator_email = serializers.ReadOnlyField(source="creator.email")
    creator_name = serializers.SerializerMethodField()
    creator_profile_id = serializers.SerializerMethodField()
    creator_avatar = serializers.SerializerMethodField()
    creator_specialty = serializers.SerializerMethodField()
    creator_location = serializers.SerializerMethodField()
    creator_rating = serializers.SerializerMethodField()
    requirement_title = serializers.ReadOnlyField(source="requirement.title")
    total_amount = serializers.SerializerMethodField()

    class Meta:
        model = Quotation
        fields = [
            "id",
            "requirement",
            "requirement_title",
            "creator",
            "creator_profile_id",
            "creator_email",
            "creator_name",
            "creator_avatar",
            "creator_specialty",
            "creator_location",
            "creator_rating",
            "price",
            "delivery_charge",
            "total_amount",
            "estimated_production_time",
            "materials_required",
            "additional_notes",
            "description",
            "estimated_delivery_date",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["creator", "status", "created_at", "updated_at"]

    def get_creator_name(self, obj):
        if hasattr(obj.creator, "creator_profile") and obj.creator.creator_profile.name:
            return obj.creator.creator_profile.name
        return obj.creator.first_name or obj.creator.username

    def get_creator_profile_id(self, obj):
        if hasattr(obj.creator, "creator_profile"):
            return obj.creator.creator_profile.id
        return None

    def get_creator_avatar(self, obj):
        if hasattr(obj.creator, "creator_profile"):
            return obj.creator.creator_profile.avatar or ""
        return ""

    def get_creator_specialty(self, obj):
        if hasattr(obj.creator, "creator_profile"):
            return obj.creator.creator_profile.specialty or ""
        return ""

    def get_creator_location(self, obj):
        if hasattr(obj.creator, "creator_profile"):
            return obj.creator.creator_profile.location or ""
        return ""

    def get_creator_rating(self, obj):
        if hasattr(obj.creator, "creator_profile"):
            return float(obj.creator.creator_profile.rating)
        return 5.0

    def get_total_amount(self, obj):
        price = Decimal(str(obj.price or 0))
        delivery = Decimal(str(obj.delivery_charge or 0))
        return price + delivery
