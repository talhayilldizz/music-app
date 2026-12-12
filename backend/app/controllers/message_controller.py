from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from psycopg import Connection, Cursor

from app.controllers.catalog_controller import TRACK_JSON, save_catalog
from app.controllers.notification_controller import mark_song_request_read, notify_message_event
from app.controllers.streak_controller import read_chat_streak, record_song_exchange
from app.schemas.message_schema import (
    ChatUser,
    ConversationPage,
    MessageCounts,
    MessageSend,
    SongHistory,
    SongRequestPage,
    SongSendResult,
)
from app.services.message_crypto import decrypt_message, encrypt_message
from app.services.spotify.catalog import get_track


PAIR = """
    (sender_id = %(viewer)s AND receiver_id = %(peer)s
     OR sender_id = %(peer)s AND receiver_id = %(viewer)s)
"""
OPTIONAL_TRACK_JSON = f"CASE WHEN t.id IS NOT NULL THEN {TRACK_JSON} END"


def lock_pair(cursor: Cursor, first: UUID, second: UUID) -> None:
    # One order for both directions, including a concurrent accept and send.
    user_a, user_b = sorted((first, second))
    cursor.execute(
        "SELECT pg_advisory_xact_lock(hashtext('song-message-pair'), hashtext(%s))",
        (f"{user_a}:{user_b}",),
    )


def chat_user(cursor: Cursor, user_id: UUID) -> ChatUser:
    cursor.execute("SELECT id, username, profile_image_url FROM users WHERE id = %s", (user_id,))
    row = cursor.fetchone()
    if row is None:
        raise HTTPException(404, "Kullanıcı bulunamadı.")
    return ChatUser.model_validate(row)


def insert_message(
    cursor: Cursor, message_id: UUID, sender: UUID, receiver: UUID, track: UUID | None,
    message_type: str, content: str | None, *, recipient_read: bool = False,
) -> None:
    cursor.execute(
        """
        INSERT INTO song_messages (id, sender_id, receiver_id, track_id, message_type, text_content, sent_at, read_at)
        SELECT %s, %s, %s, %s, %s, %s, received_at, CASE WHEN %s THEN received_at END
        FROM (SELECT clock_timestamp() AS received_at) t
        RETURNING sent_at
        """,
        (message_id, sender, receiver, track, message_type, encrypt_message(content), recipient_read),
    )
    if message_type == "song":
        record_song_exchange(cursor, sender, receiver, cursor.fetchone()["sent_at"])


