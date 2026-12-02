from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import HTTPException
from psycopg import Connection
from psycopg.errors import UniqueViolation

from app.controllers.badge_controller import award_badges
from app.controllers.notification_controller import notify_spotify_followers
from app.schemas.spotify_schema import (
    SpotifyAuthorizationRead,
    SpotifyConnectionRead,
    SpotifyTopItemsRead
)
from app.services.spotify.crypto import (
    decrypt_spotify_token,
    encrypt_spotify_token,
)
from app.services.spotify.oauth import (
    create_authorization_request,
    hash_oauth_state,
)
from app.services.spotify.top_items import get_top_items
from app.services.spotify.profile import get_spotify_identity
from app.services.spotify.tokens import (
    SpotifyReauthorizationRequired,
    exchange_authorization_code,
    refresh_spotify_tokens,
)


def start_spotify_connection(
    connection: Connection,
    user_id: UUID,
    session_id: UUID,
) -> SpotifyAuthorizationRead:
    authorization_url, state_hash = create_authorization_request()

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id FROM users WHERE id = %s FOR UPDATE",
            (user_id,),
        )

        if cursor.fetchone() is None:
            raise HTTPException(
                status_code=401,
                detail="Kullanıcı oturumu geçersiz.",
            )

        cursor.execute(
            """
            INSERT INTO spotify_oauth_states (
                user_id,
                state_hash,
                session_id,
                expires_at
            )
            SELECT
                user_id,
                %s,
                id,
                LEAST(
                    expires_at,
                    clock_timestamp() + INTERVAL '10 minutes'
                )
            FROM auth_sessions
            WHERE id = %s
                AND user_id = %s
                AND revoked_at IS NULL
                AND expires_at > clock_timestamp()
            ON CONFLICT (user_id) DO UPDATE SET
                state_hash = EXCLUDED.state_hash,
                session_id = EXCLUDED.session_id,
                expires_at = EXCLUDED.expires_at
            RETURNING expires_at
            """,
            (state_hash, session_id, user_id),
        )

        state_record = cursor.fetchone()

    if state_record is None:
        raise HTTPException(
            status_code=401,
            detail="Oturumun sona ermiş. Tekrar giriş yap.",
        )

    connection.commit()

    return SpotifyAuthorizationRead(
        authorization_url=authorization_url,
        expires_at=state_record["expires_at"],
    )

