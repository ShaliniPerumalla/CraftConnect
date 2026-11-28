import uuid
from decimal import Decimal
from django.conf import settings
from django.db import models

from orders.models import Order


class PaymentTransaction(models.Model):
    STATUS_CHOICES = (
        ("created", "Created"),
        ("pending", "Pending"),
        ("authorized", "Authorized"),
        ("captured", "Completed"),
        ("failed", "Failed"),
        ("cancelled", "Cancelled"),
        ("refunded", "Refunded"),
    )

    PAYOUT_STATUS_CHOICES = (
        ("pending", "Pending Settlement"),
        ("available", "Available Balance"),
        ("paid_out", "Paid Out"),
        ("refunded", "Reversed / Refunded"),
    )

    transaction_id = models.CharField(max_length=64, unique=True, editable=False, db_index=True)
    order = models.ForeignKey(
        Order,
        on_delete=models.PROTECT,
        related_name="payment_transactions",
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="payments_made",
    )
    creator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="payments_received",
    )
    gateway = models.CharField(max_length=32, default="razorpay")
    gateway_order_id = models.CharField(max_length=120, unique=True, null=True, blank=True, db_index=True)
    gateway_payment_id = models.CharField(max_length=120, unique=True, null=True, blank=True, db_index=True)
    gateway_signature = models.CharField(max_length=255, blank=True)
    idempotency_key = models.CharField(max_length=120, unique=True, null=True, blank=True)

    amount = models.DecimalField(max_digits=10, decimal_places=2)
    platform_fee = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    creator_payout_amount = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("0.00"))
    currency = models.CharField(max_length=10, default="INR")
    payment_method = models.CharField(max_length=50, blank=True, default="razorpay")

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="created", db_index=True)
    payout_status = models.CharField(max_length=20, choices=PAYOUT_STATUS_CHOICES, default="pending", db_index=True)
    failure_reason = models.TextField(blank=True)
    refund_id = models.CharField(max_length=120, blank=True)
    gateway_metadata = models.JSONField(default=dict, blank=True)

    verified_at = models.DateTimeField(null=True, blank=True)
    refunded_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["customer", "status"]),
            models.Index(fields=["creator", "status"]),
            models.Index(fields=["order", "status"]),
        ]

    def save(self, *args, **kwargs):
        if not self.transaction_id:
            self.transaction_id = f"PAY-{uuid.uuid4().hex[:10].upper()}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.transaction_id} ({self.status}) - ₹{self.amount}"
