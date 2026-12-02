from datetime import datetime
from uuid import UUID

from psycopg import Cursor

from app.schemas.message_schema import ChatStreak


def record_song_exchange(cursor: Cursor, sender: UUID, receiver: UUID, sent_at: datetime) -> None:
    # Both message insertion paths already hold the same transaction lock for this pair.
    user_a, user_b = sorted((sender, receiver))
    cursor.execute(
        """
        INSERT INTO streaks (user_a_id, user_b_id) VALUES (%s, %s)
        ON CONFLICT (user_a_id, user_b_id) DO NOTHING
        """,
        (user_a, user_b),
    )
    cursor.execute(
        """
        INSERT INTO daily_exchanges (streak_id, exchange_date, user_a_sent, user_b_sent)
        SELECT id, (%(sent_at)s AT TIME ZONE 'Europe/Istanbul')::date, %(a_sent)s, %(b_sent)s
        FROM streaks WHERE user_a_id = %(user_a)s AND user_b_id = %(user_b)s
        ON CONFLICT (streak_id, exchange_date) DO UPDATE SET
            user_a_sent = daily_exchanges.user_a_sent OR EXCLUDED.user_a_sent,
            user_b_sent = daily_exchanges.user_b_sent OR EXCLUDED.user_b_sent,
            completed_at = CASE
                WHEN (daily_exchanges.user_a_sent OR EXCLUDED.user_a_sent)
                 AND (daily_exchanges.user_b_sent OR EXCLUDED.user_b_sent) THEN %(sent_at)s
            END
        WHERE daily_exchanges.completed_at IS NULL
        RETURNING streak_id, exchange_date, completed_at
        """,
        {"a_sent": sender == user_a, "b_sent": sender == user_b,
         "user_a": user_a, "user_b": user_b, "sent_at": sent_at},
    )
    exchange = cursor.fetchone()
    if exchange is None or exchange["completed_at"] is None:
        return

    cursor.execute(
        """
        WITH updated AS (
            SELECT id, CASE WHEN last_completed_date = %(day)s - 1
                THEN current_streak + 1 ELSE 1 END AS days
            FROM streaks WHERE id = %(id)s
                AND (last_completed_date IS NULL OR last_completed_date < %(day)s)
        )
        UPDATE streaks s SET current_streak = updated.days,
            longest_streak = greatest(s.longest_streak, updated.days),
            last_completed_date = %(day)s
        FROM updated WHERE s.id = updated.id
        """,
        {"day": exchange["exchange_date"], "id": exchange["streak_id"]},
    )


def read_chat_streak(cursor: Cursor, viewer: UUID, peer: UUID, now: datetime) -> ChatStreak:
    user_a, user_b = sorted((viewer, peer))
    cursor.execute(
        """
        WITH clock AS (SELECT (%(now)s AT TIME ZONE 'Europe/Istanbul')::date AS today)
        SELECT CASE WHEN s.last_completed_date >= clock.today - 1
                    THEN s.current_streak ELSE 0 END AS current_streak,
            coalesce(s.longest_streak, 0) AS longest_streak,
            coalesce(d.user_a_sent, false) AS a_sent,
            coalesce(d.user_b_sent, false) AS b_sent,
            ceil(extract(epoch FROM (
                ((clock.today + 1)::timestamp AT TIME ZONE 'Europe/Istanbul') - %(now)s
            )))::int AS seconds_until_reset
        FROM clock LEFT JOIN streaks s ON s.user_a_id = %(a)s AND s.user_b_id = %(b)s
        LEFT JOIN daily_exchanges d ON d.streak_id = s.id AND d.exchange_date = clock.today
        """,
        {"now": now, "a": user_a, "b": user_b},
    )
    row = cursor.fetchone()
    return ChatStreak(
        current_streak=row["current_streak"], longest_streak=row["longest_streak"],
        viewer_sent_today=row["a_sent" if viewer == user_a else "b_sent"],
        peer_sent_today=row["b_sent" if viewer == user_a else "a_sent"],
        seconds_until_reset=row["seconds_until_reset"],
    )
