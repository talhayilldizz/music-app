from uuid import UUID

from fastapi import HTTPException
from psycopg import Connection, Cursor

from app.schemas.notification_schema import NotificationPage, NotificationRead, UnreadCount
from typing import Literal


def notify_spotify_followers(cursor: Cursor, actor_id: UUID, account_id: UUID) -> None:
    cursor.execute(
        """
        INSERT INTO notifications (recipient_id, actor_id, type, event_id)
        SELECT follower_id, following_id, 'spotify_connected', %s
        FROM follows
        WHERE following_id = %s
        ON CONFLICT (recipient_id, type, event_id) DO NOTHING
        """,
        (account_id, actor_id),
    )


def list_notifications(
    connection: Connection, recipient_id: UUID, limit: int, offset: int
) -> NotificationPage:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT n.id, n.actor_id, u.username, u.profile_image_url, n.type,
                n.created_at, n.read_at, n.post_id
            FROM notifications AS n
            JOIN users AS u ON u.id = n.actor_id
            WHERE n.recipient_id = %s
            ORDER BY n.created_at DESC, n.id DESC
            LIMIT %s OFFSET %s
            """,
            (recipient_id, limit + 1, offset),
        )
        rows = cursor.fetchall()

    return NotificationPage(
        items=[NotificationRead(**row) for row in rows[:limit]],
        next_offset=offset + limit if len(rows) > limit else None,
    )


def count_unread(connection: Connection, recipient_id: UUID) -> UnreadCount:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT count(*) AS count FROM notifications WHERE recipient_id = %s AND read_at IS NULL",
            (recipient_id,),
        )
        return UnreadCount(**cursor.fetchone())


def mark_read(connection: Connection, recipient_id: UUID, notification_id: UUID) -> None:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE notifications
            SET read_at = COALESCE(read_at, now())
            WHERE id = %s AND recipient_id = %s
            """,
            (notification_id, recipient_id),
        )
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Bildirim bulunamadı.")


def mark_all_read(connection: Connection, recipient_id: UUID) -> None:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE notifications SET read_at = now()
            WHERE recipient_id = %s AND read_at IS NULL
            """,
            (recipient_id,),
        )


def notify_message_event(
    cursor: Cursor, sender: UUID, receiver: UUID, event_id: UUID,
    notification_type: Literal["song_request", "conversation_started"],
) -> None:
    cursor.execute(
        """
        INSERT INTO notifications (recipient_id, actor_id, type, event_id)
        VALUES (%s, %s, %s, %s)
        ON CONFLICT (recipient_id, type, event_id) DO NOTHING
        """,
        (receiver, sender, notification_type, event_id),
    )


def mark_song_request_read(cursor: Cursor, receiver: UUID, request_id: UUID) -> None:
    cursor.execute(
        """
        UPDATE notifications SET read_at = now()
        WHERE recipient_id = %s AND type = 'song_request' AND event_id = %s AND read_at IS NULL
        """,
        (receiver, request_id),
    )


def notify_post_owner(
    cursor: Cursor,
    post_id: UUID,
    actor_id: UUID,
    notification_type: Literal["post_like", "post_comment"],
    event_id: UUID,
) -> None:

    cursor.execute(
        """
        INSERT INTO notifications (recipient_id, actor_id, type, event_id, post_id)
        SELECT p.user_id, %s, %s, %s, p.id
        FROM posts AS p
        WHERE p.id = %s AND p.user_id <> %s
        ON CONFLICT (recipient_id, type, event_id) DO NOTHING
        """,
        (actor_id,notification_type,event_id,post_id,actor_id)
    )
