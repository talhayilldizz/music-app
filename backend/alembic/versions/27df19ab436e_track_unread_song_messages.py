"""Track unread songs and notify recipients of direct messages."""

import sqlalchemy as sa
from alembic import op

revision = "27df19ab436e"
down_revision = "39d13a1d08ec"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("song_messages", sa.Column("read_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index(
        "ix_song_messages_receiver_unread",
        "song_messages",
        ["receiver_id", "sender_id"],
        postgresql_where=sa.text("read_at IS NULL"),
    )
    op.drop_constraint("ck_notifications_type", "notifications", type_="check")
    op.create_check_constraint(
        "ck_notifications_type",
        "notifications",
        "type IN ('follow', 'spotify_connected', 'post_like', 'post_comment', 'song_request', 'song_message')",
    )
    # Joined requests were opened by their recipient during acceptance.
    op.execute(
        """
        UPDATE song_messages m SET read_at = m.sent_at
        FROM song_message_requests r WHERE r.id = m.id AND r.status = 'accepted'
        """
    )
    # Direct messages had no read tracking or notification before this release.
    op.execute(
        """
        INSERT INTO notifications (recipient_id, actor_id, type, event_id, created_at)
        SELECT receiver_id, sender_id, 'song_message', id, sent_at
        FROM song_messages WHERE read_at IS NULL
        ON CONFLICT (recipient_id, type, event_id) DO NOTHING
        """
    )


def downgrade() -> None:
    op.execute("DELETE FROM notifications WHERE type = 'song_message'")
    op.drop_constraint("ck_notifications_type", "notifications", type_="check")
    op.create_check_constraint(
        "ck_notifications_type",
        "notifications",
        "type IN ('follow', 'spotify_connected', 'post_like', 'post_comment', 'song_request')",
    )
    op.drop_index("ix_song_messages_receiver_unread", table_name="song_messages")
    op.drop_column("song_messages", "read_at")
