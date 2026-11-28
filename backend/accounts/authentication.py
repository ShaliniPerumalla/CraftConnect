from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken


class CraftConnectJWTAuthentication(JWTAuthentication):
    """Enforces account active/non-deleted state and global session invalidation."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        state = getattr(user, "account_state", None)
        if state:
            if state.is_deleted or state.is_deactivated:
                raise InvalidToken("Account is deactivated or no longer active.")
            token_version = validated_token.get("token_version")
            if token_version is not None and int(token_version) != int(state.token_version):
                raise InvalidToken("Session has been logged out from all devices. Please sign in again.")
            if state.tokens_valid_after is not None:
                token_iat = validated_token.get("iat")
                if token_iat is not None and int(token_iat) < int(state.tokens_valid_after.timestamp()):
                    raise InvalidToken("Session has expired due to logout from all devices.")
        return user
