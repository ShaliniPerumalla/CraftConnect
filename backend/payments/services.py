import hashlib
import hmac
import os
from decimal import Decimal

import requests
from django.conf import settings


RAZORPAY_API_BASE = "https://api.razorpay.com/v1"


def get_gateway_credentials():
    key_id = getattr(settings, "RAZORPAY_KEY_ID", "") or os.getenv("RAZORPAY_KEY_ID", "")
    key_secret = getattr(settings, "RAZORPAY_KEY_SECRET", "") or os.getenv("RAZORPAY_KEY_SECRET", "")
    webhook_secret = getattr(settings, "RAZORPAY_WEBHOOK_SECRET", "") or os.getenv("RAZORPAY_WEBHOOK_SECRET", "")
    return key_id.strip(), key_secret.strip(), webhook_secret.strip()


def is_gateway_configured():
    key_id, key_secret, _ = get_gateway_credentials()
    return bool(key_id and key_secret)


def calculate_fee_split(amount):
    pct = Decimal(str(getattr(settings, "RAZORPAY_PLATFORM_FEE_PERCENT", "5.0") or "5.0"))
    amount_dec = Decimal(str(amount)).quantize(Decimal("0.01"))
    fee = (amount_dec * pct / Decimal("100")).quantize(Decimal("0.01"))
    creator_share = (amount_dec - fee).quantize(Decimal("0.01"))
    return fee, creator_share


def create_razorpay_order(amount_inr, receipt, notes=None):
    key_id, key_secret, _ = get_gateway_credentials()
    if not key_id or not key_secret:
        raise RuntimeError("Razorpay gateway credentials are not configured.")

    amount_paise = int(Decimal(str(amount_inr)) * 100)
    payload = {
        "amount": amount_paise,
        "currency": "INR",
        "receipt": str(receipt)[:40],
        "payment_capture": 1,
        "notes": notes or {},
    }
    resp = requests.post(
        f"{RAZORPAY_API_BASE}/orders",
        json=payload,
        auth=(key_id, key_secret),
        timeout=15,
    )
    if resp.status_code not in (200, 201):
        err_data = {}
        try:
            err_data = resp.json()
        except Exception:
            pass
        msg = err_data.get("error", {}).get("description") or f"Razorpay order creation failed ({resp.status_code})."
        raise ValueError(msg)
    return resp.json()


def fetch_razorpay_payment(payment_id):
    key_id, key_secret, _ = get_gateway_credentials()
    if not key_id or not key_secret or not payment_id:
        return None
    try:
        resp = requests.get(
            f"{RAZORPAY_API_BASE}/payments/{payment_id}",
            auth=(key_id, key_secret),
            timeout=15,
        )
        if resp.status_code == 200:
            return resp.json()
    except Exception:
        return None
    return None


def verify_razorpay_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature):
    _, key_secret, _ = get_gateway_credentials()
    if not key_secret or not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
        return False
    message = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
    expected = hmac.new(key_secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, razorpay_signature.strip())


def verify_razorpay_webhook_signature(raw_body_bytes, provided_signature):
    _, _, webhook_secret = get_gateway_credentials()
    if not webhook_secret or not provided_signature:
        return False
    expected = hmac.new(webhook_secret.encode("utf-8"), raw_body_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, provided_signature.strip())
