from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from .models import EmailOTP, UserAccountState

User = get_user_model()


class AuthenticationAndOTPTests(APITestCase):
    def _extract_otp_from_mail(self):
        self.assertGreaterEqual(len(mail.outbox), 1)
        body = mail.outbox[-1].body
        for token in body.split():
            if len(token) == 6 and token.isdigit():
                return token
        self.fail(f"Could not find 6-digit OTP in email body: {body}")

    def test_customer_registration_requires_otp_before_login(self):
        res = self.client.post(
            "/api/auth/register/",
            {
                "name": "Alice Customer",
                "email": "alice@example.com",
                "password": "StrongPassword123",
                "role": "customer",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data["requires_verification"])
        self.assertNotIn("access", res.data)

        user = User.objects.get(email="alice@example.com")
        self.assertFalse(user.is_active)
        self.assertFalse(user.account_state.is_email_verified)

        # Unverified user cannot log in
        login_res = self.client.post(
            "/api/auth/login/",
            {"email": "alice@example.com", "password": "StrongPassword123", "role": "customer"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(login_res.data["requires_verification"])

        # Verify OTP
        otp = self._extract_otp_from_mail()
        verify_res = self.client.post(
            "/api/auth/verify-otp/",
            {"email": "alice@example.com", "otp": otp},
            format="json",
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", verify_res.data)
        self.assertEqual(verify_res.data["user"]["role"], "customer")
        self.assertTrue(verify_res.data["user"]["is_email_verified"])

        user.refresh_from_db()
        self.assertTrue(user.is_active)
        self.assertTrue(user.account_state.is_email_verified)

    def test_duplicate_email_prevented_and_wrong_password_rejected(self):
        self.client.post(
            "/api/auth/register/",
            {
                "name": "Bob Creator",
                "email": "bob@example.com",
                "password": "Password123!",
                "role": "creator",
                "specialty": "Pottery",
            },
            format="json",
        )
        otp = self._extract_otp_from_mail()
        self.client.post(
            "/api/auth/verify-otp/",
            {"email": "bob@example.com", "otp": otp},
            format="json",
        )

        # Duplicate registration fails
        dup_res = self.client.post(
            "/api/auth/register/",
            {
                "name": "Bob Clone",
                "email": "bob@example.com",
                "password": "Password123!",
                "role": "customer",
            },
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Wrong password rejected
        bad_login = self.client.post(
            "/api/auth/login/",
            {"email": "bob@example.com", "password": "WrongPassword", "role": "creator"},
            format="json",
        )
        self.assertEqual(bad_login.status_code, status.HTTP_401_UNAUTHORIZED)

        # Wrong role login rejected
        wrong_role = self.client.post(
            "/api/auth/login/",
            {"email": "bob@example.com", "password": "Password123!", "role": "customer"},
            format="json",
        )
        self.assertEqual(wrong_role.status_code, status.HTTP_403_FORBIDDEN)

        # Valid login succeeds
        good_login = self.client.post(
            "/api/auth/login/",
            {"email": "bob@example.com", "password": "Password123!", "role": "creator"},
            format="json",
        )
        self.assertEqual(good_login.status_code, status.HTTP_200_OK)
        self.assertEqual(good_login.data["user"]["role"], "creator")

    def test_otp_expiration_and_resend_cooldown(self):
        self.client.post(
            "/api/auth/register/",
            {
                "name": "Carol",
                "email": "carol@example.com",
                "password": "Password123!",
                "role": "customer",
            },
            format="json",
        )
        otp = self._extract_otp_from_mail()

        # Immediate resend blocked by cooldown
        resend_early = self.client.post(
            "/api/auth/resend-otp/",
            {"email": "carol@example.com"},
            format="json",
        )
        self.assertEqual(resend_early.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        # Expire OTP manually and ensure verification fails
        otp_obj = EmailOTP.objects.get(email="carol@example.com", is_used=False)
        otp_obj.expires_at = timezone.now() - timedelta(minutes=1)
        otp_obj.save()

        expired_res = self.client.post(
            "/api/auth/verify-otp/",
            {"email": "carol@example.com", "otp": otp},
            format="json",
        )
        self.assertEqual(expired_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Backdate created_at so cooldown passes, resend succeeds
        EmailOTP.objects.filter(email="carol@example.com").update(
            created_at=timezone.now() - timedelta(seconds=120)
        )
        resend_ok = self.client.post(
            "/api/auth/resend-otp/",
            {"email": "carol@example.com"},
            format="json",
        )
        self.assertEqual(resend_ok.status_code, status.HTTP_200_OK)

        new_otp = self._extract_otp_from_mail()
        verify_ok = self.client.post(
            "/api/auth/verify-otp/",
            {"email": "carol@example.com", "otp": new_otp},
            format="json",
        )
        self.assertEqual(verify_ok.status_code, status.HTTP_200_OK)

    def test_password_reset_and_logout_blacklist(self):
        self.client.post(
            "/api/auth/register/",
            {
                "name": "Dan",
                "email": "dan@example.com",
                "password": "OldPassword123!",
                "role": "customer",
            },
            format="json",
        )
        otp = self._extract_otp_from_mail()
        verify = self.client.post(
            "/api/auth/verify-otp/",
            {"email": "dan@example.com", "otp": otp},
            format="json",
        )
        refresh_token = verify.data["refresh"]

        # Logout blacklists refresh token
        logout_res = self.client.post("/api/auth/logout/", {"refresh": refresh_token}, format="json")
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)

        refresh_res = self.client.post("/api/auth/token/refresh/", {"refresh": refresh_token}, format="json")
        self.assertEqual(refresh_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Forgot password + reset
        forgot_res = self.client.post("/api/auth/forgot-password/", {"email": "dan@example.com"}, format="json")
        self.assertEqual(forgot_res.status_code, status.HTTP_200_OK)
        reset_otp = self._extract_otp_from_mail()

        reset_res = self.client.post(
            "/api/auth/reset-password/",
            {"email": "dan@example.com", "otp": reset_otp, "password": "NewPassword456!"},
            format="json",
        )
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)

        login_new = self.client.post(
            "/api/auth/login/",
            {"email": "dan@example.com", "password": "NewPassword456!", "role": "customer"},
            format="json",
        )
        self.assertEqual(login_new.status_code, status.HTTP_200_OK)

    def test_deactivate_reactivate_logout_all_and_permanent_delete(self):
        from marketplace.models import CreatorProfile
        from orders.models import Order

        self.client.post(
            "/api/auth/register/",
            {
                "name": "Maya Artisan",
                "email": "maya@example.com",
                "password": "Password123!",
                "role": "creator",
                "specialty": "Textiles",
            },
            format="json",
        )
        otp = self._extract_otp_from_mail()
        self.client.post("/api/auth/verify-otp/", {"email": "maya@example.com", "otp": otp}, format="json")

        # Two separate logins (2 devices)
        dev1 = self.client.post(
            "/api/auth/login/",
            {"email": "maya@example.com", "password": "Password123!", "role": "creator"},
            format="json",
        ).data
        dev2 = self.client.post(
            "/api/auth/login/",
            {"email": "maya@example.com", "password": "Password123!", "role": "creator"},
            format="json",
        ).data

        # Logout from all devices invalidates dev1 AND dev2 tokens
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {dev1['access']}")
        all_out = self.client.post("/api/auth/logout-all/", format="json")
        self.assertEqual(all_out.status_code, status.HTTP_200_OK)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {dev2['access']}")
        me_after = self.client.get("/api/auth/me/")
        self.assertEqual(me_after.status_code, status.HTTP_401_UNAUTHORIZED)

        # Fresh login + deactivate creator hides them from public creator discovery
        fresh = self.client.post(
            "/api/auth/login/",
            {"email": "maya@example.com", "password": "Password123!", "role": "creator"},
            format="json",
        ).data
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {fresh['access']}")
        deact = self.client.post(
            "/api/auth/account/deactivate/",
            {"password": "Password123!", "reason": "Seasonal break"},
            format="json",
        )
        self.assertEqual(deact.status_code, status.HTTP_200_OK)

        self.client.credentials()
        public_creators = self.client.get("/api/marketplace/creators/")
        names = [c["name"] for c in public_creators.data]
        self.assertNotIn("Maya Artisan", names)

        # Login returns requires_reactivation
        blocked = self.client.post(
            "/api/auth/login/",
            {"email": "maya@example.com", "password": "Password123!", "role": "creator"},
            format="json",
        )
        self.assertEqual(blocked.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(blocked.data.get("requires_reactivation"))

        # Request reactivation OTP + confirm reactivation
        req_otp = self.client.post(
            "/api/auth/account/reactivate/",
            {"email": "maya@example.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(req_otp.status_code, status.HTTP_200_OK)
        self.assertTrue(req_otp.data.get("otp_sent"))

        react_otp = self._extract_otp_from_mail()
        react_ok = self.client.post(
            "/api/auth/account/reactivate/",
            {"email": "maya@example.com", "password": "Password123!", "otp": react_otp},
            format="json",
        )
        self.assertEqual(react_ok.status_code, status.HTTP_200_OK)

        public_creators_after = self.client.get("/api/marketplace/creators/")
        self.assertIn("Maya Artisan", [c["name"] for c in public_creators_after.data])

        # Delivered historical order is retained even after permanent deletion
        buyer = User.objects.create_user(username="hist_buyer", email="hbuyer@example.com", password="Password123!")
        maya_user = User.objects.get(email="maya@example.com")
        delivered_order = Order.objects.create(
            customer=buyer, creator=maya_user, total_amount=1500, status="delivered"
        )

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {react_ok.data['access']}")
        del_res = self.client.post(
            "/api/auth/account/delete/",
            {"password": "Password123!", "confirm_text": "DELETE"},
            format="json",
        )
        self.assertEqual(del_res.status_code, status.HTTP_200_OK)
        maya_user.refresh_from_db()
        self.assertTrue(maya_user.account_state.is_deleted)
        self.assertFalse(maya_user.is_active)
        self.assertTrue(Order.objects.filter(id=delivered_order.id).exists())

    def test_role_isolation_on_profile_endpoints(self):
        # Register verified customer
        self.client.post(
            "/api/auth/register/",
            {"name": "Cust Iso", "email": "cust_iso@example.com", "password": "Password123!", "role": "customer"},
            format="json",
        )
        c_otp = self._extract_otp_from_mail()
        cust_tokens = self.client.post(
            "/api/auth/verify-otp/", {"email": "cust_iso@example.com", "otp": c_otp}, format="json"
        ).data

        # Register verified creator
        self.client.post(
            "/api/auth/register/",
            {"name": "Creator Iso", "email": "creat_iso@example.com", "password": "Password123!", "role": "creator"},
            format="json",
        )
        m_otp = self._extract_otp_from_mail()
        creat_tokens = self.client.post(
            "/api/auth/verify-otp/", {"email": "creat_iso@example.com", "otp": m_otp}, format="json"
        ).data

        # Unauthenticated blocked
        self.client.credentials()
        self.assertEqual(self.client.get("/api/auth/customer/profile/").status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get("/api/marketplace/creators/me/").status_code, status.HTTP_401_UNAUTHORIZED)

        # Customer can access /auth/customer/profile/ but is 403 on creator-only /marketplace/creators/me/ and my_crafts
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {cust_tokens['access']}")
        cust_me = self.client.get("/api/auth/customer/profile/")
        self.assertEqual(cust_me.status_code, status.HTTP_200_OK)
        self.assertEqual(cust_me.data["role"], "customer")
        self.assertEqual(self.client.get("/api/marketplace/creators/me/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/marketplace/products/my_crafts/").status_code, status.HTTP_403_FORBIDDEN)

        # Creator can access /marketplace/creators/me/ but is 403 on customer-only /auth/customer/profile/
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {creat_tokens['access']}")
        creat_me = self.client.get("/api/marketplace/creators/me/")
        self.assertEqual(creat_me.status_code, status.HTTP_200_OK)
        self.assertEqual(creat_me.data["name"], "Creator Iso")
        self.assertEqual(self.client.get("/api/auth/customer/profile/").status_code, status.HTTP_403_FORBIDDEN)

    def test_argon2_hashing_3min_expiry_otp_reuse_invalidation_and_rate_limit(self):
        res = self.client.post(
            "/api/auth/register/",
            {
                "name": "Ravi Creator",
                "email": "ravi@example.com",
                "password": "StrongPassword123!",
                "role": "creator",
                "specialty": "Bamboo Craft",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["expires_in_seconds"], 180)
        self.assertEqual(res.data["resend_cooldown_seconds"], 30)

        user = User.objects.get(email="ravi@example.com")
        self.assertTrue(user.password.startswith("argon2"))

        first_otp = self._extract_otp_from_mail()
        otp_row = EmailOTP.objects.get(email="ravi@example.com", is_used=False)
        self.assertNotIn(first_otp, otp_row.otp_hash)
        delta_secs = (otp_row.expires_at - otp_row.created_at).total_seconds()
        self.assertGreaterEqual(delta_secs, 178)
        self.assertLessEqual(delta_secs, 182)

        # Wrong OTP rejected with remaining attempt count
        bad_otp_res = self.client.post(
            "/api/auth/verify-otp/",
            {"email": "ravi@example.com", "otp": "000000"},
            format="json",
        )
        self.assertEqual(bad_otp_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("attempt", bad_otp_res.data["error"].lower())

        # Cooldown 30s blocks early resend, passes after 31s
        EmailOTP.objects.filter(email="ravi@example.com").update(
            created_at=timezone.now() - timedelta(seconds=31)
        )
        resend_res = self.client.post(
            "/api/auth/resend-otp/",
            {"email": "ravi@example.com"},
            format="json",
        )
        self.assertEqual(resend_res.status_code, status.HTTP_200_OK)
        self.assertEqual(resend_res.data["expires_in_seconds"], 180)
        self.assertEqual(resend_res.data["resend_cooldown_seconds"], 30)
        second_otp = self._extract_otp_from_mail()

        # First OTP is invalidated once new OTP is issued
        if first_otp != second_otp:
            old_otp_res = self.client.post(
                "/api/auth/verify-otp/",
                {"email": "ravi@example.com", "otp": first_otp},
                format="json",
            )
            self.assertEqual(old_otp_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid second OTP activates creator once
        ok_res = self.client.post(
            "/api/auth/verify-otp/",
            {"email": "ravi@example.com", "otp": second_otp},
            format="json",
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_res.data["user"]["role"], "creator")

        # Reusing already consumed OTP fails
        reuse_res = self.client.post(
            "/api/auth/verify-otp/",
            {"email": "ravi@example.com", "otp": second_otp},
            format="json",
        )
        self.assertEqual(reuse_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Password reset revokes previous JWT access token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {ok_res.data['access']}")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, status.HTTP_200_OK)
        self.client.credentials()

        fp_res = self.client.post("/api/auth/forgot-password/", {"email": "ravi@example.com"}, format="json")
        self.assertEqual(fp_res.status_code, status.HTTP_200_OK)
        reset_otp = self._extract_otp_from_mail()

        rp_res = self.client.post(
            "/api/auth/reset-password/",
            {"email": "ravi@example.com", "otp": reset_otp, "password": "BrandNewPassword99!"},
            format="json",
        )
        self.assertEqual(rp_res.status_code, status.HTTP_200_OK)

        # Old token issued before password reset is revoked
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {ok_res.data['access']}")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, status.HTTP_401_UNAUTHORIZED)
        self.client.credentials()

        # Login with new password works; role mismatch rejected
        wrong_role = self.client.post(
            "/api/auth/login/",
            {"email": "ravi@example.com", "password": "BrandNewPassword99!", "role": "customer"},
            format="json",
        )
        self.assertEqual(wrong_role.status_code, status.HTTP_403_FORBIDDEN)
        good_login = self.client.post(
            "/api/auth/login/",
            {"email": "ravi@example.com", "password": "BrandNewPassword99!", "role": "creator"},
            format="json",
        )
        self.assertEqual(good_login.status_code, status.HTTP_200_OK)

        # OTP rate-limit blocks more than 5 OTPs per window even when cooldown elapsed
        for idx in range(4):
            EmailOTP.objects.filter(email="ravi@example.com", purpose="password_reset").update(
                created_at=timezone.now() - timedelta(seconds=40)
            )
            r = self.client.post("/api/auth/forgot-password/", {"email": "ravi@example.com"}, format="json")
            self.assertEqual(r.status_code, status.HTTP_200_OK)
        EmailOTP.objects.filter(email="ravi@example.com", purpose="password_reset").update(
            created_at=timezone.now() - timedelta(seconds=40)
        )
        rate_limited = self.client.post("/api/auth/forgot-password/", {"email": "ravi@example.com"}, format="json")
        self.assertEqual(rate_limited.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_failed_email_delivery_rolls_back_registration_and_blocks_console_fallback(self):
        with override_settings(EMAIL_BACKEND="django.core.mail.backends.console.EmailBackend"):
            fail_res = self.client.post(
                "/api/auth/register/",
                {
                    "name": "No Mail User",
                    "email": "nomail@example.com",
                    "password": "Password123!",
                    "role": "customer",
                },
                format="json",
            )
            self.assertEqual(fail_res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
            self.assertIn("not configured", fail_res.data["error"].lower())
            self.assertFalse(User.objects.filter(email="nomail@example.com").exists())
            self.assertFalse(EmailOTP.objects.filter(email="nomail@example.com").exists())

    def test_html_escaped_from_email_normalized_and_message_construction_verified(self):
        from django.core.mail.message import sanitize_address
        from accounts.services import build_validated_otp_email_message, resolve_valid_from_email

        with override_settings(
            DEFAULT_FROM_EMAIL="CraftConnect &lt;sender@example.com&gt;",
            EMAIL_HOST_USER="sender@example.com",
        ):
            resolved = resolve_valid_from_email()
            self.assertEqual(resolved, "CraftConnect <sender@example.com>")
            sanitize_address(resolved, "utf-8")

            for purpose in ("register", "login", "password_reset", "reactivate"):
                msg = build_validated_otp_email_message("buyer@example.com", "123456", purpose=purpose)
                self.assertEqual(msg.from_email, "CraftConnect <sender@example.com>")
                self.assertEqual(msg.to, ["buyer@example.com"])
                raw_mime = msg.message().as_string()
                self.assertIn("123456", raw_mime)
                self.assertIn("From: CraftConnect <sender@example.com>", raw_mime)
