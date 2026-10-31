from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

import jwt
from jwt.exceptions import InvalidTokenError
from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError

from app.core.config import settings

password_hasher = PasswordHash.recommended()


@dataclass(frozen=True)
class AccessClaims:
    user_id: UUID
    token_id: UUID
    expires_at: datetime


def get_password_hash(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return password_hasher.verify(plain_password, hashed_password)
    except UnknownHashError:
        # Malformed/legacy hashes must not cause an account-specific 500 response.
        return False


def create_access_token(subject: UUID, *, token_id: UUID | None = None) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(subject),
        "jti": str(token_id or uuid4()),
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        "iss": settings.JWT_ISSUER,
        "aud": settings.JWT_AUDIENCE,
        "token_type": "access",
    }
    return jwt.encode(payload, settings.SECRET_KEY.get_secret_value(), algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> AccessClaims | None:
    if len(token) > 4096:
        return None
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY.get_secret_value(),
            algorithms=[settings.ALGORITHM],
            issuer=settings.JWT_ISSUER,
            audience=settings.JWT_AUDIENCE,
            options={"require": ["sub", "jti", "iat", "exp", "iss", "aud", "token_type"]},
        )
        if payload["token_type"] != "access":
            return None
        return AccessClaims(
            user_id=UUID(payload["sub"]),
            token_id=UUID(payload["jti"]),
            expires_at=datetime.fromtimestamp(payload["exp"], timezone.utc),
        )
    except (InvalidTokenError, ValueError, TypeError, OverflowError, OSError):
        return None


def verify_access_token(token: str) -> UUID | None:
    claims = decode_access_token(token)
    return claims.user_id if claims else None
