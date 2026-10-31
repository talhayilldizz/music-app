"""Atomic PostgreSQL limits shared across workers; no raw email/IP is stored."""
import hashlib
import hmac
import math
import secrets

from fastapi import HTTPException, Request
import psycopg
from psycopg.rows import dict_row

from app.core.config import settings
from app.database.connection import DATABASE_URL


def enforce_limit(key: str, limit: int, window_seconds: int) -> None:
    key_hash = hmac.new(
        settings.SECRET_KEY.get_secret_value().encode(),
        key.encode(),
        hashlib.sha256,
    ).hexdigest()
    # Separate transaction: a failed login must not roll back the attempt counter.
    with psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=5) as connection:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO auth_rate_limits (key, attempts, reset_at)
                VALUES (%s, 1, clock_timestamp() + make_interval(secs => %s))
                ON CONFLICT (key) DO UPDATE SET
                    attempts = CASE
                        WHEN auth_rate_limits.reset_at <= clock_timestamp() THEN 1
                        ELSE LEAST(auth_rate_limits.attempts + 1, %s)
                    END,
                    reset_at = CASE
                        WHEN auth_rate_limits.reset_at <= clock_timestamp()
                        THEN clock_timestamp() + make_interval(secs => %s)
                        ELSE auth_rate_limits.reset_at
                    END
                RETURNING attempts,
                    EXTRACT(EPOCH FROM (reset_at - clock_timestamp())) AS retry_after
                """,
                (key_hash, window_seconds, limit + 1, window_seconds),
            )
            result = cursor.fetchone()
            if secrets.randbelow(100) == 0:
                cursor.execute(
                    """DELETE FROM auth_rate_limits WHERE key IN (
                        SELECT key FROM auth_rate_limits
                        WHERE reset_at < clock_timestamp() LIMIT 1000
                    )"""
                )
    if result["attempts"] > limit:
        raise HTTPException(
            429,
            "Çok fazla deneme. Daha sonra tekrar deneyin.",
            headers={"Retry-After": str(max(1, math.ceil(result["retry_after"])))},
        )


def limit_auth_ip(request: Request) -> None:
    # Use the socket peer; never parse X-Forwarded-For ourselves.
    ip = request.client.host if request.client else "unknown"
    endpoint = request.url.path
    if endpoint.endswith("/register"):
        limit = settings.AUTH_REGISTER_IP_LIMIT
    else:
        limit = settings.AUTH_LOGIN_IP_LIMIT
    enforce_limit(f"{endpoint}:ip:{ip}", limit, settings.AUTH_LIMIT_WINDOW_SECONDS)
