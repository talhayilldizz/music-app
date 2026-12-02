from uuid import UUID

from psycopg import Cursor

from app.schemas.follow_schema import ProfileBadgeRead


def award_badges(cursor: Cursor, user_id: UUID, condition_type: str, progress: int = 1) -> None:
    cursor.execute(
        """
        INSERT INTO user_badges (user_id, badge_id)
        SELECT %s, id FROM badges WHERE condition_type = %s AND threshold <= %s
        ON CONFLICT (user_id, badge_id) DO NOTHING
        """,
        (user_id, condition_type, progress),
    )


def list_profile_badges(cursor: Cursor, user_id: UUID, *, include_unearned: bool) -> list[ProfileBadgeRead]:
    cursor.execute(
        """
        SELECT b.id, b.name, b.description, b.icon_url, ub.earned_at
        FROM badges b LEFT JOIN user_badges ub ON ub.badge_id = b.id AND ub.user_id = %s
        WHERE %s OR ub.earned_at IS NOT NULL
        ORDER BY b.threshold DESC, b.name, b.id
        """,
        (user_id, include_unearned),
    )
    return [ProfileBadgeRead.model_validate(row) for row in cursor.fetchall()]
