from uuid import UUID, uuid4

from fastapi import HTTPException
from psycopg import Connection, Cursor

from app.controllers.badge_controller import award_badges
from app.controllers.catalog_controller import TRACK_JSON, save_catalog
from app.controllers.notification_controller import notify_post_owner
from app.schemas.post_schema import (
    CommentCreate,
    CommentCreated,
    CommentPage,
    CommentRead,
    PostCreate,
    PostEngagement,
    PostPage,
    PostRead,
)
from app.services.spotify.catalog import get_track

# Separate indexed aggregates avoid multiplying likes by comments or artists.
# The viewer is independent of the post author.
ENGAGEMENT_SQL = """
    (SELECT count(*) FROM post_likes WHERE post_id = p.id) AS like_count,
    (SELECT count(*) FROM comments WHERE post_id = p.id) AS comment_count,
    EXISTS (SELECT 1 FROM post_likes WHERE post_id = p.id AND user_id = %s) AS is_liked
"""

POST_SELECT = f"""
SELECT p.id, p.user_id, u.username, u.profile_image_url, p.caption, p.created_at,
    {TRACK_JSON} AS track, {ENGAGEMENT_SQL}
FROM posts p JOIN users u ON u.id = p.user_id JOIN tracks t ON t.id = p.track_id
"""


def read_post(connection: Connection, post_id: UUID, viewer_id: UUID) -> PostRead | None:
    with connection.cursor() as cursor:
        cursor.execute(POST_SELECT + " WHERE p.id = %s", (viewer_id, post_id))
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


def lock_post_count(cursor: Cursor, user_id: UUID) -> None:
    cursor.execute("SELECT pg_advisory_xact_lock(hashtext('post-badge-count'), hashtext(%s))", (str(user_id),))


def create_post(connection: Connection, user_id: UUID, data: PostCreate) -> PostRead:
    existing = read_post(connection, data.request_id, user_id)
    if existing:
        return validate_retry(existing, user_id, data)
    # Never persist client supplied titles, artists or artwork.
    track = get_track(data.spotify_track_id)
    with connection.cursor() as cursor:
        lock_post_count(cursor, user_id)
        _, track_ids = save_catalog(connection, [], [track])
        cursor.execute(
            """
            INSERT INTO posts (id, user_id, track_id, caption) VALUES (%s, %s, %s, %s)
            ON CONFLICT (id) DO NOTHING
        """,
            (data.request_id, user_id, track_ids[track.id], data.caption),
        )
        if cursor.rowcount == 1:
            cursor.execute("SELECT count(*) AS total FROM posts WHERE user_id = %s", (user_id,))
            award_badges(cursor, user_id, "post_count", cursor.fetchone()["total"])
    return validate_retry(read_post(connection, data.request_id, user_id), user_id, data)


def list_posts(
    connection: Connection, user_id: UUID, viewer_id: UUID, limit: int, offset: int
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
            (viewer_id, user_id, limit, offset),
        )
        items = [PostRead.model_validate(row) for row in cursor.fetchall()]
    next_offset = offset + len(items)
    return PostPage(
        items=items,
        total=total,
        next_offset=next_offset if items and next_offset < total else None,
    )

