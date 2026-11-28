from django.db.models import Q
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from accounts.permissions import IsVerifiedUser
from accounts.services import determine_user_role
from marketplace.models import CreatorProfile
from notifications.services import create_notification

from .models import Requirement
from .serializers import RequirementSerializer


class RequirementListCreateView(generics.ListCreateAPIView):
    serializer_class = RequirementSerializer
    permission_classes = [IsVerifiedUser]

    def get_queryset(self):
        user = self.request.user
        role = determine_user_role(user)
        category = self.request.query_params.get("category")
        search = self.request.query_params.get("search")

        if role in ("creator", "admin"):
            qs = Requirement.objects.filter(
                Q(status__in=["open", "quoted"]) | Q(quotations__creator=user)
            ).distinct()
        else:
            # Customers can only ever see their own private requirements
            qs = Requirement.objects.filter(customer=user)

        if category and category != "All":
            qs = qs.filter(category__iexact=category)

        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(category__icontains=search)
                | Q(delivery_address__icontains=search)
            )

        return qs.select_related("customer", "customer__customer_profile")

    def perform_create(self, serializer):
        role = determine_user_role(self.request.user)
        if role == "creator":
            raise PermissionDenied("Creators cannot submit customer requirements.")

        req = serializer.save(customer=self.request.user)

        # Notify only active, verified, non-deactivated creators of the new custom requirement
        creators = (
            CreatorProfile.objects.filter(is_verified=True, user__is_active=True)
            .filter(
                Q(user__account_state__isnull=True)
                | Q(user__account_state__is_deactivated=False, user__account_state__is_deleted=False)
            )
            .select_related("user")
        )
        for cp in creators:
            if cp.user_id != self.request.user.id:
                create_notification(
                    recipient=cp.user,
                    notification_type="requirement",
                    title="New Customer Requirement",
                    message=f"'{req.title}' (Budget ₹{req.budget}, Qty {req.quantity}) is open for quotations.",
                    link="/creator/requests",
                    related_requirement_id=req.id,
                )


class RequirementDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = RequirementSerializer
    permission_classes = [IsVerifiedUser]

    def get_queryset(self):
        user = self.request.user
        role = determine_user_role(user)
        if role in ("creator", "admin"):
            return Requirement.objects.filter(
                Q(status__in=["open", "quoted"])
                | Q(quotations__creator=user)
                | Q(customer=user)
            ).distinct()
        return Requirement.objects.filter(customer=user)

    def perform_update(self, serializer):
        instance = self.get_object()
        if instance.customer != self.request.user:
            raise PermissionDenied("Only the requirement owner can edit it.")
        if instance.status != "open":
            raise ValidationError(
                {"error": "Cannot edit a requirement once quotations have been accepted or processed."}
            )
        serializer.save()

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.customer != request.user:
            return Response(
                {"error": "Only the requirement owner can cancel it."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if instance.status in ("open", "quoted"):
            instance.status = "cancelled"
            instance.save(update_fields=["status"])
            return Response(
                {"message": "Requirement successfully cancelled."},
                status=status.HTTP_200_OK,
            )
        return Response(
            {"error": "Cannot cancel this requirement at its current stage."},
            status=status.HTTP_400_BAD_REQUEST,
        )