def send_message(connection: Connection, sender: UUID, data: MessageSend) -> SongSendResult:
    receiver = data.receiver_id
    if sender == receiver:
        raise HTTPException(422, "Kendine mesaj gönderemezsin.")
    pair = {"viewer": sender, "peer": receiver}
    with connection.cursor() as cursor:
        # A single operation ID is valid across both storage paths and retries.
        cursor.execute(
            "SELECT pg_advisory_xact_lock(hashtext('song-message-operation'), hashtext(%s))",
            (str(data.request_id),),
        )
        lock_pair(cursor, sender, receiver)
        cursor.execute(
            """
            SELECT sender_id, receiver_id, t.spotify_track_id, status, message_type, text_content
            FROM (
                SELECT sender_id, receiver_id, track_id, status, message_type, text_content, 0 AS priority
                FROM song_message_requests WHERE id = %(id)s
                UNION ALL
                SELECT sender_id, receiver_id, track_id, 'sent' AS status, message_type, text_content, 1 AS priority
                FROM song_messages WHERE id = %(id)s
            ) AS operation LEFT JOIN tracks t ON t.id = operation.track_id
            ORDER BY priority LIMIT 1
            """,
            {"id": data.request_id},
        )
        existing = cursor.fetchone()
        if existing:
            if (
                existing["sender_id"], existing["receiver_id"], existing["message_type"],
                existing["spotify_track_id"], decrypt_message(existing["text_content"]),
            ) != (
                sender, receiver, data.message_type, data.spotify_track_id, data.text_content,
            ):
                raise HTTPException(409, "Bu işlem kimliği başka bir mesaj gönderiminde kullanılmış.")
            return SongSendResult(id=data.request_id, status=existing["status"])

        chat_user(cursor, receiver)
        cursor.execute(
            f"""
            SELECT (EXISTS (
                SELECT 1 FROM follows WHERE follower_id = %(viewer)s AND following_id = %(peer)s
            ) AND EXISTS (
                SELECT 1 FROM follows WHERE follower_id = %(peer)s AND following_id = %(viewer)s
            )) OR EXISTS (
                SELECT 1 FROM song_message_requests WHERE {PAIR} AND status = 'accepted'
            ) AS can_send,
            EXISTS (SELECT 1 FROM song_messages WHERE {PAIR}) AS has_conversation
            """,
            pair,
        )
        permission = cursor.fetchone()
        can_send = permission["can_send"]
        if not can_send:
            cursor.execute(
                """
                SELECT 1 FROM song_message_requests
                WHERE sender_id = %s AND receiver_id = %s AND status = 'pending'
                """,
                (sender, receiver),
            )
            if cursor.fetchone():
                raise HTTPException(409, "Bu kullanıcıya gönderdiğin bekleyen bir mesaj isteği var.")

        track_id = None
        if data.spotify_track_id is not None:
            track = get_track(data.spotify_track_id)
            _, track_ids = save_catalog(connection, [], [track])
            track_id = track_ids[track.id]
        if can_send:
            insert_message(cursor, data.request_id, sender, receiver, track_id, data.message_type, data.text_content)
            if not permission["has_conversation"]:
                notify_message_event(cursor, sender, receiver, data.request_id, "conversation_started")
            return SongSendResult(id=data.request_id, status="sent")

        cursor.execute(
            """
            INSERT INTO song_message_requests (id, sender_id, receiver_id, track_id, message_type, text_content)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (data.request_id, sender, receiver, track_id, data.message_type, encrypt_message(data.text_content)),
        )
        notify_message_event(cursor, sender, receiver, data.request_id, "song_request")
        return SongSendResult(id=data.request_id, status="pending")


def decide_request(connection: Connection, receiver: UUID, request_id: UUID, status: str) -> SongSendResult:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT sender_id FROM song_message_requests WHERE id = %s AND receiver_id = %s",
            (request_id, receiver),
        )
        owner = cursor.fetchone()
        if owner is None:
            raise HTTPException(404, "Mesaj isteği bulunamadı.")
        sender = owner["sender_id"]
        lock_pair(cursor, sender, receiver)
        cursor.execute(
            """
            SELECT track_id, status, message_type, text_content
            FROM song_message_requests WHERE id = %s AND receiver_id = %s
            """,
            (request_id, receiver),
        )
        row = cursor.fetchone()
        if row["status"] != status:
            if row["status"] != "pending":
                raise HTTPException(409, "Bu mesaj isteği daha önce sonuçlandı.")
            if status == "accepted":
                insert_message(
                    cursor, request_id, sender, receiver, row["track_id"],
                    row["message_type"], decrypt_message(row["text_content"]), recipient_read=True,
                )
            cursor.execute("UPDATE song_message_requests SET status = %s WHERE id = %s", (status, request_id))
            mark_song_request_read(cursor, receiver, request_id)
    return SongSendResult(id=request_id, status=status)


def list_requests(connection: Connection, receiver: UUID, limit: int, offset: int) -> SongRequestPage:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT r.id, r.created_at, r.message_type, r.text_content, {OPTIONAL_TRACK_JSON} AS track,
                jsonb_build_object('id', u.id, 'username', u.username, 'profile_image_url', u.profile_image_url) AS sender
            FROM song_message_requests r
            JOIN users u ON u.id = r.sender_id
            LEFT JOIN tracks t ON t.id = r.track_id
            WHERE r.receiver_id = %s AND r.status = 'pending'
            ORDER BY r.created_at DESC, r.id DESC LIMIT %s OFFSET %s
            """,
            (receiver, limit + 1, offset),
        )
        rows = cursor.fetchall()
    for row in rows[:limit]:
        row["text_content"] = decrypt_message(row["text_content"])
    return SongRequestPage(items=rows[:limit], next_offset=offset + limit if len(rows) > limit else None)


def count_pending_requests(connection: Connection, receiver: UUID) -> int:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT count(*) AS count FROM song_message_requests WHERE receiver_id = %s AND status = 'pending'",
            (receiver,),
        )
        return cursor.fetchone()["count"]


