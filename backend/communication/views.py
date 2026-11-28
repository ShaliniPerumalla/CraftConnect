from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsVerifiedUser
from accounts.services import determine_user_role, is_user_verified
from marketplace.models import CreatorProfile
from notifications.services import create_notification

from .models import Conversation, Message
from .serializers import ConversationSerializer, MessageSerializer

User = get_user_model()


def _resolve_creator_user(raw_creator_id):
    if not raw_creator_id:
        return None
    # Try User ID first if they have a creator profile or creator role
    user = User.objects.filter(id=raw_creator_id).first()
    if user and (CreatorProfile.objects.filter(user=user).exists() or determine_user_role(user) == "creator"):
        return user
    # Fallback: CreatorProfile ID
    cp = CreatorProfile.objects.filter(id=raw_creator_id).select_related("user").first()
    if cp:
        return cp.user
    return user


class ConversationListCreateView(generics.ListCreateAPIView):
    serializer_class = ConversationSerializer
    permission_classes = [IsVerifiedUser]

    def get_serializer_context(self):
        return {"request": self.request}

    def get_queryset(self):
        user = self.request.user
        return (
            Conversation.objects.filter(Q(customer=user) | Q(creator=user))
            .select_related(
                "customer",
                "customer__customer_profile",
                "creator",
                "creator__creator_profile",
                "requirement",
                "order",
            )
            .prefetch_related("messages")
        )

    def create(self, request, *args, **kwargs):
        customer_id = request.data.get("customer")
        creator_raw_id = request.data.get("creator") or request.data.get("creator_id")
        requirement_id = request.data.get("requirement")
        order_id = request.data.get("order") or request.data.get("order_id")

        if order_id:
            from orders.models import Order

            ord_obj = (
                Order.objects.filter(id=order_id).first()
                if str(order_id).isdigit()
                else Order.objects.filter(order_number=order_id).first()
            )
            if ord_obj:
                if request.user not in (ord_obj.customer, ord_obj.creator) and determine_user_role(request.user) != "admin":
                    raise PermissionDenied("You can only open conversations for your own orders.")
                customer_id = customer_id or ord_obj.customer_id
                creator_raw_id = creator_raw_id or ord_obj.creator_id
                requirement_id = requirement_id or ord_obj.requirement_id

        if requirement_id:
            from requirements_app.models import Requirement

            req = Requirement.objects.filter(id=requirement_id).first()
            if req and not customer_id:
                customer_id = req.customer_id

        user_role = determine_user_role(request.user)
        if not customer_id:
            if user_role == "customer":
                customer_id = request.user.id
            elif creator_raw_id and int(creator_raw_id) != request.user.id:
                customer_id = request.user.id

        creator_user = _resolve_creator_user(creator_raw_id)
        if not creator_user and user_role == "creator" and customer_id and int(customer_id) != request.user.id:
            creator_user = request.user

        if not creator_user or not customer_id:
            return Response(
                {"error": "Both customer and creator must be specified for the conversation."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if int(customer_id) == creator_user.id:
            return Response(
                {"error": "You cannot start a conversation with yourself."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if request.user.id not in (int(customer_id), creator_user.id):
            raise PermissionDenied("You can only start conversations you participate in.")

        if not creator_user.is_active:
            return Response(
                {"error": "Cannot start a new conversation with a deactivated creator."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        conversation, created = Conversation.objects.get_or_create(
            customer_id=int(customer_id),
            creator_id=creator_user.id,
            requirement_id=requirement_id or None,
            defaults={"order_id": order_id if str(order_id or "").isdigit() else None},
        )
        if order_id and not conversation.order_id and str(order_id).isdigit():
            conversation.order_id = int(order_id)
            conversation.save(update_fields=["order_id"])
        return Response(
            ConversationSerializer(conversation, context={"request": request}).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class MessageListCreateView(generics.ListCreateAPIView):
    serializer_class = MessageSerializer
    permission_classes = [IsVerifiedUser]

    def _get_authorized_conversation(self):
        conv_id = self.kwargs["conversation_id"]
        conversation = get_object_or_404(Conversation, id=conv_id)
        if self.request.user not in (conversation.customer, conversation.creator):
            raise PermissionDenied("You are not a participant in this conversation.")
        return conversation

    def get_queryset(self):
        conversation = self._get_authorized_conversation()
        return Message.objects.filter(conversation=conversation).select_related("sender")

    def perform_create(self, serializer):
        conversation = self._get_authorized_conversation()
        body = (self.request.data.get("body") or "").strip()
        attachment_url = self.request.data.get("attachment_url")
        if not body and not attachment_url:
            raise ValidationError({"error": "Message body or attachment is required."})

        msg = serializer.save(
            conversation=conversation,
            sender=self.request.user,
            body=body or "Shared an attachment",
        )
        conversation.save(update_fields=["updated_at"])

        recipient = (
            conversation.creator
            if self.request.user == conversation.customer
            else conversation.customer
        )
        recipient_role = determine_user_role(recipient)
        target_link = "/creator/chat" if recipient_role == "creator" else "/chat"
        create_notification(
            recipient=recipient,
            notification_type="message",
            title=f"New Message from {self.request.user.first_name or self.request.user.username}",
            message=msg.body[:120],
            link=target_link,
            related_order_id=conversation.order_id,
            related_requirement_id=conversation.requirement_id,
        )


class MarkMessagesReadView(APIView):
    permission_classes = [IsVerifiedUser]

    def post(self, request, conversation_id):
        conversation = get_object_or_404(Conversation, id=conversation_id)
        if request.user not in (conversation.customer, conversation.creator):
            return Response(
                {"error": "You are not a participant in this conversation."},
                status=status.HTTP_403_FORBIDDEN,
            )
        Message.objects.filter(conversation=conversation, is_read=False).exclude(sender=request.user).update(
            is_read=True,
            read_at=timezone.now(),
        )
        return Response({"status": "Messages marked as read."}, status=status.HTTP_200_OK)
