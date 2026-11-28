from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from marketplace.models import CreatorProfile, Product
from notifications.services import create_notification

from .models import CustomerProfile, UserAccountState, UserSession
from .permissions import IsVerifiedCustomer, IsVerifiedUser
from .services import (
    EmailDeliveryError,
    build_user_payload,
    determine_user_role,
    get_or_create_account_state,
    get_otp_rate_limit_remaining,
    get_resend_cooldown_remaining,
    is_user_verified,
    issue_email_otp,
    record_user_session,
    revoke_all_user_tokens,
    verify_email_otp,
)

User = get_user_model()


def _issue_jwt_for_user(user, request=None):
    role = determine_user_role(user)
    state = get_or_create_account_state(user, default_role=role)
    refresh = RefreshToken.for_user(user)
    refresh["role"] = role
    refresh["email"] = user.email
    refresh["token_version"] = state.token_version
    record_user_session(user, refresh_token=refresh, request=request)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }


class RegisterView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        password = request.data.get("password") or ""
        name = (request.data.get("name") or "").strip()
        role = (request.data.get("role") or "customer").strip().lower()

        if not name:
            return Response({"error": "Full name is required."}, status=status.HTTP_400_BAD_REQUEST)

        if not email:
            return Response({"error": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({"error": "Please enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST)

        if len(password) < 6:
            return Response(
                {"error": "Password must be at least 6 characters long."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if role not in ("customer", "creator"):
            return Response(
                {"error": "Role must be either 'customer' or 'creator'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing_user = User.objects.filter(email__iexact=email).first()
        if existing_user:
            state = getattr(existing_user, "account_state", None)
            if existing_user.is_active or (state and state.is_email_verified):
                return Response(
                    {"error": "An account with this email address already exists. Please sign in."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            return Response(
                {
                    "error": "This email is already registered and awaiting verification. Please verify your OTP or resend a new code.",
                    "requires_verification": True,
                    "email": existing_user.email,
                },
                status=status.HTTP_409_CONFLICT,
            )

        base_username = (request.data.get("username") or "").strip() or email.split("@")[0]
        base_username = "".join(ch for ch in base_username if ch.isalnum() or ch in ("_", ".", "-")) or "user"
        username = base_username[:120]
        counter = 1
        while User.objects.filter(username__iexact=username).exists():
            username = f"{base_username[:100]}_{counter}"
            counter += 1

        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    username=username,
                    email=email,
                    password=password,
                    first_name=name[:150],
                    is_active=False,
                )

                UserAccountState.objects.create(
                    user=user,
                    role=role,
                    is_email_verified=False,
                )

                if role == "creator":
                    CreatorProfile.objects.get_or_create(
                        user=user,
                        defaults={
                            "name": name[:150],
                            "specialty": (request.data.get("specialty") or "").strip()[:200],
                            "location": (request.data.get("location") or "").strip()[:150],
                            "bio": (request.data.get("bio") or "").strip(),
                            "skills": (request.data.get("skills") or "").strip()[:255],
                        },
                    )
                else:
                    CustomerProfile.objects.get_or_create(
                        user=user,
                        defaults={
                            "name": name[:150],
                            "phone": (request.data.get("phone") or "").strip()[:20],
                            "city": (request.data.get("city") or "").strip()[:100],
                            "state": (request.data.get("state") or "").strip()[:100],
                        },
                    )

                issue_email_otp(user, email, purpose="register")
        except EmailDeliveryError as exc:
            return Response(
                {"error": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except Exception:
            return Response(
                {"error": "Could not send verification email. Please check email server configuration and try again."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        return Response(
            {
                "message": "Registration successful. Enter the 6-digit OTP sent to your email to verify your account.",
                "email": email,
                "role": role,
                "requires_verification": True,
                "expires_in_seconds": int(getattr(settings, "OTP_EXPIRY_SECONDS", 180)),
                "resend_cooldown_seconds": int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 30)),
            },
            status=status.HTTP_201_CREATED,
        )


class VerifyOTPView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        otp = (request.data.get("otp") or "").strip()
        purpose = (request.data.get("purpose") or "register").strip().lower()

        if not email or not otp:
            return Response(
                {"error": "Email and 6-digit OTP are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({"error": "Please enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            return Response(
                {"error": "Account not found for this email address."},
                status=status.HTTP_404_NOT_FOUND,
            )

        existing_state = getattr(user, "account_state", None)
        if existing_state and existing_state.is_deleted:
            return Response(
                {"error": "This account has been permanently deleted."},
                status=status.HTTP_403_FORBIDDEN,
            )

        otp_record, err = verify_email_otp(email, otp, purpose=purpose)
        if err:
            return Response({"error": err}, status=status.HTTP_400_BAD_REQUEST)

        user.is_active = True
        user.save(update_fields=["is_active"])

        state = get_or_create_account_state(user, default_verified=True)
        if not state.is_email_verified:
            state.is_email_verified = True
            state.verified_at = timezone.now()
            state.save(update_fields=["is_email_verified", "verified_at"])
        user.account_state = state

        profile_link = "/creator/profile" if state.role == "creator" else "/customer/profile"
        create_notification(
            recipient=user,
            notification_type="general",
            title="Email Verified Successfully",
            message="Your CraftConnect email is verified and your account is now active.",
            link=profile_link,
        )

        tokens = _issue_jwt_for_user(user, request=request)
        return Response(
            {
                "message": "Email verified successfully.",
                **tokens,
                "user": build_user_payload(user),
            },
            status=status.HTTP_200_OK,
        )


class ResendOTPView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        purpose = (request.data.get("purpose") or "register").strip().lower()

        if not email:
            return Response({"error": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({"error": "Please enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST)

        if purpose not in ("register", "login", "password_reset", "reactivate"):
            return Response({"error": "Unsupported OTP purpose."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            return Response(
                {"error": "No account found with that email address."},
                status=status.HTTP_404_NOT_FOUND,
            )

        state = getattr(user, "account_state", None)
        if state and state.is_deleted:
            return Response(
                {"error": "This account has been permanently deleted."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if purpose == "register":
            if user.is_active and state and state.is_email_verified:
                return Response(
                    {"error": "This email is already verified. Please sign in."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        remaining = get_resend_cooldown_remaining(email, purpose=purpose)
        if remaining > 0:
            return Response(
                {
                    "error": f"Please wait {remaining} seconds before requesting another OTP.",
                    "retry_after": remaining,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        rate_wait = get_otp_rate_limit_remaining(email, purpose=purpose)
        if rate_wait > 0:
            return Response(
                {
                    "error": "Too many OTP requests for this email. Please wait before trying again.",
                    "retry_after": rate_wait,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        try:
            issue_email_otp(user, user.email, purpose=purpose)
        except EmailDeliveryError as exc:
            return Response(
                {"error": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except Exception:
            return Response(
                {"error": "Failed to send OTP email. Please try again later."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        return Response(
            {
                "message": "A new verification code has been sent to your email.",
                "email": user.email,
                "expires_in_seconds": int(getattr(settings, "OTP_EXPIRY_SECONDS", 180)),
                "resend_cooldown_seconds": int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 30)),
            },
            status=status.HTTP_200_OK,
        )


class LoginView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        username = (request.data.get("username") or "").strip()
        password = request.data.get("password") or ""
        requested_role = (request.data.get("role") or "").strip().lower()

        if not (email or username) or not password:
            return Response(
                {"error": "Email and password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = None
        if email:
            user = User.objects.filter(email__iexact=email).first()
        elif username:
            user = User.objects.filter(username__iexact=username).first()

        if not user or not user.check_password(password):
            return Response(
                {"error": "Invalid email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        state = getattr(user, "account_state", None)
        if state and state.is_deleted:
            return Response(
                {"error": "This account has been permanently deleted."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if state and not state.is_email_verified:
            return Response(
                {
                    "error": "Please verify your email address before signing in.",
                    "requires_verification": True,
                    "email": user.email,
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if state and state.is_deactivated:
            return Response(
                {
                    "error": "Your account is currently deactivated. Confirm reactivation to restore your CraftConnect account.",
                    "requires_reactivation": True,
                    "email": user.email,
                    "role": determine_user_role(user),
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if not user.is_active:
            return Response(
                {
                    "error": "Your account is inactive or pending verification.",
                    "requires_verification": not (state and state.is_email_verified),
                    "email": user.email,
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        actual_role = determine_user_role(user)
        if requested_role and requested_role in ("customer", "creator") and actual_role != "admin":
            if requested_role != actual_role:
                return Response(
                    {
                        "error": f"This account is registered as a {actual_role}. Please select '{actual_role.title()}' to sign in."
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

        tokens = _issue_jwt_for_user(user, request=request)
        return Response(
            {
                **tokens,
                "user": build_user_payload(user),
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                jti = str(token.get("jti") or "")
                token.blacklist()
                if jti:
                    UserSession.objects.filter(jti=jti, is_active=True).update(
                        is_active=False,
                        revoked_at=timezone.now(),
                    )
            except TokenError:
                pass
        return Response({"message": "Logged out successfully."}, status=status.HTTP_200_OK)


class LogoutAllDevicesView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsVerifiedUser]

    def post(self, request):
        revoke_all_user_tokens(request.user)
        return Response(
            {"message": "Logged out from all devices successfully. All active sessions have been invalidated."},
            status=status.HTTP_200_OK,
        )


class ActiveSessionsView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsVerifiedUser]

    def get(self, request):
        sessions = UserSession.objects.filter(user=request.user)[:10]
        return Response(
            [
                {
                    "id": s.id,
                    "device_label": s.device_label,
                    "ip_address": s.ip_address,
                    "is_active": s.is_active,
                    "created_at": s.created_at,
                    "last_seen_at": s.last_seen_at,
                    "revoked_at": s.revoked_at,
                }
                for s in sessions
            ],
            status=status.HTTP_200_OK,
        )


class DeactivateAccountView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsVerifiedUser]

    def post(self, request):
        user = request.user
        password = request.data.get("password") or ""
        reason = (request.data.get("reason") or "").strip()

        if not password or not user.check_password(password):
            return Response(
                {"error": "Please enter your valid current password to deactivate your account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            state = get_or_create_account_state(user)
            state.is_deactivated = True
            state.deactivated_at = timezone.now()
            state.deactivation_reason = reason
            state.save(update_fields=["is_deactivated", "deactivated_at", "deactivation_reason", "updated_at"])

            user.is_active = False
            user.save(update_fields=["is_active"])
            revoke_all_user_tokens(user)

        return Response(
            {
                "message": "Your account has been temporarily deactivated. Your existing orders, conversations, and records remain preserved.",
                "is_deactivated": True,
            },
            status=status.HTTP_200_OK,
        )


class ReactivateAccountView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        password = request.data.get("password") or ""
        otp = (request.data.get("otp") or "").strip()
        confirm_reactivate = bool(request.data.get("confirm_reactivate"))

        if not email or not password:
            return Response(
                {"error": "Email and password are required to reactivate your account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.filter(email__iexact=email).first()
        if not user or not user.check_password(password):
            return Response({"error": "Invalid email or password."}, status=status.HTTP_401_UNAUTHORIZED)

        state = get_or_create_account_state(user)
        if state.is_deleted:
            return Response(
                {"error": "This account was permanently deleted and cannot be reactivated."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not state.is_deactivated and user.is_active:
            return Response(
                {"error": "This account is already active. Please sign in normally."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not otp and not confirm_reactivate:
            try:
                issue_email_otp(user, user.email, purpose="reactivate")
            except EmailDeliveryError as exc:
                return Response({"error": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
            except Exception:
                return Response(
                    {"error": "Could not send reactivation verification code."},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )
            return Response(
                {
                    "otp_sent": True,
                    "email": user.email,
                    "message": "A 6-digit reactivation OTP has been sent to your email.",
                    "expires_in_seconds": int(getattr(settings, "OTP_EXPIRY_SECONDS", 180)),
                    "resend_cooldown_seconds": int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 30)),
                },
                status=status.HTTP_200_OK,
            )

        if otp:
            _, err = verify_email_otp(user.email, otp, purpose="reactivate")
            if err:
                return Response({"error": err}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            user.is_active = True
            user.save(update_fields=["is_active"])
            state.is_deactivated = False
            state.deactivated_at = None
            state.deactivation_reason = ""
            if not state.is_email_verified:
                state.is_email_verified = True
                state.verified_at = timezone.now()
            state.save(
                update_fields=[
                    "is_deactivated",
                    "deactivated_at",
                    "deactivation_reason",
                    "is_email_verified",
                    "verified_at",
                    "updated_at",
                ]
            )

        create_notification(
            recipient=user,
            notification_type="general",
            title="Account Reactivated",
            message="Welcome back! Your CraftConnect account has been reactivated.",
            link="/profile",
        )

        tokens = _issue_jwt_for_user(user, request=request)
        return Response(
            {
                "message": "Account reactivated successfully.",
                **tokens,
                "user": build_user_payload(user),
            },
            status=status.HTTP_200_OK,
        )


class DeleteAccountPermanentlyView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsVerifiedUser]

    def post(self, request):
        user = request.user
        password = request.data.get("password") or ""
        confirm_text = (request.data.get("confirm_text") or "").strip().upper()
        confirmed = bool(request.data.get("confirm")) or confirm_text == "DELETE"

        if not password or not user.check_password(password):
            return Response(
                {"error": "Password verification is required to permanently delete your account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not confirmed:
            return Response(
                {"error": "Explicit confirmation ('DELETE') is required before permanent account deletion."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        from orders.models import Order
        from complaints.models import Complaint
        from requirements_app.models import Requirement
        from quotations.models import Quotation

        active_orders_count = (
            Order.objects.filter(Q(customer=user) | Q(creator=user))
            .filter(
                status__in=[
                    "pending",
                    "design",
                    "design_review",
                    "production",
                    "ready_for_delivery",
                    "shipped",
                ]
            )
            .count()
        )
        if active_orders_count > 0:
            return Response(
                {
                    "error": (
                        f"You currently have {active_orders_count} in-progress order(s). "
                        "Please complete or cancel active orders before deleting your account."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        open_disputes_count = Complaint.objects.filter(
            user=user, status__in=["Pending", "In Review"]
        ).count()
        if open_disputes_count > 0:
            return Response(
                {
                    "error": (
                        f"You have {open_disputes_count} open support dispute(s). "
                        "Please wait for dispute resolution before deleting your account."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()
        with transaction.atomic():
            # Preserve financial/order/accepted-quotation records while withdrawing open items & anonymizing PII
            Requirement.objects.filter(customer=user, status__in=["open", "quoted"]).update(status="cancelled")
            Quotation.objects.filter(creator=user, status="pending").update(status="rejected")
            Product.objects.filter(creator__user=user).update(is_active=False)

            CreatorProfile.objects.filter(user=user).update(
                name=f"Former Creator #{user.id}",
                specialty="",
                bio="",
                skills="",
                location="",
                avatar="",
                cover="",
                is_verified=False,
            )
            CustomerProfile.objects.filter(user=user).update(
                name=f"Deleted Customer #{user.id}",
                phone="",
                avatar="",
                address="",
                city="",
                state="",
                pincode="",
            )

            state = get_or_create_account_state(user)
            state.is_deleted = True
            state.is_deactivated = True
            state.deleted_at = now
            state.deactivated_at = now
            state.save(update_fields=["is_deleted", "is_deactivated", "deleted_at", "deactivated_at", "updated_at"])

            user.email = f"deleted_{user.id}@anonymized.craftconnect.local"
            user.username = f"deleted_user_{user.id}"
            user.first_name = "Deleted"
            user.last_name = "Account"
            user.is_active = False
            user.set_unusable_password()
            user.save()

            revoke_all_user_tokens(user)

        return Response(
            {
                "message": "Your account has been permanently deleted and personal details anonymized. Legally required transaction records remain safely archived."
            },
            status=status.HTTP_200_OK,
        )


class ForgotPasswordView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        if not email:
            return Response({"error": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({"error": "Please enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email).first()
        if user:
            state = getattr(user, "account_state", None)
            if state and state.is_deleted:
                return Response(
                    {"error": "This account has been permanently deleted."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            remaining = get_resend_cooldown_remaining(email, purpose="password_reset")
            if remaining > 0:
                return Response(
                    {
                        "error": f"Please wait {remaining} seconds before requesting another reset code.",
                        "retry_after": remaining,
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            rate_wait = get_otp_rate_limit_remaining(email, purpose="password_reset")
            if rate_wait > 0:
                return Response(
                    {
                        "error": "Too many password reset OTP requests. Please wait before trying again.",
                        "retry_after": rate_wait,
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS,
                )
            try:
                issue_email_otp(user, user.email, purpose="password_reset")
            except EmailDeliveryError as exc:
                return Response(
                    {"error": str(exc)},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            except Exception:
                return Response(
                    {"error": "Unable to send password reset email at the moment."},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )

        return Response(
            {
                "message": "If an account exists with this email, a 6-digit password reset OTP has been sent.",
                "email": email,
                "expires_in_seconds": int(getattr(settings, "OTP_EXPIRY_SECONDS", 180)),
                "resend_cooldown_seconds": int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 30)),
            },
            status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        otp = (request.data.get("otp") or "").strip()
        password = request.data.get("password") or ""

        if not email or not otp or not password:
            return Response(
                {"error": "Email, OTP, and new password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({"error": "Please enter a valid email address."}, status=status.HTTP_400_BAD_REQUEST)

        if len(password) < 6:
            return Response(
                {"error": "Password must be at least 6 characters long."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            return Response({"error": "Invalid reset request."}, status=status.HTTP_400_BAD_REQUEST)

        state = getattr(user, "account_state", None)
        if state and state.is_deleted:
            return Response(
                {"error": "This account has been permanently deleted."},
                status=status.HTTP_403_FORBIDDEN,
            )

        otp_record, err = verify_email_otp(email, otp, purpose="password_reset")
        if err:
            return Response({"error": err}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(password)
        user.save(update_fields=["password"])
        revoke_all_user_tokens(user)
        return Response({"message": "Password reset successfully. You can now sign in."}, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsVerifiedUser]

    def get(self, request):
        return Response(build_user_payload(request.user), status=status.HTTP_200_OK)

    def patch(self, request):
        return self.put(request)

    def put(self, request):
        user = request.user
        role = determine_user_role(user)

        if "name" in request.data:
            name = (request.data.get("name") or "").strip()
            if not name:
                return Response({"error": "Name cannot be empty."}, status=status.HTTP_400_BAD_REQUEST)
            user.first_name = name[:150]
            user.save(update_fields=["first_name"])

        if role == "creator":
            creator_profile, _ = CreatorProfile.objects.get_or_create(
                user=user,
                defaults={"name": user.get_full_name() or user.username},
            )
            for field in ("name", "specialty", "bio", "skills", "location", "avatar", "cover"):
                if field in request.data:
                    setattr(creator_profile, field, (request.data.get(field) or "").strip())
            creator_profile.save()
        else:
            cust_profile, _ = CustomerProfile.objects.get_or_create(
                user=user,
                defaults={"name": user.get_full_name() or user.username},
            )
            for field in ("name", "phone", "avatar", "address", "city", "state", "pincode"):
                if field in request.data:
                    setattr(cust_profile, field, (request.data.get(field) or "").strip())
            cust_profile.save()

        return Response(build_user_payload(user), status=status.HTTP_200_OK)


class CustomerProfileSelfView(APIView):
    """Customer-only endpoint for reading and updating their own profile."""

    permission_classes = [permissions.IsAuthenticated, IsVerifiedCustomer]

    def get(self, request):
        return Response(build_user_payload(request.user), status=status.HTTP_200_OK)

    def patch(self, request):
        return CurrentUserView().put(request)

    def put(self, request):
        return CurrentUserView().put(request)
