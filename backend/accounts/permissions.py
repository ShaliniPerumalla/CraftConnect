from rest_framework import permissions

from .services import determine_user_role, is_user_verified


class IsVerifiedUser(permissions.BasePermission):
    message = "Email verification is required before accessing this resource."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and is_user_verified(request.user)
        )


class IsVerifiedCustomer(permissions.BasePermission):
    message = "Only verified customers can perform this action."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated and is_user_verified(request.user)):
            return False
        role = determine_user_role(request.user)
        return role == "customer"


class IsVerifiedCreator(permissions.BasePermission):
    message = "Only verified creators can perform this action."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated and is_user_verified(request.user)):
            return False
        role = determine_user_role(request.user)
        return role == "creator"
