import secrets
from uuid import uuid4

from fastapi import HTTPException
from psycopg import Connection

from app.core.config import settings
from app.core.security import create_access_token, decode_access_token, get_password_hash, verify_password
from app.schemas.auth import RegistrationResponse, TokenResponse
from app.schemas.user_schema import UserCreate, UserLogin

DUMMY_PASSWORD_HASH = get_password_hash(secrets.token_urlsafe(32))


def register_user(connection: Connection, data: UserCreate) -> RegistrationResponse:
    password_hash = get_password_hash(data.password.get_secret_value())
    with connection.transaction():
        with connection.cursor() as cursor:
            # Unique indexes on lower(email)/lower(username) also protect concurrent requests.
            cursor.execute(
                """
                INSERT INTO users (username, email, password_hash)
                VALUES (%s, %s, %s)
                ON CONFLICT DO NOTHING
                RETURNING id
                """,
                (data.username.lower(), str(data.email).lower(), password_hash),
            )
            if cursor.fetchone() is None:
                raise HTTPException(
                    409,
                    "Bu e-posta adresi veya kullanıcı adı zaten kullanımda.",
                )
    return RegistrationResponse()


def login_user(connection: Connection, data: UserLogin) -> TokenResponse:
    with connection.transaction():
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT id, password_hash FROM users WHERE LOWER(email) = %s LIMIT 2",
                (str(data.email).lower(),),
            )
            users = cursor.fetchall()
    user = users[0] if len(users) == 1 else None
    valid = verify_password(data.password.get_secret_value(), user["password_hash"] if user else DUMMY_PASSWORD_HASH)
    if user is None or not valid:
        raise HTTPException(401, "E-posta veya parola hatalı.", headers={"WWW-Authenticate": "Bearer"})

    token_id = uuid4()
    token = create_access_token(user["id"], token_id=token_id)
    claims = decode_access_token(token)
    with connection.transaction():
        with connection.cursor() as cursor:
            # Serialize login with logout-all and check for a concurrent password change.
            cursor.execute("SELECT password_hash FROM users WHERE id = %s FOR UPDATE", (user["id"],))
            current = cursor.fetchone()
            if current is None or current["password_hash"] != user["password_hash"]:
                raise HTTPException(401, "E-posta veya parola hatalı.", headers={"WWW-Authenticate": "Bearer"})
            cursor.execute(
                "DELETE FROM auth_sessions WHERE user_id = %s AND expires_at <= CURRENT_TIMESTAMP",
                (user["id"],),
            )
            cursor.execute(
                "INSERT INTO auth_sessions (id, user_id, expires_at) VALUES (%s, %s, %s)",
                (token_id, user["id"], claims.expires_at),
            )
    return TokenResponse(access_token=token, expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60)


def logout_user(connection: Connection, user_id, token_id) -> None:
    with connection.transaction():
        connection.execute(
            "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = %s AND user_id = %s AND revoked_at IS NULL",
            (token_id, user_id),
        )


def logout_all_sessions(connection: Connection, user_id) -> None:
    with connection.transaction():
        connection.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (user_id,))
        connection.execute(
            "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = %s AND revoked_at IS NULL",
            (user_id,),
        )
