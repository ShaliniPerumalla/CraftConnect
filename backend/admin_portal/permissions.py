from rest_framework import permissions


class IsPlatformAdmin(permissions.BasePermission):
    """
    Allows access only to admin users, staff, superusers,
    or users with verified admin role in database/JWT.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        if request.user.is_staff or request.user.is_superuser:
            return True

        account_state = getattr(request.user, "account_state", None)
        if account_state and account_state.role == "admin" and account_state.is_email_verified:
            return True

        return False
