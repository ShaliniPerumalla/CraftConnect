import html
import logging
import re
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.mail import EmailMessage, get_connection, send_mail
from django.core.mail.message import sanitize_address
from django.db import transaction
from django.utils import timezone

from .models import CustomerProfile, EmailOTP, UserAccountState, UserSession
from marketplace.models import CreatorProfile

logger = logging.getLogger(__name__)


class EmailDeliveryError(Exception):
    """Raised when the configured email transport fails or is not configured."""
    pass


def determine_user_role(user):
    if user.is_superuser or user.is_staff:
        return "admin"
    state = getattr(user, "account_state", None)
    if state and state.role:
        return state.role
    if CreatorProfile.objects.filter(user=user).exists():
        return "creator"
    return "customer"


def get_or_create_account_state(user, default_role=None, default_verified=None):
    role = default_role or determine_user_role(user)
    verified = user.is_active if default_verified is None else default_verified
    state, created = UserAccountState.objects.get_or_create(
        user=user,
        defaults={
            "role": role,
            "is_email_verified": verified,
            "verified_at": timezone.now() if verified else None,
        },
    )
    user.account_state = state
    return state


def is_user_verified(user):
    if not user or not user.is_authenticated or not user.is_active:
        return False
    state = getattr(user, "account_state", None)
    if state is not None:
        if state.is_deactivated or state.is_deleted:
            return False
        return bool(state.is_email_verified)
    return bool(user.is_active)


def record_user_session(user, refresh_token=None, request=None):
    jti = ""
    if refresh_token is not None:
        try:
            jti = str(refresh_token.get("jti") or "")
        except Exception:
            jti = ""
    ua = ""
    ip = ""
    if request is not None:
        ua = (request.META.get("HTTP_USER_AGENT") or "")[:190]
        ip = (
            request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[0].strip()
            or request.META.get("REMOTE_ADDR", "")
        )[:64]
    return UserSession.objects.create(
        user=user,
        jti=jti,
        device_label=ua or "Web Browser",
        ip_address=ip,
        is_active=True,
    )


def revoke_all_user_tokens(user):
    """Invalidate every active access/refresh JWT and mark active sessions revoked."""
    now = timezone.now()
    state = get_or_create_account_state(user)
    state.token_version = (state.token_version or 1) + 1
    state.tokens_valid_after = now
    state.save(update_fields=["token_version", "tokens_valid_after", "updated_at"])

    UserSession.objects.filter(user=user, is_active=True).update(
        is_active=False,
        revoked_at=now,
    )

    try:
        from rest_framework_simplejwt.token_blacklist.models import (
            BlacklistedToken,
            OutstandingToken,
        )

        for outstanding in OutstandingToken.objects.filter(user=user):
            BlacklistedToken.objects.get_or_create(token=outstanding)
    except Exception:
        pass


def build_user_payload(user):
    role = determine_user_role(user)
    state = getattr(user, "account_state", None)
    is_verified = state.is_email_verified if state else bool(user.is_active)

    payload = {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "role": role,
        "is_email_verified": is_verified,
        "is_deactivated": bool(state.is_deactivated) if state else False,
        "is_deleted": bool(state.is_deleted) if state else False,
        "first_name": user.first_name,
        "last_name": user.last_name,
    }

    if role == "creator":
        creator_profile, _ = CreatorProfile.objects.get_or_create(
            user=user,
            defaults={"name": user.get_full_name() or user.username},
        )
        payload.update(
            {
                "name": creator_profile.name or user.get_full_name() or user.username,
                "specialty": creator_profile.specialty,
                "bio": creator_profile.bio,
                "skills": creator_profile.skills,
                "location": creator_profile.location,
                "avatar": creator_profile.avatar,
                "cover": creator_profile.cover,
                "rating": float(creator_profile.rating),
                "reviews_count": creator_profile.reviews_count,
                "creator_id": creator_profile.id,
            }
        )
    else:
        cust_profile, _ = CustomerProfile.objects.get_or_create(
            user=user,
            defaults={"name": user.get_full_name() or user.username},
        )
        payload.update(
            {
                "name": cust_profile.name or user.get_full_name() or user.username,
                "phone": cust_profile.phone,
                "avatar": cust_profile.avatar,
                "address": cust_profile.address,
                "city": cust_profile.city,
                "state": cust_profile.state,
                "pincode": cust_profile.pincode,
            }
        )

    return payload


