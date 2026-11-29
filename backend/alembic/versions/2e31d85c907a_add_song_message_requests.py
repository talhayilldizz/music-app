"""Store song invitations until the recipient makes a decision."""

import sqlalchemy as sa
from alembic import op

revision = "2e31d85c907a"
down_revision = "84d2f6a91c3b"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "song_message_requests",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("sender_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("receiver_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("track_id", sa.Uuid(), sa.ForeignKey("tracks.id"), nullable=False),
        sa.Column("status", sa.String(8), nullable=False, server_default="pending"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("sender_id <> receiver_id", name="ck_song_message_requests_not_self"),
        sa.CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected')", name="ck_song_message_requests_status"
        ),
    )
    op.create_index(
        "uq_song_message_requests_pending_pair", "song_message_requests", ["sender_id", "receiver_id"],
        unique=True, postgresql_where=sa.text("status = 'pending'"),
    )
    op.create_index(
        "ix_song_message_requests_incoming", "song_message_requests", ["receiver_id", "created_at", "id"],
        postgresql_where=sa.text("status = 'pending'"),
    )
    op.create_index(
        "ix_song_message_requests_pair_status", "song_message_requests", ["sender_id", "receiver_id", "status"],
    )


def downgrade() -> None:
    op.drop_table("song_message_requests")