def complete_spotify_connection(
    connection: Connection,
    state: str,
    code: str | None,
    error: str | None,
) -> None:
    state_hash = hash_oauth_state(state)

    try:
        with connection.cursor() as cursor:
            # Başlatma ve ileride bağlantı kaldırma işlemleriyle
            # aynı kullanıcı kilidini kullanıyoruz.
            cursor.execute(
                """
                SELECT u.id 
                FROM users AS u
                JOIN spotify_oauth_states AS o ON o.user_id = u.id
                WHERE o.state_hash = %s
                FOR UPDATE OF u
                """,
                (state_hash,),
            )

            user = cursor.fetchone()

            if user is None:
                raise HTTPException(
                    status_code=400,
                    detail="Bağlantı isteği geçersiz veya daha önce kullanılmış.",
                )

            user_id = user["id"]

            cursor.execute(
                """
                DELETE FROM spotify_oauth_states
                WHERE user_id = %s AND state_hash = %s
                RETURNING session_id, expires_at,
                    expires_at > clock_timestamp() AS is_valid
                """,
                (user_id, state_hash),
            )

            pending = cursor.fetchone()

            if pending is None or not pending["is_valid"]:
                raise HTTPException(
                    status_code=400,
                    detail="Bağlantı isteğinin süresi dolmuş. Yeniden başlat.",
                )

            if error is not None:
                raise HTTPException(
                    status_code=400,
                    detail="Spotify bağlantısı onaylanmadı. Yeniden deneyebilirsin.",
                )

            if not code:
                raise HTTPException(
                    status_code=400,
                    detail="Spotify yetkilendirme kodu eksik.",
                )

            cursor.execute(
                """
                SELECT id
                FROM auth_sessions
                WHERE id = %s
                    AND user_id = %s
                    AND revoked_at IS NULL
                    AND expires_at > clock_timestamp()
                """,
                (pending["session_id"], user_id),
            )

            if cursor.fetchone() is None:
                raise HTTPException(
                    status_code=400,
                    detail="Uygulama oturumun sona ermiş. Tekrar giriş yap.",
                )

        tokens = exchange_authorization_code(code)

        token_expires_at = datetime.now(timezone.utc) + timedelta(
            seconds=tokens.expires_in,
        )

        identity = get_spotify_identity(
            tokens.access_token.get_secret_value(),
        )

        encrypted_access = encrypt_spotify_token(
            tokens.access_token.get_secret_value(),
        )

        encrypted_refresh = encrypt_spotify_token(
            tokens.refresh_token.get_secret_value(),
        )

        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT id
                FROM auth_sessions
                WHERE id = %s
                    AND user_id = %s
                    AND revoked_at IS NULL
                    AND expires_at > clock_timestamp()
                    AND clock_timestamp() < %s
                FOR SHARE
                """,
                (
                    pending["session_id"],
                    user_id,
                    pending["expires_at"],
                ),
            )

            if cursor.fetchone() is None:
                raise HTTPException(
                    status_code=400,
                    detail="Oturum veya bağlantı isteğinin süresi dolmuş.",
                )

        try:
            with connection.transaction():
                with connection.cursor() as cursor:
                    # The user's row is locked for this entire OAuth callback.
                    cursor.execute(
                        "SELECT id FROM spotify_accounts WHERE user_id = %s",
                        (user_id,),
                    )
                    is_new_connection = cursor.fetchone() is None

                    cursor.execute(
                        """
                        INSERT INTO spotify_accounts (
                            user_id,
                            spotify_user_id,
                            spotify_profile_url,
                            access_token_encrypted,
                            refresh_token_encrypted,
                            token_expires_at
                        )
                        VALUES (%s, %s, %s, %s, %s, %s)
                        ON CONFLICT (user_id) DO UPDATE SET
                            spotify_profile_url = COALESCE(
                                EXCLUDED.spotify_profile_url,
                                spotify_accounts.spotify_profile_url
                            ),
                            access_token_encrypted =
                                EXCLUDED.access_token_encrypted,
                            refresh_token_encrypted =
                                EXCLUDED.refresh_token_encrypted,
                            token_expires_at =
                                EXCLUDED.token_expires_at
                        WHERE spotify_accounts.spotify_user_id =
                            EXCLUDED.spotify_user_id
                        RETURNING id
                        """,
                        (
                            user_id,
                            identity.account_id,
                            identity.profile_url,
                            encrypted_access,
                            encrypted_refresh,
                            token_expires_at,
                        ),
                    )

                    saved_account = cursor.fetchone()
                    if saved_account is not None:
                        award_badges(cursor, user_id, "spotify_connected")
                        if is_new_connection:
                            notify_spotify_followers(cursor, user_id, saved_account["id"])

        except UniqueViolation:
            raise HTTPException(
                status_code=409,
                detail="Bu Spotify hesabı başka bir kullanıcıya bağlı.",
            ) from None

        if saved_account is None:
            raise HTTPException(
                status_code=409,
                detail=(
                    "Zaten farklı bir Spotify hesabın bağlı. "
                    "Önce mevcut bağlantıyı kaldırmalısın."
                ),
            )

    except HTTPException:
        connection.commit()
        raise

    connection.commit()


def get_spotify_connection(
    connection: Connection,
    user_id: UUID,
) -> SpotifyConnectionRead:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT spotify_user_id, spotify_profile_url, connected_at
            FROM spotify_accounts
            WHERE user_id = %s
            """,
            (user_id,),
        )

        account = cursor.fetchone()

    if account is None:
        return SpotifyConnectionRead(connected=False)

    return SpotifyConnectionRead(
        connected=True,
        spotify_user_id=account["spotify_user_id"],
        spotify_profile_url=account["spotify_profile_url"],
        connected_at=account["connected_at"],
    )


