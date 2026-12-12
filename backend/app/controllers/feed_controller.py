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
    base = f"{POST_SELECT} WHERE {predicate}"
    candidates = f"candidates AS MATERIALIZED ({base})"
    order = "created_at DESC, id DESC"
    if tab == "for-you":
        # DNA adjusts popularity but never removes posts when either profile is missing.
        candidates = f"""
            posts AS MATERIALIZED ({base}),
            candidates AS MATERIALIZED (
                SELECT posts.*,
                    CASE WHEN mine.user_id IS NOT NULL AND author.user_id IS NOT NULL
                         THEN 100 - 10.0 * (
                             abs(mine.hip_hop - author.hip_hop) + abs(mine.pop - author.pop)
                             + abs(mine.rock - author.rock) + abs(mine.trap - author.trap)
                             + abs(mine.drill - author.drill)
                             + abs(mine.alternative_rock - author.alternative_rock)
                             + abs(mine.rb - author.rb)
                         ) / 7
                    END AS compatibility
                FROM posts
                LEFT JOIN music_profiles AS mine
                    ON mine.user_id = %s AND mine.analyzed_at IS NOT NULL
                    AND mine.analysis_comment IS NOT NULL
                LEFT JOIN music_profiles AS author
                    ON author.user_id = posts.user_id AND author.analyzed_at IS NOT NULL
                    AND author.analysis_comment IS NOT NULL
            )
        """
        params += (viewer_id,)
        # Engagement decays with age in hours; DNA changes its weight by 0.7–1.7.
        order = """
            (1.0 + like_count + 2.0 * comment_count)
            * COALESCE(0.7 + compatibility / 100.0, 1.0) /
            power(2.0 + greatest(0.0,
                extract(epoch FROM (statement_timestamp() - created_at)) / 3600.0
            ), 1.5) DESC,
            created_at DESC, id DESC
        """

    with connection.cursor() as cursor:
        # One statement keeps count and page consistent while other users post.
        cursor.execute(
            f"""
            WITH {candidates},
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