def list_liked_posts(
    connection: Connection, user_id: UUID, limit: int, offset: int
) -> PostPage:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH liked AS (
                SELECT post_id, created_at
                FROM post_likes
                WHERE user_id = %s
            ),
            page AS (
                SELECT post_id, created_at
                FROM liked
                ORDER BY created_at DESC, post_id DESC
                LIMIT %s OFFSET %s
            )
            SELECT
                (SELECT count(*) FROM liked) AS total,
                COALESCE(
                    jsonb_agg(to_jsonb(liked_post)
                              ORDER BY page.created_at DESC, page.post_id DESC),
                    '[]'::jsonb
                ) AS items
            FROM page
            JOIN LATERAL (
                {POST_SELECT}
                WHERE p.id = page.post_id
            ) AS liked_post ON true
            """,
            (user_id, limit, offset, user_id),
        )
        row = cursor.fetchone()

    items = [PostRead.model_validate(item) for item in row["items"]]
    next_offset = offset + len(items)
    return PostPage(
        items=items,
        total=row["total"],
        next_offset=next_offset if items and next_offset < row["total"] else None,
    )



def delete_post(connection: Connection, user_id: UUID, post_id: UUID) -> None:
    with connection.cursor() as cursor:
        lock_post_count(cursor, user_id)
        cursor.execute("SELECT user_id FROM posts WHERE id = %s FOR UPDATE", (post_id,))
        post = cursor.fetchone()
        if not post:
            return
        if post["user_id"] != user_id:
            raise HTTPException(403, "Yalnız kendi gönderini silebilirsin.")
        cursor.execute("DELETE FROM post_likes WHERE post_id = %s", (post_id,))
        cursor.execute("DELETE FROM comments WHERE post_id = %s", (post_id,))
        cursor.execute("DELETE FROM posts WHERE id = %s", (post_id,))


def get_post_engagement(
    connection: Connection, post_id: UUID, viewer_id: UUID
) -> PostEngagement:
    with connection.cursor() as cursor:
        cursor.execute(
            f"SELECT {ENGAGEMENT_SQL} FROM posts p WHERE p.id = %s",
            (viewer_id, post_id),
        )
        row = cursor.fetchone()
    if row is None:
        raise HTTPException(404, "Gönderi bulunamadı.")
    return PostEngagement.model_validate(row)


def lock_post(connection: Connection, post_id: UUID, *, shared: bool = False) -> None:
    # Same lock order as delete_post. Serialize mutations and their returned counts.
    with connection.cursor() as cursor:
        lock = "FOR SHARE" if shared else "FOR UPDATE"
        cursor.execute(f"SELECT id FROM posts WHERE id = %s {lock}", (post_id,))
        if cursor.fetchone() is None:
            raise HTTPException(404, "Gönderi bulunamadı.")


def like_post(connection: Connection, user_id: UUID, post_id: UUID) -> PostEngagement:
    lock_post(connection, post_id)
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO post_likes (post_id, user_id) VALUES (%s, %s)
            ON CONFLICT (post_id, user_id) DO NOTHING
            """,
            (post_id, user_id),
        )
        if cursor.rowcount == 1:
            notify_post_owner(cursor, post_id, user_id, "post_like", uuid4())
    return get_post_engagement(connection, post_id, user_id)


def unlike_post(connection: Connection, user_id: UUID, post_id: UUID) -> PostEngagement:
    lock_post(connection, post_id)
    with connection.cursor() as cursor:
        cursor.execute(
            "DELETE FROM post_likes WHERE post_id = %s AND user_id = %s",
            (post_id, user_id),
        )
    return get_post_engagement(connection, post_id, user_id)


COMMENT_SELECT = """
SELECT c.id, c.user_id, u.username, u.profile_image_url, c.content, c.created_at
FROM comments c JOIN users u ON u.id = c.user_id
"""


def list_comments(
    connection: Connection, user_id: UUID, post_id: UUID, limit: int, offset: int
) -> CommentPage:
    lock_post(connection, post_id, shared=True)
    engagement = get_post_engagement(connection, post_id, user_id)
    with connection.cursor() as cursor:
        cursor.execute(
            COMMENT_SELECT
            + " WHERE c.post_id = %s ORDER BY c.created_at DESC, c.id DESC LIMIT %s OFFSET %s",
            (post_id, limit + 1, offset),
        )
        rows = cursor.fetchall()
    return CommentPage(
        items=[CommentRead.model_validate(row) for row in rows[:limit]],
        next_offset=offset + limit if len(rows) > limit else None,
        engagement=engagement,
    )


def create_comment(
    connection: Connection, user_id: UUID, post_id: UUID, data: CommentCreate
) -> CommentCreated:
    lock_post(connection, post_id)
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO comments (id, post_id, user_id, content)
            VALUES (COALESCE(%s, gen_random_uuid()), %s, %s, %s)
            ON CONFLICT (id) DO NOTHING
            RETURNING id
            """,
            (data.request_id, post_id, user_id, data.content),
        )
        inserted = cursor.fetchone()
        comment_id = inserted["id"] if inserted else data.request_id
        cursor.execute(
            COMMENT_SELECT + " WHERE c.id = %s AND c.post_id = %s AND c.user_id = %s",
            (comment_id, post_id, user_id),
        )
        row = cursor.fetchone()
        if row is None or row["content"] != data.content:
            raise HTTPException(409, "Bu işlem kimliği başka bir yorum için kullanılmış.")

        if inserted is not None:
            notify_post_owner(cursor, post_id, user_id, "post_comment", inserted["id"])
    return CommentCreated(
        comment=CommentRead.model_validate(row),
        engagement=get_post_engagement(connection, post_id, user_id),
    )


def delete_comment(
    connection: Connection, user_id: UUID, post_id: UUID, comment_id: UUID
) -> PostEngagement:
    lock_post(connection, post_id)
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT user_id FROM comments WHERE id = %s AND post_id = %s",
            (comment_id, post_id),
        )
        row = cursor.fetchone()
        if row is None:
            raise HTTPException(404, "Yorum bulunamadı.")
        if row["user_id"] != user_id:
            raise HTTPException(403, "Yalnız kendi yorumunu silebilirsin.")
        cursor.execute("DELETE FROM comments WHERE id = %s", (comment_id,))
    return get_post_engagement(connection, post_id, user_id)
