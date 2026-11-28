from decimal import Decimal
import json

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsVerifiedCreator, IsVerifiedUser
from notifications.services import create_notification
from orders.models import Order, OrderStatusHistory

from .models import PaymentTransaction
from .serializers import PaymentTransactionSerializer
from .services import (
    calculate_fee_split,
    create_razorpay_order,
    fetch_razorpay_payment,
    get_gateway_credentials,
    is_gateway_configured,
    verify_razorpay_signature,
    verify_razorpay_webhook_signature,
)


def _finalize_captured_payment(txn, gateway_payment_id, signature="", method="razorpay", metadata=None):
    """Idempotently capture a verified payment and update order + notifications."""
    if txn.status == "captured":
        return txn

    now = timezone.now()
    fee, creator_share = calculate_fee_split(txn.amount)
    txn.gateway_payment_id = gateway_payment_id
    if signature:
        txn.gateway_signature = signature
    if method:
        txn.payment_method = method[:50]
    txn.platform_fee = fee
    txn.creator_payout_amount = creator_share
    txn.status = "captured"
    txn.payout_status = "available"
    txn.verified_at = now
    txn.failure_reason = ""
    if metadata and isinstance(metadata, dict):
        # Store only safe non-sensitive transaction summary fields
        safe_keys = ("id", "entity", "amount", "currency", "status", "method", "bank", "wallet", "vpa")
        txn.gateway_metadata = {k: metadata.get(k) for k in safe_keys if k in metadata}
    txn.save()

    order = txn.order
    order.payment_status = "Paid"
    if not order.production_stage:
        order.production_stage = "order_confirmed"
    order.save(update_fields=["payment_status", "production_stage", "updated_at"])

    OrderStatusHistory.objects.create(
        order=order,
        from_status=order.status,
        to_status=order.status,
        changed_by=txn.customer,
        notes=f"Online payment verified ({txn.transaction_id} / {txn.payment_method.upper()})",
    )

    create_notification(
        recipient=txn.customer,
        notification_type="payment_completed",
        title="Payment Confirmed",
        message=f"Payment of ₹{txn.amount} for Order {order.order_number} succeeded (Ref: {txn.transaction_id}).",
        link=f"/orders/{order.id}",
        related_order_id=order.id,
    )
    create_notification(
        recipient=txn.creator,
        notification_type="payment_completed",
        title="Payment Received for Order",
        message=f"Customer completed payment of ₹{txn.amount} for Order {order.order_number}. You can begin work and update production stages.",
        link="/creator-dashboard?tab=earnings",
        related_order_id=order.id,
    )
    return txn


class PaymentGatewayConfigView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        key_id, _, _ = get_gateway_credentials()
        configured = is_gateway_configured()
        return Response(
            {
                "gateway": "razorpay",
                "configured": configured,
                "key_id": key_id if configured else "",
                "currency": "INR",
                "supported_methods": ["UPI", "Debit Card", "Credit Card", "Net Banking"],
            },
            status=status.HTTP_200_OK,
        )


