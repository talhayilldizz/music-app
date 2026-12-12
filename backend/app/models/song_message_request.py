from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class SongMessageRequest(Base):
    __tablename__ = "song_message_requests"
    __table_args__ = (
        CheckConstraint("sender_id <> receiver_id", name="ck_song_message_requests_not_self"),
        CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected')", name="ck_song_message_requests_status"
        ),
        CheckConstraint(
            "(message_type = 'song' AND track_id IS NOT NULL AND text_content IS NULL) OR "
            "(message_type = 'text' AND track_id IS NULL AND text_content IS NOT NULL "
            "AND text_content ~ '^gAAAA[A-Za-z0-9_-]+={0,2}$' AND char_length(text_content) <= 12000)",
            name="ck_song_message_requests_content",
        ),
        Index(
            "uq_song_message_requests_pending_pair", "sender_id", "receiver_id",
            unique=True, postgresql_where=text("status = 'pending'"),
        ),
        Index(
            "ix_song_message_requests_incoming", "receiver_id", "created_at", "id",
            postgresql_where=text("status = 'pending'"),
        ),
        Index("ix_song_message_requests_pair_status", "sender_id", "receiver_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True)
    sender_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    receiver_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    track_id: Mapped[UUID | None] = mapped_column(ForeignKey("tracks.id"))
    message_type: Mapped[str] = mapped_column(String(4), server_default="song")
    text_content: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(8), server_default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
