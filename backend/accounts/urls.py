from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from .views import (
    ActiveSessionsView,
    CurrentUserView,
    CustomerProfileSelfView,
    DeactivateAccountView,
    DeleteAccountPermanentlyView,
    ForgotPasswordView,
    LoginView,
    LogoutAllDevicesView,
    LogoutView,
    ReactivateAccountView,
    RegisterView,
    ResendOTPView,
    ResetPasswordView,
    VerifyOTPView,
)

urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("verify-otp/", VerifyOTPView.as_view(), name="auth-verify-otp"),
    path("resend-otp/", ResendOTPView.as_view(), name="auth-resend-otp"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("logout-all/", LogoutAllDevicesView.as_view(), name="auth-logout-all"),
    path("sessions/", ActiveSessionsView.as_view(), name="auth-sessions"),
    path("account/deactivate/", DeactivateAccountView.as_view(), name="auth-deactivate"),
    path("account/reactivate/", ReactivateAccountView.as_view(), name="auth-reactivate"),
    path("account/delete/", DeleteAccountPermanentlyView.as_view(), name="auth-delete-account"),
    path("forgot-password/", ForgotPasswordView.as_view(), name="auth-forgot-password"),
    path("reset-password/", ResetPasswordView.as_view(), name="auth-reset-password"),
    path("me/", CurrentUserView.as_view(), name="auth-me"),
    path("customer/profile/", CustomerProfileSelfView.as_view(), name="auth-customer-profile"),
    path("token/refresh/", TokenRefreshView.as_view(), name="auth-token-refresh"),
]
