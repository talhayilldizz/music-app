"""Rename standalone primary keys to id without dropping columns or data."""

from alembic import op

revision = "a83c19e04d52"
down_revision = "377e7021c7c0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column("artists", "artist_id", new_column_name="id")
    op.alter_column("badges", "badge_id", new_column_name="id")
    op.alter_column("tracks", "track_id", new_column_name="id")
    op.alter_column("posts", "post_id", new_column_name="id")
    op.alter_column("comments", "comment_id", new_column_name="id")
    op.alter_column("song_messages", "message_id", new_column_name="id")
    op.alter_column("streaks", "streak_id", new_column_name="id")
    op.alter_column("daily_exchanges", "exchange_id", new_column_name="id")


def downgrade() -> None:
    op.alter_column("daily_exchanges", "id", new_column_name="exchange_id")
    op.alter_column("streaks", "id", new_column_name="streak_id")
    op.alter_column("song_messages", "id", new_column_name="message_id")
    op.alter_column("comments", "id", new_column_name="comment_id")
    op.alter_column("posts", "id", new_column_name="post_id")
    op.alter_column("tracks", "id", new_column_name="track_id")
    op.alter_column("badges", "id", new_column_name="badge_id")
    op.alter_column("artists", "id", new_column_name="artist_id")
