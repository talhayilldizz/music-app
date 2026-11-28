from typing import Literal
from uuid import UUID

from psycopg import Connection

from app.controllers.post_controller import POST_SELECT
from app.schemas.post_schema import PostPage, PostRead


def list_feed(
    connection: Connection,
    viewer_id: UUID,
    tab: Literal["following", "for-you"],
    limit: int,
    offset: int,
) -> PostPage:
    # Current schema has no private posts. All published posts are public.
    membership = """
        EXISTS (
            SELECT 1 FROM follows f
            WHERE f.follower_id = %s AND f.following_id = p.user_id
        )
    """
    predicate = membership if tab == "following" else "p.user_id <> %s AND NOT " + membership
    params = (viewer_id,) if tab == "following" else (viewer_id, viewer_id)
    order = "created_at DESC, id DESC"
    if tab == "for-you":
        # Engagement decays with age in hours. Empty posts still get a recency score.
        order = """
            (1.0 + like_count + 2.0 * comment_count) /
            power(2.0 + greatest(0.0,
                extract(epoch FROM (statement_timestamp() - created_at)) / 3600.0
            ), 1.5) DESC,
            created_at DESC, id DESC
        """

    with connection.cursor() as cursor:
        # One statement keeps count and page consistent while other users post.
        cursor.execute(
            f"""
            WITH candidates AS MATERIALIZED (
                {POST_SELECT} WHERE {predicate}
            ),
            page AS (
                SELECT * FROM candidates ORDER BY {order} LIMIT %s OFFSET %s
            )
            SELECT (SELECT count(*) FROM candidates) AS total,
                COALESCE(
                    (SELECT jsonb_agg(to_jsonb(page) ORDER BY {order}) FROM page),
                    '[]'::jsonb
                ) AS items
            """,
            (viewer_id, *params, limit, offset),
        )
        row = cursor.fetchone()
    items = [PostRead.model_validate(item) for item in row["items"]]
    next_offset = offset + len(items)
    return PostPage(
        items=items,
        total=row["total"],
        next_offset=next_offset if items and next_offset < row["total"] else None,
    )
