from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class SongMessageRequest(Base):
    __tablename__ = "song_message_requests"
    __table_args__ = (
        CheckConstraint("sender_id <> receiver_id", name="ck_song_message_requests_not_self"),
        CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected')", name="ck_song_message_requests_status"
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
    sender_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    receiver_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    track_id: Mapped[UUID] = mapped_column(ForeignKey("tracks.id"))
    status: Mapped[str] = mapped_column(String(8), server_default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
