from uuid import UUID

from fastapi import HTTPException
from psycopg import Connection

from app.schemas.post_schema import PostCreate, PostPage, PostRead
from app.services.spotify.catalog import get_track

# JSON aggregation keeps one SQL row per post, including older tracks without artist links.
POST_SELECT = """
SELECT p.id, p.user_id, u.username, p.caption, p.created_at,
    jsonb_build_object(
        'id', t.spotify_track_id, 'title', t.title, 'album_name', t.album_name,
        'cover_image_url', t.cover_image_url, 'spotify_url', t.spotify_url,
        'artists', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', a.spotify_artist_id, 'name', a.name) ORDER BY a.name, a.id)
            FROM track_artists ta JOIN artists a ON a.id = ta.artist_id
            WHERE ta.track_id = t.id), '[]'::jsonb)
    ) AS track
FROM posts p JOIN users u ON u.id = p.user_id JOIN tracks t ON t.id = p.track_id
"""


def read_post(connection: Connection, post_id: UUID) -> PostRead | None:
    with connection.cursor() as cursor:
        cursor.execute(POST_SELECT + " WHERE p.id = %s", (post_id,))
        row = cursor.fetchone()
    return PostRead.model_validate(row) if row else None


def validate_retry(post: PostRead, user_id: UUID, data: PostCreate) -> PostRead:
    if (
        post.user_id != user_id
        or post.track.id != data.spotify_track_id
        or post.caption != data.caption
    ):
        raise HTTPException(409, "Bu işlem kimliği başka bir gönderi için kullanılmış.")
    return post


def create_post(connection: Connection, user_id: UUID, data: PostCreate) -> PostRead:
    existing = read_post(connection, data.request_id)
    if existing:
        return validate_retry(existing, user_id, data)
    # Never persist client supplied titles, artists or artwork.
    track = get_track(data.spotify_track_id)
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO tracks (spotify_track_id, title, album_name, spotify_url, cover_image_url)
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (spotify_track_id) DO UPDATE SET title = EXCLUDED.title,
                album_name = EXCLUDED.album_name, spotify_url = EXCLUDED.spotify_url,
                cover_image_url = EXCLUDED.cover_image_url, metadata_updated_at = now()
            RETURNING id
        """,
            (
                track.id,
                track.title,
                track.album_name,
                track.spotify_url,
                track.cover_image_url,
            ),
        )
        track_id = cursor.fetchone()["id"]
        # Stable artist order avoids deadlocks when two songs share artists.
        artist_ids = []
        for artist in sorted(track.artists, key=lambda artist: artist.id):
            cursor.execute(
                """
                INSERT INTO artists (spotify_artist_id, name) VALUES (%s, %s)
                ON CONFLICT (spotify_artist_id) DO UPDATE SET name = EXCLUDED.name, metadata_updated_at = now()
                RETURNING id
            """,
                (artist.id, artist.name),
            )
            artist_ids.append(cursor.fetchone()["id"])
        cursor.execute("DELETE FROM track_artists WHERE track_id = %s", (track_id,))
        for artist_id in artist_ids:
            cursor.execute(
                "INSERT INTO track_artists (track_id, artist_id) VALUES (%s, %s) ON CONFLICT DO NOTHING",
                (track_id, artist_id),
            )
        cursor.execute(
            """
            INSERT INTO posts (id, user_id, track_id, caption) VALUES (%s, %s, %s, %s)
            ON CONFLICT (id) DO NOTHING
        """,
            (data.request_id, user_id, track_id, data.caption),
        )
    return validate_retry(read_post(connection, data.request_id), user_id, data)


def list_posts(
    connection: Connection, user_id: UUID, limit: int, offset: int
) -> PostPage:
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1 FROM users WHERE id = %s", (user_id,))
        if not cursor.fetchone():
            raise HTTPException(404, "Kullanıcı bulunamadı.")
        cursor.execute(
            "SELECT count(*) AS total FROM posts WHERE user_id = %s", (user_id,)
        )
        total = cursor.fetchone()["total"]
        cursor.execute(
            POST_SELECT
            + " WHERE p.user_id = %s ORDER BY p.created_at DESC, p.id DESC LIMIT %s OFFSET %s",
            (user_id, limit, offset),
        )
        items = [PostRead.model_validate(row) for row in cursor.fetchall()]
    next_offset = offset + len(items)
    return PostPage(
        items=items,
        total=total,
        next_offset=next_offset if items and next_offset < total else None,
    )


def delete_post(connection: Connection, user_id: UUID, post_id: UUID) -> None:
    with connection.cursor() as cursor:
        cursor.execute("SELECT user_id FROM posts WHERE id = %s FOR UPDATE", (post_id,))
        post = cursor.fetchone()
        if not post:
            return
        if post["user_id"] != user_id:
            raise HTTPException(403, "Yalnız kendi gönderini silebilirsin.")
        cursor.execute("DELETE FROM post_likes WHERE post_id = %s", (post_id,))
        cursor.execute("DELETE FROM comments WHERE post_id = %s", (post_id,))
        cursor.execute("DELETE FROM posts WHERE id = %s", (post_id,))
