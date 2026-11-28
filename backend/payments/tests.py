import hashlib
import hmac
import json
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from orders.models import Order
from payments.models import PaymentTransaction
from notifications.models import Notification

User = get_user_model()


@override_settings(
    RAZORPAY_KEY_ID="rzp_test_craft123",
    RAZORPAY_KEY_SECRET="rzp_secret_craft999",
    RAZORPAY_WEBHOOK_SECRET="rzp_wh_secret_888",
    RAZORPAY_PLATFORM_FEE_PERCENT="5.0",
)
class RazorpayPaymentTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.customer = User.objects.create_user(
            username="pay_cust",
            email="pay_cust@test.com",
            password="StrongPassword1!",
            first_name="Pay Customer",
        )
        self.creator = User.objects.create_user(
            username="pay_creator",
            email="pay_creator@test.com",
            password="StrongPassword1!",
            first_name="Pay Creator",
        )
        self.other_customer = User.objects.create_user(
            username="other_cust",
            email="other_cust@test.com",
            password="StrongPassword1!",
        )
        self.order = Order.objects.create(
            customer=self.customer,
            creator=self.creator,
            total_amount=Decimal("2000.00"),
            delivery_fee=Decimal("0.00"),
            payment_status="Pending",
            status="pending",
        )

    @patch("payments.services.requests.post")
    @patch("payments.services.requests.get")
    def test_create_verify_and_earnings_flow(self, mock_get, mock_post):
        mock_post.return_value.status_code = 200
        mock_post.return_value.json.return_value = {
            "id": "order_RpMock123",
            "amount": 200000,
            "currency": "INR",
            "status": "created",
        }
        mock_get.return_value.status_code = 200
        mock_get.return_value.json.return_value = {
            "id": "pay_RpMock999",
            "amount": 200000,
            "currency": "INR",
            "status": "captured",
            "method": "upi",
            "vpa": "customer@upi",
        }

        # Unauthorized user cannot create payment order for another customer's order
        self.client.force_authenticate(user=self.other_customer)
        unauth_resp = self.client.post("/api/payments/create-order/", {"order_id": self.order.id}, format="json")
        self.assertEqual(unauth_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Customer initiates payment order (server calculates amount = 2000.00 -> 200000 paise)
        self.client.force_authenticate(user=self.customer)
        create_resp = self.client.post("/api/payments/create-order/", {"order_id": self.order.id}, format="json")
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_resp.data["gateway_order_id"], "order_RpMock123")
        self.assertEqual(create_resp.data["amount_paise"], 200000)

        # Reject invalid signature
        bad_verify = self.client.post(
            "/api/payments/verify/",
            {
                "razorpay_order_id": "order_RpMock123",
                "razorpay_payment_id": "pay_RpMock999",
                "razorpay_signature": "bad_sig_000",
            },
            format="json",
        )
        self.assertEqual(bad_verify.status_code, status.HTTP_400_BAD_REQUEST)
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, "Pending")

        # Re-create (idempotent reuse or fresh created order after failure -> new created txn needed)
        mock_post.return_value.json.return_value["id"] = "order_RpMock124"
        create_resp2 = self.client.post("/api/payments/create-order/", {"order_id": self.order.id}, format="json")
        self.assertEqual(create_resp2.status_code, status.HTTP_201_CREATED)

        # Compute valid Razorpay HMAC-SHA256 signature
        valid_sig = hmac.new(
            b"rzp_secret_craft999",
            b"order_RpMock124|pay_RpMock999",
            hashlib.sha256,
        ).hexdigest()

        ok_verify = self.client.post(
            "/api/payments/verify/",
            {
                "razorpay_order_id": "order_RpMock124",
                "razorpay_payment_id": "pay_RpMock999",
                "razorpay_signature": valid_sig,
            },
            format="json",
        )
        self.assertEqual(ok_verify.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_verify.data["transaction"]["status"], "captured")
        self.assertEqual(ok_verify.data["transaction"]["payment_method"], "upi")

        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, "Paid")

        # Notifications generated for BOTH customer and creator only
        self.assertTrue(
            Notification.objects.filter(recipient=self.customer, notification_type="payment_completed").exists()
        )
        self.assertTrue(
            Notification.objects.filter(recipient=self.creator, notification_type="payment_completed").exists()
        )
        self.assertFalse(Notification.objects.filter(recipient=self.other_customer).exists())

        # Creator earnings endpoint returns accurate totals & fee deduction (2000 - 5% = 1900)
        from marketplace.models import CreatorProfile

        CreatorProfile.objects.create(user=self.creator, name="Pay Creator Studio")
        self.client.force_authenticate(user=self.creator)
        earn_resp = self.client.get("/api/payments/creator-earnings/")
        self.assertEqual(earn_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(earn_resp.data["summary"]["total_earnings"], 1900.0)
        self.assertEqual(earn_resp.data["summary"]["platform_fee_total"], 100.0)

        # Customer cannot access creator earnings
        self.client.force_authenticate(user=self.customer)
        self.assertEqual(self.client.get("/api/payments/creator-earnings/").status_code, status.HTTP_403_FORBIDDEN)

        # Duplicate verification returns 200 idempotently without creating second capture
        dup_verify = self.client.post(
            "/api/payments/verify/",
            {
                "razorpay_order_id": "order_RpMock124",
                "razorpay_payment_id": "pay_RpMock999",
                "razorpay_signature": valid_sig,
            },
            format="json",
        )
        self.assertEqual(dup_verify.status_code, status.HTTP_200_OK)
        self.assertEqual(PaymentTransaction.objects.filter(order=self.order, status="captured").count(), 1)

    @patch("payments.services.requests.post")
    def test_webhook_signature_and_refund_processing(self, mock_post):
        mock_post.return_value.status_code = 200
        mock_post.return_value.json.return_value = {"id": "order_RpWH1", "amount": 200000, "currency": "INR"}

        self.client.force_authenticate(user=self.customer)
        self.client.post("/api/payments/create-order/", {"order_id": self.order.id}, format="json")

        webhook_payload = json.dumps(
            {
                "event": "payment.captured",
                "payload": {
                    "payment": {
                        "entity": {
                            "id": "pay_WH_777",
                            "order_id": "order_RpWH1",
                            "method": "card",
                            "status": "captured",
                        }
                    }
                },
            }
        ).encode("utf-8")

        # Reject invalid webhook signature
        bad_wh = self.client.post(
            "/api/payments/webhook/razorpay/",
            data=webhook_payload,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE="invalid_wh_sig",
        )
        self.assertEqual(bad_wh.status_code, status.HTTP_403_FORBIDDEN)

        # Accept valid HMAC webhook signature
        valid_wh_sig = hmac.new(b"rzp_wh_secret_888", webhook_payload, hashlib.sha256).hexdigest()
        ok_wh = self.client.post(
            "/api/payments/webhook/razorpay/",
            data=webhook_payload,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=valid_wh_sig,
        )
        self.assertEqual(ok_wh.status_code, status.HTTP_200_OK)
        self.order.refresh_from_db()
        self.assertEqual(self.order.payment_status, "Paid")
