"""Cascade account deletion to records owned by that account."""

from alembic import op

revision = "f51bb8c9140a"
down_revision = "2c7f149de603"
branch_labels = None
depends_on = None

FOREIGN_KEYS = (
    ("auth_sessions", "user_id", "users"),
    ("comments", "post_id", "posts"),
    ("comments", "user_id", "users"),
    ("daily_exchanges", "streak_id", "streaks"),
    ("follows", "follower_id", "users"),
    ("follows", "following_id", "users"),
    ("music_profiles", "user_id", "users"),
    ("post_likes", "post_id", "posts"),
    ("post_likes", "user_id", "users"),
    ("posts", "user_id", "users"),
    ("song_message_requests", "receiver_id", "users"),
    ("song_message_requests", "sender_id", "users"),
    ("song_messages", "receiver_id", "users"),
    ("song_messages", "sender_id", "users"),
    ("spotify_accounts", "user_id", "users"),
    ("streaks", "user_a_id", "users"),
    ("streaks", "user_b_id", "users"),
    ("user_badges", "user_id", "users"),
)


def _replace_foreign_keys(ondelete: str | None) -> None:
    for table, column, parent in FOREIGN_KEYS:
        name = f"{table}_{column}_fkey"
        op.drop_constraint(name, table, type_="foreignkey")
        op.create_foreign_key(name, table, parent, [column], ["id"], ondelete=ondelete)


def upgrade() -> None:
    _replace_foreign_keys("CASCADE")


def downgrade() -> None:
    _replace_foreign_keys(None)