def _assert_email_delivery_ready():
    backend = getattr(settings, "EMAIL_BACKEND", "")
    # Test suite uses locmem (and filebased is explicit dev capture).
    if backend in (
        "django.core.mail.backends.locmem.EmailBackend",
        "django.core.mail.backends.filebased.EmailBackend",
    ):
        return

    if backend == "django.core.mail.backends.console.EmailBackend":
        raise EmailDeliveryError(
            "Email service is not configured. Add EMAIL_HOST, EMAIL_HOST_USER, and EMAIL_HOST_PASSWORD in backend/.env."
        )

    if backend == "django.core.mail.backends.smtp.EmailBackend":
        missing = []
        if not getattr(settings, "EMAIL_HOST", ""):
            missing.append("EMAIL_HOST")
        if not getattr(settings, "EMAIL_HOST_USER", ""):
            missing.append("EMAIL_HOST_USER")
        if not getattr(settings, "EMAIL_HOST_PASSWORD", ""):
            missing.append("EMAIL_HOST_PASSWORD")
        if missing:
            raise EmailDeliveryError(
                f"SMTP configuration is incomplete ({', '.join(missing)} missing in backend/.env)."
            )


def resolve_valid_from_email():
    """Normalize and RFC-validate the sender address before invoking SMTP."""
    candidates = [
        getattr(settings, "DEFAULT_FROM_EMAIL", ""),
        getattr(settings, "EMAIL_HOST_USER", ""),
        "noreply@craftconnect.local",
    ]
    last_error = None
    for raw in candidates:
        cleaned = html.unescape(str(raw or "")).strip().strip('"').strip("'")
        if not cleaned:
            continue
        try:
            sanitize_address(cleaned, "utf-8")
            return cleaned
        except ValueError as exc:
            last_error = exc
    raise EmailDeliveryError(
        f"Invalid sender email address configuration (DEFAULT_FROM_EMAIL): {last_error}"
    )


def build_otp_email_content(email, otp_code, purpose="register"):
    expiry_seconds = int(getattr(settings, "OTP_EXPIRY_SECONDS", 180))
    expiry_minutes = max(1, expiry_seconds // 60)
    unit = "minute" if expiry_minutes == 1 else "minutes"
    if purpose == "password_reset":
        subject = "CraftConnect Password Reset OTP"
        body = (
            f"Your CraftConnect password reset verification code is: {otp_code}\n\n"
            f"This code expires in {expiry_minutes} {unit}. "
            "If you did not request a password reset, please ignore this email."
        )
    elif purpose == "login":
        subject = "CraftConnect Login Verification Code"
        body = (
            f"Your CraftConnect login verification code is: {otp_code}\n\n"
            f"This code expires in {expiry_minutes} {unit}."
        )
    elif purpose == "reactivate":
        subject = "CraftConnect Account Reactivation Code"
        body = (
            f"Your CraftConnect account reactivation verification code is: {otp_code}\n\n"
            f"This code expires in {expiry_minutes} {unit}. "
            "Enter this code to restore your account access."
        )
    else:
        subject = "Verify Your CraftConnect Email Address"
        body = (
            f"Welcome to CraftConnect!\n\n"
            f"Your email verification code is: {otp_code}\n\n"
            f"This code expires in {expiry_minutes} {unit}. "
            "Enter this code on the verification screen to activate your account."
        )
    return subject, body


def build_validated_otp_email_message(email, otp_code, purpose="register"):
    """Construct and validate the MIME email headers and addresses without sending."""
    from_email = resolve_valid_from_email()
    recipient = str(email or "").strip()
    try:
        sanitize_address(recipient, "utf-8")
    except ValueError as exc:
        raise EmailDeliveryError(f"Invalid recipient email address: {exc}") from exc

    subject, body = build_otp_email_content(recipient, otp_code, purpose=purpose)
    msg = EmailMessage(
        subject=subject,
        body=body,
        from_email=from_email,
        to=[recipient],
    )
    msg.message()
    return msg


def verify_email_service_connection():
    """Verify sender/message construction & SMTP server handshake without sending any email."""
    backend = getattr(settings, "EMAIL_BACKEND", "")
    info = {
        "backend": backend,
        "host": getattr(settings, "EMAIL_HOST", ""),
        "port": getattr(settings, "EMAIL_PORT", 587),
        "use_tls": getattr(settings, "EMAIL_USE_TLS", True),
        "use_ssl": getattr(settings, "EMAIL_USE_SSL", False),
        "from_email": getattr(settings, "DEFAULT_FROM_EMAIL", ""),
        "configured": False,
        "connection_ok": False,
        "error": None,
    }
    try:
        _assert_email_delivery_ready()
        valid_from = resolve_valid_from_email()
        info["from_email"] = valid_from
        # Validate MIME & address sanitization in memory without sending any email
        sample_recipient = getattr(settings, "EMAIL_HOST_USER", "") or "check@example.com"
        build_validated_otp_email_message(sample_recipient, "000000", purpose="register")
        info["configured"] = True
    except EmailDeliveryError as exc:
        info["error"] = str(exc)
        return info

    if backend != "django.core.mail.backends.smtp.EmailBackend":
        info["connection_ok"] = True
        return info

    conn = None
    try:
        conn = get_connection(fail_silently=False)
        opened = conn.open()
        if not opened or getattr(conn, "connection", None) is None:
            raise EmailDeliveryError("Could not establish SMTP connection.")
        status_code, _ = conn.connection.noop()
        if int(status_code) >= 400:
            raise EmailDeliveryError(f"SMTP NOOP returned status {status_code}.")
        info["connection_ok"] = True
    except Exception as exc:
        info["error"] = f"{type(exc).__name__}: {exc}"
    finally:
        if conn is not None:
            try:
                conn.close()
            except Exception:
                pass
    return info


def send_otp_email(email, otp_code, purpose="register"):
    _assert_email_delivery_ready()
    msg = build_validated_otp_email_message(email, otp_code, purpose=purpose)

    try:
        sent_count = send_mail(
            subject=msg.subject,
            message=msg.body,
            from_email=msg.from_email,
            recipient_list=msg.to,
            fail_silently=False,
        )
        if not sent_count:
            raise EmailDeliveryError("Email provider rejected delivery (0 messages sent).")
    except EmailDeliveryError:
        raise
    except Exception as exc:
        logger.error("OTP email delivery failed for purpose=%s: %s", purpose, type(exc).__name__)
        raise EmailDeliveryError(
            f"Failed to send OTP email ({type(exc).__name__}). Please verify SMTP host, credentials, and network access."
        ) from exc


def get_resend_cooldown_remaining(email, purpose="register"):
    cooldown = int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 30))
    latest = (
        EmailOTP.objects.filter(email__iexact=email, purpose=purpose)
        .order_by("-created_at")
        .first()
    )
    if not latest:
        return 0
    elapsed = (timezone.now() - latest.created_at).total_seconds()
    remaining = int(cooldown - elapsed)
    return max(0, remaining)