def disconnect_spotify(
    connection: Connection,
    user_id: UUID,
) -> None:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id FROM users WHERE id = %s FOR UPDATE",
            (user_id,),
        )

        if cursor.fetchone() is None:
            raise HTTPException(
                status_code=401,
                detail="Kullanıcı oturumu geçersiz.",
            )

        cursor.execute(
            "DELETE FROM spotify_oauth_states WHERE user_id = %s",
            (user_id,),
        )

        cursor.execute(
            "DELETE FROM spotify_accounts WHERE user_id = %s",
            (user_id,),
        )

    connection.commit()


def get_valid_access_token(
    connection: Connection,
    user_id: UUID,
) -> str:
    """Spotify isteğinden önce çağrılır; transaction'ı tamamlar."""

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT id FROM users WHERE id = %s FOR UPDATE",
                (user_id,),
            )

            if cursor.fetchone() is None:
                raise HTTPException(
                    status_code=401,
                    detail="Kullanıcı oturumu geçersiz.",
                )

            cursor.execute(
                """
                SELECT
                    access_token_encrypted,
                    refresh_token_encrypted,
                    token_expires_at
                FROM spotify_accounts
                WHERE user_id = %s
                FOR UPDATE
                """,
                (user_id,),
            )

            account = cursor.fetchone()

        if account is None:
            raise HTTPException(
                status_code=409,
                detail="Önce Spotify hesabını bağlamalısın.",
            )

        expires_at = account["token_expires_at"]
        encrypted_access = account["access_token_encrypted"]
        encrypted_refresh = account["refresh_token_encrypted"]

        minimum_expiry = datetime.now(timezone.utc) + timedelta(
            seconds=60,
        )

        if (
            encrypted_access
            and expires_at is not None
            and expires_at > minimum_expiry
        ):
            access_token = decrypt_spotify_token(encrypted_access)

            connection.commit()
            return access_token

        try:
            if not encrypted_refresh:
                raise SpotifyReauthorizationRequired()

            refresh_token = decrypt_spotify_token(encrypted_refresh)
            refresh_started_at = datetime.now(timezone.utc)

            tokens = refresh_spotify_tokens(refresh_token)

        except SpotifyReauthorizationRequired:
            with connection.cursor() as cursor:
                cursor.execute(
                    "DELETE FROM spotify_accounts WHERE user_id = %s",
                    (user_id,),
                )

            connection.commit()

            raise HTTPException(
                status_code=409,
                detail=(
                    "Spotify yetkilendirmen geçersiz veya süresi dolmuş. "
                    "Hesabını yeniden bağlamalısın."
                ),
            ) from None

        access_token = tokens.access_token.get_secret_value()

        new_encrypted_access = encrypt_spotify_token(access_token)

        new_encrypted_refresh = encrypted_refresh

        if tokens.refresh_token is not None:
            new_encrypted_refresh = encrypt_spotify_token(
                tokens.refresh_token.get_secret_value(),
            )

        new_expires_at = refresh_started_at + timedelta(
            seconds=tokens.expires_in,
        )

        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE spotify_accounts
                SET
                    access_token_encrypted = %s,
                    refresh_token_encrypted = %s,
                    token_expires_at = %s
                WHERE user_id = %s
                """,
                (
                    new_encrypted_access,
                    new_encrypted_refresh,
                    new_expires_at,
                    user_id,
                ),
            )

        connection.commit()
        return access_token

    except Exception:
        connection.rollback()
        raise


def get_spotify_top_items(
    connection: Connection,
    user_id: UUID,
) -> SpotifyTopItemsRead:
    access_token = get_valid_access_token(connection, user_id)

    return SpotifyTopItemsRead(
        artists=get_top_items(access_token, "artists"),
        tracks=get_top_items(access_token, "tracks"),
    )
