"""Allow post like and comment notifications."""

from alembic import op

revision = "84d2f6a91c3b"
down_revision = "e6b1937a42c0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_notifications_type", "notifications", type_="check")
    op.create_check_constraint(
        "ck_notifications_type",
        "notifications",
        "type IN ('follow', 'spotify_connected', 'post_like', 'post_comment')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_notifications_type", "notifications", type_="check")
    op.create_check_constraint(
        "ck_notifications_type",
        "notifications",
        "type IN ('follow', 'spotify_connected')",
    )