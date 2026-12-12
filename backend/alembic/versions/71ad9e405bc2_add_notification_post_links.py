"""Keep the target post on engagement notifications."""

from alembic import op
import sqlalchemy as sa

revision = "71ad9e405bc2"
down_revision = "d4e8c21f9a70"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("notifications", sa.Column("post_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_notifications_post_id", "notifications", "posts",
        ["post_id"], ["id"], ondelete="SET NULL",
    )
    op.create_index("ix_notifications_post_id", "notifications", ["post_id"])
    # Comment events retain their comment ID. Old like event IDs were random
    # and have no stored mapping to a post, so they cannot be backfilled.
    op.execute("""
        UPDATE notifications n SET post_id = c.post_id
        FROM comments c JOIN posts p ON p.id = c.post_id
        WHERE n.type = 'post_comment' AND n.event_id = c.id
          AND n.actor_id = c.user_id AND n.recipient_id = p.user_id
    """)


def downgrade() -> None:
    op.drop_index("ix_notifications_post_id", table_name="notifications")
    op.drop_constraint("fk_notifications_post_id", "notifications", type_="foreignkey")
    op.drop_column("notifications", "post_id")
