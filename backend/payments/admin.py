from django.contrib import admin
from .models import PaymentTransaction


@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(admin.ModelAdmin):
    list_display = ("transaction_id", "order", "customer", "creator", "amount", "status", "payout_status", "created_at")
    list_filter = ("status", "payout_status", "gateway")
    search_fields = ("transaction_id", "gateway_order_id", "gateway_payment_id", "order__order_number")
