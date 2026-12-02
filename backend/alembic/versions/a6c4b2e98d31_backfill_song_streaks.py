"""Build daily exchanges and streak totals from delivered song messages."""

from alembic import op

revision = "a6c4b2e98d31"
down_revision = "b72e48a1c930"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Keep new messages out of the historical snapshot until the aggregates are ready.
    op.execute("LOCK TABLE song_messages IN SHARE ROW EXCLUSIVE MODE")
    op.execute(
        """
        INSERT INTO streaks (user_a_id, user_b_id)
        SELECT DISTINCT least(sender_id, receiver_id), greatest(sender_id, receiver_id)
        FROM song_messages WHERE message_type = 'song'
        ON CONFLICT (user_a_id, user_b_id) DO NOTHING
        """
    )
    op.execute(
        """
        WITH daily AS (
            SELECT s.id AS streak_id, (m.sent_at AT TIME ZONE 'Europe/Istanbul')::date AS exchange_date,
                min(m.sent_at) FILTER (WHERE m.sender_id = s.user_a_id) AS a_first,
                min(m.sent_at) FILTER (WHERE m.sender_id = s.user_b_id) AS b_first
            FROM song_messages m JOIN streaks s
                ON s.user_a_id = least(m.sender_id, m.receiver_id)
                AND s.user_b_id = greatest(m.sender_id, m.receiver_id)
            WHERE m.message_type = 'song'
            GROUP BY s.id, exchange_date
        )
        INSERT INTO daily_exchanges (streak_id, exchange_date, user_a_sent, user_b_sent, completed_at)
        SELECT streak_id, exchange_date, a_first IS NOT NULL, b_first IS NOT NULL,
            CASE WHEN a_first IS NOT NULL AND b_first IS NOT NULL THEN greatest(a_first, b_first) END
        FROM daily
        ON CONFLICT (streak_id, exchange_date) DO UPDATE SET
            user_a_sent = EXCLUDED.user_a_sent,
            user_b_sent = EXCLUDED.user_b_sent,
            completed_at = EXCLUDED.completed_at
        """
    )
    op.execute(
        """
        WITH completed AS (
            SELECT streak_id, exchange_date,
                exchange_date - (row_number() OVER (PARTITION BY streak_id ORDER BY exchange_date))::int AS run
            FROM daily_exchanges WHERE completed_at IS NOT NULL
        ), runs AS (
            SELECT streak_id, max(exchange_date) AS last_day, count(*)::int AS days
            FROM completed GROUP BY streak_id, run
        ), summary AS (
            SELECT streak_id, max(last_day) AS last_day, max(days) AS longest,
                (array_agg(days ORDER BY last_day DESC))[1] AS latest
            FROM runs GROUP BY streak_id
        )
        UPDATE streaks s SET last_completed_date = summary.last_day,
            current_streak = summary.latest, longest_streak = summary.longest
        FROM summary WHERE s.id = summary.streak_id
        """
    )


def downgrade() -> None:
    # The derived records remain available if the new application code is rolled back.
    pass
