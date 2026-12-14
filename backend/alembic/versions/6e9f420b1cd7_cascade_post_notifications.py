"""Remove linked notifications when a post is deleted."""

from alembic import op

revision = "6e9f420b1cd7"
down_revision = "71ad9e405bc2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("fk_notifications_post_id", "notifications", type_="foreignkey")
    op.create_foreign_key(
        "fk_notifications_post_id", "notifications", "posts",
        ["post_id"], ["id"], ondelete="CASCADE",
    )


def downgrade() -> None:
    op.drop_constraint("fk_notifications_post_id", "notifications", type_="foreignkey")
    op.create_foreign_key(
        "fk_notifications_post_id", "notifications", "posts",
        ["post_id"], ["id"], ondelete="SET NULL",
    )
