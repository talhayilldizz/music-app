"""Add text messages and notifications for new conversations."""

import sqlalchemy as sa
from alembic import op

revision = "b72e48a1c930"
down_revision = "27df19ab436e"
branch_labels = None
depends_on = None

MESSAGE_TABLES = ("song_messages", "song_message_requests")
CONTENT_CHECK = (
    "(message_type = 'song' AND track_id IS NOT NULL AND text_content IS NULL) OR "
    "(message_type = 'text' AND track_id IS NULL AND text_content IS NOT NULL "
    "AND text_content ~ '[^[:space:]]' AND char_length(text_content) <= 2000)"
)
NOTIFICATION_TYPES = "'follow', 'spotify_connected', 'post_like', 'post_comment', 'song_request', 'song_message'"


def upgrade() -> None:
    for table in MESSAGE_TABLES:
        op.add_column(table, sa.Column("message_type", sa.String(4), nullable=False, server_default="song"))
        op.add_column(table, sa.Column("text_content", sa.Text(), nullable=True))
        op.alter_column(table, "track_id", nullable=True)
        op.create_check_constraint(f"ck_{table}_content", table, CONTENT_CHECK)
    op.drop_constraint("ck_notifications_type", "notifications", type_="check")
    op.create_check_constraint(
        "ck_notifications_type", "notifications", f"type IN ({NOTIFICATION_TYPES}, 'conversation_started')",
    )


def downgrade() -> None:
    # A song-only schema cannot represent text rows. Stop instead of dropping messages.
    for table in MESSAGE_TABLES:
        op.get_bind().execute(sa.text(f"LOCK TABLE {table} IN ACCESS EXCLUSIVE MODE"))
        if op.get_bind().scalar(sa.text(f"SELECT EXISTS (SELECT 1 FROM {table} WHERE message_type = 'text')")):
            raise RuntimeError("Cannot downgrade while text messages or requests exist.")
    op.drop_constraint("ck_notifications_type", "notifications", type_="check")
    op.execute("UPDATE notifications SET type = 'song_message' WHERE type = 'conversation_started'")
    op.create_check_constraint("ck_notifications_type", "notifications", f"type IN ({NOTIFICATION_TYPES})")
    for table in MESSAGE_TABLES:
        op.alter_column(table, "track_id", nullable=False)
        op.drop_constraint(f"ck_{table}_content", table, type_="check")
        op.drop_column(table, "text_content")
        op.drop_column(table, "message_type")
