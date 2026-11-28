from django.urls import path
from .views import (
    CreatePaymentOrderView,
    CreatorEarningsView,
    CustomerPaymentsListView,
    PaymentFailOrCancelView,
    PaymentGatewayConfigView,
    RazorpayWebhookView,
    VerifyPaymentView,
)

urlpatterns = [
    path("config/", PaymentGatewayConfigView.as_view(), name="payment-gateway-config"),
    path("create-order/", CreatePaymentOrderView.as_view(), name="payment-create-order"),
    path("verify/", VerifyPaymentView.as_view(), name="payment-verify"),
    path("fail/", PaymentFailOrCancelView.as_view(), name="payment-fail"),
    path("webhook/razorpay/", RazorpayWebhookView.as_view(), name="payment-razorpay-webhook"),
    path("my-payments/", CustomerPaymentsListView.as_view(), name="customer-payments"),
    path("creator-earnings/", CreatorEarningsView.as_view(), name="creator-earnings"),
]