class CreatePaymentOrderView(APIView):
    permission_classes = [IsVerifiedUser]

    def post(self, request):
        order_id = request.data.get("order_id") or request.data.get("order")
        if not order_id:
            return Response({"error": "Order ID is required."}, status=status.HTTP_400_BAD_REQUEST)

        order = (
            Order.objects.filter(id=order_id).select_related("customer", "creator").first()
            if str(order_id).isdigit()
            else Order.objects.filter(order_number=order_id).select_related("customer", "creator").first()
        )
        if not order:
            return Response({"error": "Order not found."}, status=status.HTTP_404_NOT_FOUND)

        if order.customer != request.user:
            return Response({"error": "You can only pay for your own orders."}, status=status.HTTP_403_FORBIDDEN)

        if order.status == "cancelled":
            return Response({"error": "Cancelled orders cannot be paid."}, status=status.HTTP_400_BAD_REQUEST)

        if (order.payment_status or "").lower() == "paid":
            return Response({"error": "This order has already been paid."}, status=status.HTTP_400_BAD_REQUEST)

        if order.total_amount is None or Decimal(str(order.total_amount)) <= 0:
            return Response({"error": "Order amount must be greater than zero."}, status=status.HTTP_400_BAD_REQUEST)

        creator_state = getattr(order.creator, "account_state", None)
        if creator_state and creator_state.is_deleted:
            return Response(
                {"error": "This creator account is no longer active."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not is_gateway_configured():
            return Response(
                {
                    "error": "Online payment gateway is not configured on this server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend .env.",
                    "requires_gateway_config": True,
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        key_id, _, _ = get_gateway_credentials()

        with transaction.atomic():
            # Prevent duplicate uncaptured order creation for the same order
            existing = (
                PaymentTransaction.objects.select_for_update()
                .filter(order=order, status="created", gateway_order_id__isnull=False)
                .order_by("-created_at")
                .first()
            )
            if existing and Decimal(str(existing.amount)) == Decimal(str(order.total_amount)):
                txn = existing
            else:
                try:
                    rp_order = create_razorpay_order(
                        amount_inr=order.total_amount,
                        receipt=order.order_number,
                        notes={
                            "craftconnect_order_id": str(order.id),
                            "order_number": order.order_number,
                            "customer_id": str(request.user.id),
                        },
                    )
                except ValueError as exc:
                    return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
                except Exception:
                    return Response(
                        {"error": "Unable to initiate Razorpay payment order at this moment."},
                        status=status.HTTP_502_BAD_GATEWAY,
                    )

                fee, creator_share = calculate_fee_split(order.total_amount)
                txn = PaymentTransaction.objects.create(
                    order=order,
                    customer=order.customer,
                    creator=order.creator,
                    gateway="razorpay",
                    gateway_order_id=rp_order["id"],
                    idempotency_key=f"{order.id}:{rp_order['id']}",
                    amount=order.total_amount,
                    platform_fee=fee,
                    creator_payout_amount=creator_share,
                    currency="INR",
                    status="created",
                )

        return Response(
            {
                "transaction_id": txn.transaction_id,
                "order_id": order.id,
                "order_number": order.order_number,
                "gateway": "razorpay",
                "key_id": key_id,
                "gateway_order_id": txn.gateway_order_id,
                "amount": float(txn.amount),
                "amount_paise": int(Decimal(str(txn.amount)) * 100),
                "currency": txn.currency,
                "prefill": {
                    "name": order.shipping_name or order.customer.first_name or order.customer.username,
                    "email": order.customer.email,
                    "contact": order.shipping_phone or "",
                },
            },
            status=status.HTTP_201_CREATED,
        )


class VerifyPaymentView(APIView):
    permission_classes = [IsVerifiedUser]

    def post(self, request):
        rp_order_id = (request.data.get("razorpay_order_id") or "").strip()
        rp_payment_id = (request.data.get("razorpay_payment_id") or "").strip()
        rp_signature = (request.data.get("razorpay_signature") or "").strip()

        if not rp_order_id or not rp_payment_id or not rp_signature:
            return Response(
                {"error": "Missing gateway verification fields (razorpay_order_id, razorpay_payment_id, razorpay_signature)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            txn = (
                PaymentTransaction.objects.select_for_update()
                .select_related("order", "customer", "creator")
                .filter(gateway_order_id=rp_order_id)
                .first()
            )
            if not txn:
                return Response({"error": "Payment transaction record not found."}, status=status.HTTP_404_NOT_FOUND)

            if txn.customer != request.user:
                return Response({"error": "Unauthorized payment verification attempt."}, status=status.HTTP_403_FORBIDDEN)

            if txn.status == "captured" and txn.gateway_payment_id == rp_payment_id:
                return Response(
                    {
                        "message": "Payment already verified.",
                        "transaction": PaymentTransactionSerializer(txn).data,
                    },
                    status=status.HTTP_200_OK,
                )

            if PaymentTransaction.objects.filter(gateway_payment_id=rp_payment_id, status="captured").exclude(id=txn.id).exists():
                return Response(
                    {"error": "Duplicate payment reference detected."},
                    status=status.HTTP_409_CONFLICT,
                )

            if not verify_razorpay_signature(rp_order_id, rp_payment_id, rp_signature):
                txn.status = "failed"
                txn.failure_reason = "Invalid payment gateway signature."
                txn.save(update_fields=["status", "failure_reason", "updated_at"])
                return Response(
                    {"error": "Payment signature verification failed. Transaction rejected."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            payment_meta = fetch_razorpay_payment(rp_payment_id) or {}
            if payment_meta:
                remote_status = (payment_meta.get("status") or "").lower()
                if remote_status in ("failed",):
                    txn.status = "failed"
                    txn.failure_reason = payment_meta.get("error_description") or "Payment failed at gateway."
                    txn.save(update_fields=["status", "failure_reason", "updated_at"])
                    return Response(
                        {"error": txn.failure_reason},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            method = (payment_meta.get("method") or request.data.get("payment_method") or "razorpay").lower()
            _finalize_captured_payment(
                txn,
                gateway_payment_id=rp_payment_id,
                signature=rp_signature,
                method=method,
                metadata=payment_meta,
            )

        return Response(
            {
                "message": "Payment verified and completed successfully.",
                "transaction": PaymentTransactionSerializer(txn).data,
            },
            status=status.HTTP_200_OK,
        )


class PaymentFailOrCancelView(APIView):
    permission_classes = [IsVerifiedUser]

    def post(self, request):
        rp_order_id = (request.data.get("razorpay_order_id") or "").strip()
        new_status = (request.data.get("status") or "cancelled").strip().lower()
        reason = (request.data.get("reason") or "Payment cancelled by customer.").strip()

        if new_status not in ("failed", "cancelled"):
            new_status = "failed"

        if not rp_order_id:
            return Response({"error": "gateway order id is required."}, status=status.HTTP_400_BAD_REQUEST)

        txn = PaymentTransaction.objects.select_related("order").filter(gateway_order_id=rp_order_id).first()
        if not txn:
            return Response({"error": "Transaction not found."}, status=status.HTTP_404_NOT_FOUND)
        if txn.customer != request.user:
            return Response({"error": "Unauthorized."}, status=status.HTTP_403_FORBIDDEN)
        if txn.status == "captured":
            return Response({"error": "Completed transactions cannot be marked failed."}, status=status.HTTP_400_BAD_REQUEST)

        txn.status = new_status
        txn.failure_reason = reason
        txn.save(update_fields=["status", "failure_reason", "updated_at"])

        create_notification(
            recipient=txn.customer,
            notification_type="payment_failed",
            title=f"Payment {new_status.title()}",
            message=f"Payment for Order {txn.order.order_number} was {new_status}: {reason}",
            link=f"/orders/{txn.order_id}",
            related_order_id=txn.order_id,
        )
        return Response(PaymentTransactionSerializer(txn).data, status=status.HTTP_200_OK)


class RazorpayWebhookView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        provided_sig = request.META.get("HTTP_X_RAZORPAY_SIGNATURE", "")
        if not verify_razorpay_webhook_signature(request.body, provided_sig):
            return Response({"error": "Invalid webhook signature."}, status=status.HTTP_403_FORBIDDEN)

        try:
            payload = json.loads(request.body.decode("utf-8"))
        except Exception:
            return Response({"error": "Invalid JSON payload."}, status=status.HTTP_400_BAD_REQUEST)

        event = payload.get("event", "")
        entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
        refund_entity = payload.get("payload", {}).get("refund", {}).get("entity", {})
        rp_order_id = entity.get("order_id") or ""
        rp_payment_id = entity.get("id") or refund_entity.get("payment_id") or ""

        with transaction.atomic():
            txn = None
            if rp_order_id:
                txn = PaymentTransaction.objects.select_for_update().select_related("order", "customer", "creator").filter(gateway_order_id=rp_order_id).first()
            elif rp_payment_id:
                txn = PaymentTransaction.objects.select_for_update().select_related("order", "customer", "creator").filter(gateway_payment_id=rp_payment_id).first()

            if not txn:
                return Response({"status": "ignored", "reason": "transaction not matched"}, status=status.HTTP_200_OK)

            if event in ("payment.captured", "order.paid") and rp_payment_id:
                _finalize_captured_payment(
                    txn,
                    gateway_payment_id=rp_payment_id,
                    method=(entity.get("method") or "razorpay").lower(),
                    metadata=entity,
                )
            elif event == "payment.failed" and txn.status != "captured":
                txn.status = "failed"
                txn.failure_reason = entity.get("error_description") or "Payment failed."
                txn.save(update_fields=["status", "failure_reason", "updated_at"])
            elif event == "refund.processed":
                txn.status = "refunded"
                txn.payout_status = "refunded"
                txn.refund_id = refund_entity.get("id") or txn.refund_id
                txn.refunded_at = timezone.now()
                txn.save(update_fields=["status", "payout_status", "refund_id", "refunded_at", "updated_at"])
                txn.order.payment_status = "Refunded"
                txn.order.save(update_fields=["payment_status", "updated_at"])

        return Response({"status": "processed"}, status=status.HTTP_200_OK)


class CustomerPaymentsListView(APIView):
    permission_classes = [IsVerifiedUser]

    def get(self, request):
        txns = PaymentTransaction.objects.filter(customer=request.user).select_related("order", "customer", "creator")
        total_paid = txns.filter(status="captured").aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        refunded_total = txns.filter(status="refunded").aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        pending_orders = Order.objects.filter(customer=request.user, payment_status__iexact="Pending").exclude(status="cancelled")
        pending_total = pending_orders.aggregate(total=Sum("total_amount"))["total"] or Decimal("0.00")

        return Response(
            {
                "summary": {
                    "total_paid": float(total_paid),
                    "pending_amount": float(pending_total),
                    "refunded_amount": float(refunded_total),
                    "transactions_count": txns.count(),
                },
                "transactions": PaymentTransactionSerializer(txns, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class CreatorEarningsView(APIView):
    permission_classes = [IsVerifiedCreator]

    def get(self, request):
        txns = PaymentTransaction.objects.filter(creator=request.user).select_related("order", "customer", "creator")
        completed_qs = txns.filter(status="captured")
        total_gross = completed_qs.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")
        total_earnings = completed_qs.aggregate(total=Sum("creator_payout_amount"))["total"] or Decimal("0.00")
        platform_fee_total = completed_qs.aggregate(total=Sum("platform_fee"))["total"] or Decimal("0.00")
        available_balance = completed_qs.filter(payout_status="available").aggregate(total=Sum("creator_payout_amount"))["total"] or Decimal("0.00")
        refunded_amount = txns.filter(status="refunded").aggregate(total=Sum("amount"))["total"] or Decimal("0.00")

        pending_orders = Order.objects.filter(creator=request.user, payment_status__iexact="Pending").exclude(status="cancelled")
        pending_payments = pending_orders.aggregate(total=Sum("total_amount"))["total"] or Decimal("0.00")

        return Response(
            {
                "summary": {
                    "total_earnings": float(total_earnings),
                    "gross_completed_payments": float(total_gross),
                    "platform_fee_total": float(platform_fee_total),
                    "available_balance": float(available_balance),
                    "pending_payments": float(pending_payments),
                    "refunded_amount": float(refunded_amount),
                    "completed_count": completed_qs.count(),
                    "pending_orders_count": pending_orders.count(),
                },
                "transactions": PaymentTransactionSerializer(txns, many=True).data,
            },
            status=status.HTTP_200_OK,
        )
