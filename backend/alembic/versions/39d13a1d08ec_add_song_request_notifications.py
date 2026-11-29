"""Notify recipients about pending song requests."""

from alembic import op

revision = "39d13a1d08ec"
down_revision = "f3b2a7936e14"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_notifications_type", "notifications", type_="check")
    op.create_check_constraint(
        "ck_notifications_type",
        "notifications",
        "type IN ('follow', 'spotify_connected', 'post_like', 'post_comment', 'song_request')",
    )
    op.execute(
        """
        INSERT INTO notifications (recipient_id, actor_id, type, event_id, created_at)
        SELECT receiver_id, sender_id, 'song_request', id, created_at
        FROM song_message_requests WHERE status = 'pending'
        ON CONFLICT (recipient_id, type, event_id) DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM notifications WHERE type = 'song_request'")
    op.drop_constraint("ck_notifications_type", "notifications", type_="check")
    op.create_check_constraint(
        "ck_notifications_type",
        "notifications",
        "type IN ('follow', 'spotify_connected', 'post_like', 'post_comment')",
    )
