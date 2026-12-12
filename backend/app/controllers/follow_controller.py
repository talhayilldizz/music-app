
from uuid import UUID

from psycopg import Connection
from fastapi import HTTPException

from app.schemas.follow_schema import PublicUserRead, PublicUserProfileRead
from app.schemas.follow_schema import SuggestedUserRead, UserSuggestionsRead
from app.schemas.music_profile_schema import GenreScores, MusicProfileRead
from app.services.spotify.profile import normalize_spotify_profile_url
from app.services.music_compatibility import calculate_music_compatibility
from app.controllers.badge_controller import list_profile_badges
from app.controllers.music_profile_controller import MUSIC_FAVORITES_SELECT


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

def suggest_users(
    connection: Connection,
    current_user_id: UUID,
    limit: int = 20,
    offset: int = 0,
) -> UserSuggestionsRead:
    """Ortak bağlantı ve tamamlanmış müzik DNA'sı üzerinden yeni kişileri önerir."""
    with connection.cursor() as cursor:
        cursor.execute(
            """
            WITH connections AS (
                SELECT second_hop.following_id AS user_id,
                       COUNT(DISTINCT first_hop.following_id) AS common_connections_count
                FROM follows AS first_hop
                JOIN follows AS second_hop
                    ON second_hop.follower_id = first_hop.following_id
                WHERE first_hop.follower_id = %s
                  AND second_hop.following_id <> %s
                GROUP BY second_hop.following_id
            ), scored AS (
                SELECT u.id, u.username, u.bio, u.profile_image_url,
                    FALSE AS is_following,
                    COALESCE(c.common_connections_count, 0) AS common_connections_count,
                    CASE WHEN mine.analyzed_at IS NOT NULL AND mine.analysis_comment IS NOT NULL
                           AND theirs.analyzed_at IS NOT NULL AND theirs.analysis_comment IS NOT NULL
                         THEN ROUND(100 - 10.0 * (
                             abs(mine.hip_hop - theirs.hip_hop) + abs(mine.pop - theirs.pop)
                             + abs(mine.rock - theirs.rock) + abs(mine.trap - theirs.trap)
                             + abs(mine.drill - theirs.drill)
                             + abs(mine.alternative_rock - theirs.alternative_rock)
                             + abs(mine.rb - theirs.rb)
                         ) / 7)::integer
                    END AS compatibility
                FROM users AS u
                LEFT JOIN connections AS c ON c.user_id = u.id
                LEFT JOIN music_profiles AS mine ON mine.user_id = %s
                LEFT JOIN music_profiles AS theirs ON theirs.user_id = u.id
                WHERE u.id <> %s
                  AND NOT EXISTS (
                      SELECT 1 FROM follows AS existing
                      WHERE existing.follower_id = %s AND existing.following_id = u.id
                  )
            )
            SELECT id, username, bio, profile_image_url, is_following,
                   common_connections_count, (compatibility >= 70) IS TRUE AS music_match
            FROM scored
            WHERE common_connections_count > 0 OR compatibility >= 70
            ORDER BY (common_connections_count * 25 + COALESCE(compatibility, 0)) DESC,
                     common_connections_count DESC, LOWER(username), id
            LIMIT %s OFFSET %s
            """,
            (current_user_id, current_user_id, current_user_id, current_user_id,
             current_user_id, limit + 1, offset),
        )
        rows = cursor.fetchall()
    return UserSuggestionsRead(
        items=[SuggestedUserRead.model_validate(row) for row in rows[:limit]],
        next_offset=offset + limit if len(rows) > limit else None,
    )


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
            f"""
            SELECT
                u.id,
                u.username,
                u.bio,
                u.profile_image_url,
                (outgoing.follower_id IS NOT NULL) AS is_following,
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
                visibility.allowed AS spotify_visible,
                (visibility.allowed AND sa.user_id IS NOT NULL) AS spotify_connected,
                CASE WHEN visibility.allowed THEN sa.spotify_profile_url END AS spotify_profile_url,
                mp.hip_hop, mp.pop, mp.rock, mp.trap, mp.drill, mp.alternative_rock, mp.rb,
                mp.analysis_comment, mp.analyzed_at,
                mine.hip_hop AS viewer_hip_hop, mine.pop AS viewer_pop,
                mine.rock AS viewer_rock, mine.trap AS viewer_trap,
                mine.drill AS viewer_drill, mine.alternative_rock AS viewer_alternative_rock,
                mine.rb AS viewer_rb,
                {MUSIC_FAVORITES_SELECT}
            FROM users AS u
            LEFT JOIN spotify_accounts AS sa ON sa.user_id = u.id
            LEFT JOIN follows AS outgoing
                ON outgoing.follower_id = %s AND outgoing.following_id = u.id
            LEFT JOIN follows AS incoming
                ON incoming.follower_id = u.id AND incoming.following_id = %s
            CROSS JOIN LATERAL (
                SELECT (u.id = %s OR
                    (outgoing.follower_id IS NOT NULL AND incoming.follower_id IS NOT NULL)) AS allowed
            ) AS visibility
            LEFT JOIN music_profiles AS mp
                ON mp.user_id = u.id
                AND mp.analysis_comment IS NOT NULL
                AND mp.analyzed_at IS NOT NULL
                AND outgoing.follower_id IS NOT NULL
                AND incoming.follower_id IS NOT NULL
            LEFT JOIN music_profiles AS mine
                ON mine.user_id = outgoing.follower_id
                AND mp.user_id IS NOT NULL
                AND mine.analysis_comment IS NOT NULL
                AND mine.analyzed_at IS NOT NULL
            WHERE u.id = %s
            """,
            (current_user_id, current_user_id, current_user_id, user_id),
        )
        profile = cursor.fetchone()
        if profile is not None:
            profile["badges"] = list_profile_badges(cursor, user_id, include_unearned=current_user_id == user_id)

    if profile is None:
        raise HTTPException(
            status_code=404,
            detail="Kullanıcı bulunamadı.",
        )

    profile["spotify_profile_url"] = normalize_spotify_profile_url(profile["spotify_profile_url"])
    if profile["analyzed_at"] is not None:
        profile["music_profile"] = MusicProfileRead(
            scores=GenreScores(**{genre: profile[genre] for genre in GenreScores.model_fields}),
            comment=profile["analysis_comment"],
            analyzed_at=profile["analyzed_at"],
            favorite_artists=profile["favorite_artists"],
            favorite_tracks=profile["favorite_tracks"],
        )
        if profile["viewer_hip_hop"] is not None:
            viewer_scores = GenreScores(**{
                genre: profile[f"viewer_{genre}"] for genre in GenreScores.model_fields
            })
            profile["music_compatibility"] = calculate_music_compatibility(
                viewer_scores, profile["music_profile"].scores,
            )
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
