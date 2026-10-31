from typing import Annotated

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg import Connection

from app.core.security import AccessClaims, decode_access_token
from app.database.connection import get_db
from app.schemas.user_schema import UserRead

bearer_scheme = HTTPBearer(auto_error=False)
DatabaseConnection = Annotated[Connection, Depends(get_db, scope="function")]


def unauthorized() -> HTTPException:
    return HTTPException(401, "Oturum geçersiz veya süresi dolmuş.", headers={"WWW-Authenticate": "Bearer"})


def get_access_claims(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
) -> AccessClaims:
    claims = decode_access_token(credentials.credentials) if credentials else None
    if claims is None:
        raise unauthorized()
    return claims


CurrentClaims = Annotated[AccessClaims, Depends(get_access_claims)]


def get_current_user(claims: CurrentClaims, connection: DatabaseConnection) -> UserRead:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT u.id, u.username, u.email, u.bio, u.profile_image_url, u.created_at
            FROM users AS u
            JOIN auth_sessions AS s ON s.user_id = u.id
            WHERE u.id = %s AND s.id = %s
                AND s.revoked_at IS NULL AND s.expires_at > CURRENT_TIMESTAMP
            """,
            (claims.user_id, claims.token_id),
        )
        user = cursor.fetchone()
    if user is None:
        raise unauthorized()
    return UserRead.model_validate(user)


CurrentUser = Annotated[UserRead, Depends(get_current_user)]