def get_message_counts(connection: Connection, viewer: UUID) -> MessageCounts:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                (SELECT count(*) FROM song_message_requests
                  WHERE receiver_id = %(viewer)s AND status = 'pending') AS pending_requests,
                count(*) AS unread_messages,
                count(DISTINCT sender_id) AS unread_conversations
            FROM song_messages
            WHERE receiver_id = %(viewer)s AND read_at IS NULL
            """,
            {"viewer": viewer},
        )
        return MessageCounts.model_validate(cursor.fetchone())


def mark_conversation_read(connection: Connection, viewer: UUID, peer: UUID, through: UUID) -> None:
    params = {"viewer": viewer, "peer": peer, "through": through}
    with connection.cursor() as cursor:
        cursor.execute(f"SELECT sent_at FROM song_messages WHERE id = %(through)s AND {PAIR}", params)
        boundary = cursor.fetchone()
        if boundary is None:
            raise HTTPException(404, "Mesaj bulunamadı.")
        cursor.execute(
            """
            WITH read_messages AS (
                UPDATE song_messages SET read_at = clock_timestamp()
                WHERE sender_id = %(peer)s AND receiver_id = %(viewer)s AND read_at IS NULL
                  AND (sent_at, id) <= (%(sent_at)s, %(through)s)
                RETURNING id
            )
            UPDATE notifications SET read_at = clock_timestamp()
            WHERE recipient_id = %(viewer)s AND type IN ('song_message', 'conversation_started') AND read_at IS NULL
              AND event_id IN (SELECT id FROM read_messages)
            """,
            {**params, "sent_at": boundary["sent_at"]},
        )


def list_conversations(connection: Connection, viewer: UUID, limit: int, offset: int) -> ConversationPage:
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            WITH participant_messages AS (
                SELECT id, receiver_id AS peer_id, sender_id, track_id, message_type, text_content, sent_at, false AS unread
                FROM song_messages WHERE sender_id = %(viewer)s
                UNION ALL
                SELECT id, sender_id AS peer_id, sender_id, track_id, message_type, text_content, sent_at,
                    read_at IS NULL AS unread
                FROM song_messages WHERE receiver_id = %(viewer)s
            ), latest AS (
                SELECT DISTINCT ON (peer_id) *, count(*) FILTER (WHERE unread) OVER (PARTITION BY peer_id) AS unread_count
                FROM participant_messages
                ORDER BY peer_id, sent_at DESC, id DESC
            ), page AS (
                SELECT * FROM latest ORDER BY sent_at DESC, id DESC LIMIT %(limit)s OFFSET %(offset)s
            )
            SELECT jsonb_build_object('id', u.id, 'username', u.username, 'profile_image_url', u.profile_image_url) AS peer,
                jsonb_build_object('id', m.id, 'sender_id', m.sender_id, 'sent_at', m.sent_at,
                    'message_type', m.message_type, 'text_content', m.text_content,
                    'track', {OPTIONAL_TRACK_JSON}) AS last_message, m.unread_count
            FROM page m
            JOIN users u ON u.id = m.peer_id
            LEFT JOIN tracks t ON t.id = m.track_id
            ORDER BY m.sent_at DESC, m.id DESC
            """,
            {"viewer": viewer, "limit": limit + 1, "offset": offset},
        )
        rows = cursor.fetchall()
    for row in rows[:limit]:
        row["last_message"]["text_content"] = decrypt_message(row["last_message"]["text_content"])
    return ConversationPage(items=rows[:limit], next_offset=offset + limit if len(rows) > limit else None)


def song_history(connection: Connection, viewer: UUID, peer: UUID, limit: int, before: UUID | None) -> SongHistory:
    if viewer == peer:
        raise HTTPException(404, "Sohbet bulunamadı.")
    params = {"viewer": viewer, "peer": peer, "limit": limit + 1, "before": before}
    with connection.cursor() as cursor:
        user = chat_user(cursor, peer)
        if before is not None:
            cursor.execute(f"SELECT sent_at FROM song_messages WHERE id = %(before)s AND {PAIR}", params)
            anchor = cursor.fetchone()
            if anchor is None:
                raise HTTPException(404, "Mesaj bulunamadı.")
            params["sent_at"] = anchor["sent_at"]
        older = "AND (m.sent_at, m.id) < (%(sent_at)s, %(before)s)" if before is not None else ""
        cursor.execute(
            f"""
            SELECT m.id, m.sender_id, m.sent_at, m.message_type, m.text_content, {OPTIONAL_TRACK_JSON} AS track
            FROM song_messages m LEFT JOIN tracks t ON t.id = m.track_id
            WHERE {PAIR} {older}
            ORDER BY m.sent_at DESC, m.id DESC LIMIT %(limit)s
            """,
            params,
        )
        rows = cursor.fetchall()
        streak = read_chat_streak(cursor, viewer, peer, datetime.now(UTC))
    for row in rows[:limit]:
        row["text_content"] = decrypt_message(row["text_content"])
    return SongHistory(
        peer=user, items=rows[:limit], next_before=rows[limit - 1]["id"] if len(rows) > limit else None,
        streak=streak,
    )
