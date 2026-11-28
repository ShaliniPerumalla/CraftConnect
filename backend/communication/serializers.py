from rest_framework import serializers

from .models import Conversation, Message


def _get_display_name(user):
    if hasattr(user, "creator_profile") and user.creator_profile.name:
        return user.creator_profile.name
    if hasattr(user, "customer_profile") and user.customer_profile.name:
        return user.customer_profile.name
    full = f"{user.first_name} {user.last_name}".strip()
    return full or user.username


def _get_avatar(user, prefer="customer"):
    if prefer == "creator" and hasattr(user, "creator_profile"):
        return user.creator_profile.avatar or ""
    if prefer == "customer" and hasattr(user, "customer_profile"):
        return user.customer_profile.avatar or ""
    if hasattr(user, "creator_profile") and user.creator_profile.avatar:
        return user.creator_profile.avatar
    if hasattr(user, "customer_profile") and user.customer_profile.avatar:
        return user.customer_profile.avatar
    return ""


class MessageSerializer(serializers.ModelSerializer):
    sender_email = serializers.ReadOnlyField(source="sender.email")
    sender_username = serializers.ReadOnlyField(source="sender.username")
    sender_name = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = [
            "id",
            "conversation",
            "sender",
            "sender_email",
            "sender_username",
            "sender_name",
            "body",
            "attachment_url",
            "is_read",
            "read_at",
            "timestamp",
        ]
        read_only_fields = ["conversation", "sender", "timestamp"]

    def get_sender_name(self, obj):
        return _get_display_name(obj.sender)


class ConversationSerializer(serializers.ModelSerializer):
    customer_email = serializers.ReadOnlyField(source="customer.email")
    customer_username = serializers.ReadOnlyField(source="customer.username")
    customer_name = serializers.SerializerMethodField()
    customer_avatar = serializers.SerializerMethodField()
    creator_email = serializers.ReadOnlyField(source="creator.email")
    creator_username = serializers.ReadOnlyField(source="creator.username")
    creator_name = serializers.SerializerMethodField()
    creator_avatar = serializers.SerializerMethodField()
    creator_specialty = serializers.SerializerMethodField()
    requirement_title = serializers.ReadOnlyField(source="requirement.title")
    order_number = serializers.ReadOnlyField(source="order.order_number")
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = [
            "id",
            "customer",
            "customer_email",
            "customer_username",
            "customer_name",
            "customer_avatar",
            "creator",
            "creator_email",
            "creator_username",
            "creator_name",
            "creator_avatar",
            "creator_specialty",
            "requirement",
            "requirement_title",
            "order",
            "order_number",
            "created_at",
            "updated_at",
            "last_message",
            "unread_count",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def get_customer_name(self, obj):
        return _get_display_name(obj.customer)

    def get_customer_avatar(self, obj):
        return _get_avatar(obj.customer, prefer="customer")

    def get_creator_name(self, obj):
        return _get_display_name(obj.creator)

    def get_creator_avatar(self, obj):
        return _get_avatar(obj.creator, prefer="creator")

    def get_creator_specialty(self, obj):
        if hasattr(obj.creator, "creator_profile"):
            return obj.creator.creator_profile.specialty or ""
        return ""

    def get_last_message(self, obj):
        msg = obj.messages.last()
        return MessageSerializer(msg).data if msg else None

    def get_unread_count(self, obj):
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return obj.messages.filter(is_read=False).exclude(sender=request.user).count()
        return 0
