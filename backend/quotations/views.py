from django.db import models
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsVerifiedUser
from accounts.services import determine_user_role
from notifications.services import create_notification
from orders.models import Order, OrderItem, OrderStatusHistory
from requirements_app.models import Requirement

from .models import Quotation
from .serializers import QuotationSerializer


class QuotationListCreateView(generics.ListCreateAPIView):
    serializer_class = QuotationSerializer
    permission_classes = [IsVerifiedUser]

    def get_queryset(self):
        user = self.request.user
        role = determine_user_role(user)
        req_id = (
            self.request.query_params.get("requirement")
            or self.request.query_params.get("requirement_id")
        )

        qs = Quotation.objects.select_related(
            "requirement", "creator", "creator__creator_profile"
        )

        if req_id:
            qs = qs.filter(requirement_id=req_id)

        if role == "admin":
            return qs
        if role == "creator":
            return qs.filter(creator=user)
        return qs.filter(requirement__customer=user)

    def perform_create(self, serializer):
        user = self.request.user
        role = determine_user_role(user)
        if role not in ("creator", "admin"):
            raise PermissionDenied("Only verified creators can submit quotations.")

        req = serializer.validated_data["requirement"]

        if req.status not in ("open", "quoted"):
            raise ValidationError(
                {"error": "Cannot submit bids on closed, accepted, or unavailable requirements."}
            )

        if req.customer == user:
            raise ValidationError(
                {"error": "Creators cannot submit quotations to their own requirements."}
            )

        if Quotation.objects.filter(requirement=req, creator=user).exists():
            raise ValidationError(
                {"error": "You have already submitted a quotation for this requirement."}
            )

        quote = serializer.save(creator=user)
        if req.status == "open":
            req.status = "quoted"
            req.save(update_fields=["status"])

        creator_display = (
            user.creator_profile.name
            if hasattr(user, "creator_profile") and user.creator_profile.name
            else user.username
        )
        create_notification(
            recipient=req.customer,
            notification_type="quotation",
            title="New Quotation Received",
            message=f"{creator_display} sent a quotation of ₹{quote.price} for '{req.title}'.",
            link="/requirements",
            related_requirement_id=req.id,
        )


class QuotationDetailUpdateView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = QuotationSerializer
    permission_classes = [IsVerifiedUser]

    def get_queryset(self):
        user = self.request.user
        return Quotation.objects.filter(
            models.Q(creator=user) | models.Q(requirement__customer=user)
        ).select_related("requirement", "creator", "creator__creator_profile")

    def perform_update(self, serializer):
        instance = self.get_object()
        if instance.creator != self.request.user:
            raise PermissionDenied("You can only update your own quotation.")
        if instance.status != "pending":
            raise ValidationError(
                {"error": "Cannot modify quotation once accepted or rejected."}
            )
        serializer.save()

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.creator != request.user:
            return Response(
                {"error": "You can only cancel your own quotation."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if instance.status != "pending":
            return Response(
                {"error": "Cannot withdraw quotation once accepted or rejected."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        instance.delete()
        return Response(
            {"message": "Quotation withdrawn successfully."},
            status=status.HTTP_200_OK,
        )


class RequirementQuotationsListView(generics.ListAPIView):
    serializer_class = QuotationSerializer
    permission_classes = [IsVerifiedUser]

    def get_queryset(self):
        req_id = self.kwargs["requirement_id"]
        req = get_object_or_404(Requirement, id=req_id)
        if req.customer == self.request.user or determine_user_role(self.request.user) == "admin":
            return Quotation.objects.filter(requirement_id=req_id).select_related(
                "creator", "creator__creator_profile"
            )
        return Quotation.objects.filter(
            requirement_id=req_id, creator=self.request.user
        ).select_related("creator", "creator__creator_profile")


class QuotationAcceptRejectView(APIView):
    permission_classes = [IsVerifiedUser]

    def post(self, request, pk, action):
        try:
            quotation = Quotation.objects.get(pk=pk, requirement__customer=request.user)
        except Quotation.DoesNotExist:
            return Response(
                {"error": "Quotation not found or you are not authorized."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if quotation.status != "pending":
            return Response(
                {"error": f"This quotation has already been {quotation.status}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == "accept":
            quotation.status = "accepted"
            quotation.save(update_fields=["status"])
            quotation.requirement.status = "accepted"
            quotation.requirement.save(update_fields=["status"])

            competing = Quotation.objects.filter(requirement=quotation.requirement).exclude(
                id=quotation.id
            )
            # Mark non-selected bids as rejected quietly without exposing or broadcasting private bids
            competing.update(status="rejected")

            total = quotation.price + (quotation.delivery_charge or 0)
            order, created = Order.objects.get_or_create(
                quotation=quotation,
                defaults={
                    "customer": request.user,
                    "creator": quotation.creator,
                    "requirement": quotation.requirement,
                    "total_amount": total,
                    "delivery_fee": quotation.delivery_charge or 0,
                    "payment_status": "Pending",
                    "production_stage": "order_confirmed",
                    "status": "pending",
                    "shipping_address": quotation.requirement.delivery_address or "",
                    "shipping_name": request.user.first_name or request.user.username,
                    "estimated_delivery_date": quotation.estimated_delivery_date,
                },
            )

            if created:
                OrderItem.objects.create(
                    order=order,
                    title=quotation.requirement.title,
                    description=quotation.description,
                    quantity=quotation.requirement.quantity,
                    price=quotation.price,
                    image_url=quotation.requirement.reference_image or "",
                )
                OrderStatusHistory.objects.create(
                    order=order,
                    from_status="None",
                    to_status="pending",
                    changed_by=request.user,
                    notes="Order created from accepted quotation",
                )

            create_notification(
                recipient=quotation.creator,
                notification_type="quotation_accepted",
                title="Quotation Accepted!",
                message=f"Your quotation of ₹{quotation.price} for '{quotation.requirement.title}' was accepted! Order {order.order_number} has been created.",
                link="/creator/orders",
                related_order_id=order.id,
                related_requirement_id=quotation.requirement_id,
            )

            create_notification(
                recipient=request.user,
                notification_type="order_created",
                title="Order Created — Complete Payment",
                message=f"Order {order.order_number} has been created for '{quotation.requirement.title}'. Complete payment to start production.",
                link=f"/orders/{order.id}",
                related_order_id=order.id,
                related_requirement_id=quotation.requirement_id,
            )

            return Response(
                {
                    "message": "Quotation accepted and order created successfully.",
                    "order_id": order.id,
                    "order_number": order.order_number,
                },
                status=status.HTTP_200_OK,
            )

        elif action == "reject":
            quotation.status = "rejected"
            quotation.save(update_fields=["status"])
            create_notification(
                recipient=quotation.creator,
                notification_type="quotation_rejected",
                title="Quotation Declined",
                message=f"Your quotation for '{quotation.requirement.title}' was declined.",
                link="/creator/my-bids",
            )
            return Response({"message": "Quotation rejected."}, status=status.HTTP_200_OK)

        return Response(
            {"error": "Invalid action parameter. Must be 'accept' or 'reject'."},
            status=status.HTTP_400_BAD_REQUEST,
        )