def get_otp_rate_limit_remaining(email, purpose="register"):
    max_requests = int(getattr(settings, "OTP_MAX_REQUESTS_PER_WINDOW", 5))
    window_seconds = int(getattr(settings, "OTP_RATE_LIMIT_WINDOW_SECONDS", 900))
    window_start = timezone.now() - timedelta(seconds=window_seconds)
    recent_qs = EmailOTP.objects.filter(
        email__iexact=email,
        purpose=purpose,
        created_at__gte=window_start,
    ).order_by("created_at")
    if recent_qs.count() < max_requests:
        return 0
    oldest = recent_qs.first()
    elapsed = (timezone.now() - oldest.created_at).total_seconds()
    return max(1, int(window_seconds - elapsed))


def issue_email_otp(user, email, purpose="register"):
    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expiry_seconds = int(getattr(settings, "OTP_EXPIRY_SECONDS", 180))

    with transaction.atomic():
        EmailOTP.objects.filter(
            email__iexact=email, purpose=purpose, is_used=False
        ).update(is_used=True)

        otp_record = EmailOTP.objects.create(
            user=user,
            email=email,
            purpose=purpose,
            otp_hash=make_password(otp_code),
            expires_at=timezone.now() + timedelta(seconds=expiry_seconds),
        )
        send_otp_email(email, otp_code, purpose=purpose)
        return otp_record


def verify_email_otp(email, otp_code, purpose="register"):
    normalized_code = str(otp_code or "").strip()
    if not re.fullmatch(r"\d{6}", normalized_code):
        return None, "Please enter a valid 6-digit numeric OTP code."

    otp_record = (
        EmailOTP.objects.filter(
            email__iexact=email,
            purpose=purpose,
            is_used=False,
        )
        .order_by("-created_at")
        .first()
    )

    if not otp_record:
        return None, "No active verification code found. Please request a new OTP."

    if timezone.now() > otp_record.expires_at:
        otp_record.is_used = True
        otp_record.save(update_fields=["is_used"])
        return None, "Verification code has expired. Please request a new OTP."

    if otp_record.attempts >= otp_record.max_attempts:
        otp_record.is_used = True
        otp_record.save(update_fields=["is_used"])
        return None, "Too many failed attempts. Please request a new OTP."

    if not check_password(normalized_code, otp_record.otp_hash):
        otp_record.attempts += 1
        if otp_record.attempts >= otp_record.max_attempts:
            otp_record.is_used = True
        otp_record.save(update_fields=["attempts", "is_used"])
        remaining = max(0, otp_record.max_attempts - otp_record.attempts)
        if remaining == 0:
            return None, "Invalid verification code. Maximum attempts reached; please request a new OTP."
        return None, f"Invalid verification code. {remaining} attempt(s) remaining."

    otp_record.is_used = True
    otp_record.save(update_fields=["is_used"])
    return otp_record, None
