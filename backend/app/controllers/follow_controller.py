
from uuid import UUID

from psycopg import Connection
from fastapi import HTTPException

from app.schemas.follow_schema import PublicUserRead, PublicUserProfileRead
from app.services.spotify.profile import normalize_spotify_profile_url


def search_users(
    connection: Connection,
    current_user_id: UUID,
    query: str,
    limit: int = 20,
) -> list[PublicUserRead]:
    """Kullanıcı adına göre diğer kullanıcıları arar."""

    normalized_query = query.strip().lower()

    if len(normalized_query) < 2:
        return []

    limit = max(1, min(limit, 50))

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                u.id,
                u.username,
                u.bio,
                u.profile_image_url,
                EXISTS (
                    SELECT 1
                    FROM follows AS f
                    WHERE f.follower_id = %s
                      AND f.following_id = u.id
                ) AS is_following
            FROM users AS u
            WHERE u.id <> %s
              AND POSITION(%s IN LOWER(u.username)) > 0
            ORDER BY u.username, u.id
            LIMIT %s
            """,
            (
                current_user_id,
                current_user_id,
                normalized_query,
                limit,
            ),
        )

        users = cursor.fetchall()

    return [
        PublicUserRead.model_validate(user)
        for user in users
    ]

def follow_user(
    connection: Connection,
    follower_id: UUID,
    following_id: UUID,
) -> None:
    """Bir kullanıcıyı takip eder."""

    if follower_id == following_id:
        raise HTTPException(
            status_code=400,
            detail="Kendinizi takip edemezsiniz.",
        )

    with connection.cursor() as cursor:
        cursor.execute(
            """
            WITH new_follow AS (
                INSERT INTO follows (follower_id, following_id)
                SELECT %s, u.id
                FROM users AS u
                WHERE u.id = %s
                ON CONFLICT (follower_id, following_id) DO NOTHING
                RETURNING follower_id, following_id
            )
            INSERT INTO notifications (recipient_id, actor_id, type, event_id)
            SELECT following_id, follower_id, 'follow', gen_random_uuid()
            FROM new_follow
            RETURNING recipient_id
            """,
            (follower_id, following_id),
        )

        if cursor.fetchone() is not None:
            return

        cursor.execute(
            "SELECT 1 FROM users WHERE id = %s",
            (following_id,),
        )

        if cursor.fetchone() is None:
            raise HTTPException(
                status_code=404,
                detail="Kullanıcı bulunamadı.",
            )

    raise HTTPException(
        status_code=409,
        detail="Bu kullanıcıyı zaten takip ediyorsunuz.",
    )


def unfollow_user(
    connection: Connection,
    follower_id: UUID,
    following_id: UUID,
) -> None:
    """Bir kullanıcıyı takipten çıkarır."""

    if follower_id == following_id:
        raise HTTPException(
            status_code=400,
            detail="Kendinizi takipten çıkaramazsınız.",
        )

    with connection.cursor() as cursor:
        cursor.execute(
            """
            DELETE FROM follows
            WHERE follower_id = %s
              AND following_id = %s
            RETURNING following_id
            """,
            (follower_id, following_id),
        )

        if cursor.fetchone() is not None:
            return

        cursor.execute(
            "SELECT 1 FROM users WHERE id = %s",
            (following_id,),
        )

        if cursor.fetchone() is None:
            raise HTTPException(
                status_code=404,
                detail="Kullanıcı bulunamadı.",
            )

def get_public_profile(
    connection: Connection,
    current_user_id: UUID,
    user_id: UUID,
) -> PublicUserProfileRead:
    """Kullanıcının herkese açık profilini ve takip sayılarını getirir."""

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                u.id,
                u.username,
                u.bio,
                u.profile_image_url,
                EXISTS (
                    SELECT 1
                    FROM follows AS f
                    WHERE f.follower_id = %s
                      AND f.following_id = u.id
                ) AS is_following,
                (
                    SELECT COUNT(*)
                    FROM follows
                    WHERE following_id = u.id
                ) AS followers_count,
                (
                    SELECT COUNT(*)
                    FROM follows
                    WHERE follower_id = u.id
                ) AS following_count,
                (sa.user_id IS NOT NULL) AS spotify_connected,
                sa.spotify_profile_url
            FROM users AS u
            LEFT JOIN spotify_accounts AS sa ON sa.user_id = u.id
            WHERE u.id = %s
            """,
            (current_user_id, user_id),
        )
        profile = cursor.fetchone()

    if profile is None:
        raise HTTPException(
            status_code=404,
            detail="Kullanıcı bulunamadı.",
        )

    profile["spotify_profile_url"] = normalize_spotify_profile_url(profile["spotify_profile_url"])
    return PublicUserProfileRead.model_validate(profile)


def list_followers(
    connection: Connection,
    current_user_id: UUID,
    user_id: UUID,
    limit: int = 20,
    offset: int = 0,
) -> list[PublicUserRead]:
    """Kullanıcının takipçilerini listeler."""

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                u.id,
                u.username,
                u.bio,
                u.profile_image_url,
                EXISTS (
                    SELECT 1
                    FROM follows AS mine
                    WHERE mine.follower_id = %s
                      AND mine.following_id = u.id
                ) AS is_following
            FROM follows AS f
            JOIN users AS u ON u.id = f.follower_id
            WHERE f.following_id = %s
            ORDER BY f.created_at DESC, u.id DESC
            LIMIT %s OFFSET %s
            """,
            (current_user_id, user_id, limit, offset),
        )
        rows = cursor.fetchall()

    return [PublicUserRead.model_validate(row) for row in rows]


def list_following(
    connection: Connection,
    current_user_id: UUID,
    user_id: UUID,
    limit: int = 20,
    offset: int = 0,
) -> list[PublicUserRead]:
    """Kullanıcının takip ettiği hesapları listeler."""

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                u.id,
                u.username,
                u.bio,
                u.profile_image_url,
                EXISTS (
                    SELECT 1
                    FROM follows AS mine
                    WHERE mine.follower_id = %s
                      AND mine.following_id = u.id
                ) AS is_following
            FROM follows AS f
            JOIN users AS u ON u.id = f.following_id
            WHERE f.follower_id = %s
            ORDER BY f.created_at DESC, u.id DESC
            LIMIT %s OFFSET %s
            """,
            (current_user_id, user_id, limit, offset),
        )
        rows = cursor.fetchall()

    return [PublicUserRead.model_validate(row) for row in rows]
