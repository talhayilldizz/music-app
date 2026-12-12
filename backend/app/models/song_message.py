from __future__ import annotations

from typing import TYPE_CHECKING

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.tracks import Track
    from app.models.user import User

class SongMessage(Base):
    __tablename__ = "song_messages"

    __table_args__ = (
        CheckConstraint(
            "sender_id <> receiver_id",
            name="ck_song_messages_not_self",
        ),
        CheckConstraint(
            "(message_type = 'song' AND track_id IS NOT NULL AND text_content IS NULL) OR "
            "(message_type = 'text' AND track_id IS NULL AND text_content IS NOT NULL "
            "AND text_content ~ '^gAAAA[A-Za-z0-9_-]+={0,2}$' AND char_length(text_content) <= 12000)",
            name="ck_song_messages_content",
        ),
        Index(
            "ix_song_messages_sender_receiver_sent_at",
            "sender_id",
            "receiver_id",
            "sent_at",
        ),
        Index(
            "ix_song_messages_receiver_sent_at",
            "receiver_id",
            "sent_at",
        ),
        Index("ix_song_messages_track_id", "track_id"),
        Index(
            "ix_song_messages_receiver_unread", "receiver_id", "sender_id",
            postgresql_where=text("read_at IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )

    sender_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    receiver_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    track_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tracks.id"),
    )
    message_type: Mapped[str] = mapped_column(String(4), server_default="song")
    text_content: Mapped[str | None] = mapped_column(Text)

    sent_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    sender: Mapped[User] = relationship(
        back_populates="sent_messages",
        foreign_keys=[sender_id],
    )

    receiver: Mapped[User] = relationship(
        back_populates="received_messages",
        foreign_keys=[receiver_id],
    )

    track: Mapped[Track | None] = relationship(
        back_populates="song_messages",
        foreign_keys=[track_id],
    )
