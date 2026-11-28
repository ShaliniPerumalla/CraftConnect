from rest_framework import serializers
from .models import PaymentTransaction


class PaymentTransactionSerializer(serializers.ModelSerializer):
    order_number = serializers.ReadOnlyField(source="order.order_number")
    order_status = serializers.ReadOnlyField(source="order.status")
    customer_name = serializers.SerializerMethodField()
    creator_name = serializers.SerializerMethodField()

    class Meta:
        model = PaymentTransaction
        fields = [
            "id",
            "transaction_id",
            "order",
            "order_number",
            "order_status",
            "customer",
            "customer_name",
            "creator",
            "creator_name",
            "gateway",
            "gateway_order_id",
            "gateway_payment_id",
            "amount",
            "platform_fee",
            "creator_payout_amount",
            "currency",
            "payment_method",
            "status",
            "payout_status",
            "failure_reason",
            "refund_id",
            "verified_at",
            "refunded_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_customer_name(self, obj):
        if hasattr(obj.customer, "customer_profile") and obj.customer.customer_profile.name:
            return obj.customer.customer_profile.name
        return f"{obj.customer.first_name} {obj.customer.last_name}".strip() or obj.customer.username

    def get_creator_name(self, obj):
        if hasattr(obj.creator, "creator_profile") and obj.creator.creator_profile.name:
            return obj.creator.creator_profile.name
        return f"{obj.creator.first_name} {obj.creator.last_name}".strip() or obj.creator.username
