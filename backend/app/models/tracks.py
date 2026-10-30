from __future__ import annotations

from typing import TYPE_CHECKING

import uuid
from datetime import datetime

from sqlalchemy import DateTime, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.post import Post
    from app.models.song_message import SongMessage
    from app.models.track_artist import TrackArtist

class Track(Base):
    __tablename__ = "tracks"

    track_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )

    spotify_track_id: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
    )

    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    album_name: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )

    spotify_url: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    cover_image_url: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    metadata_updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    artist_links: Mapped[list[TrackArtist]] = relationship(
        back_populates="track",
        foreign_keys="TrackArtist.track_id",
    )

    posts: Mapped[list[Post]] = relationship(
        back_populates="track",
        foreign_keys="Post.track_id",
    )

    song_messages: Mapped[list[SongMessage]] = relationship(
        back_populates="track",
        foreign_keys="SongMessage.track_id",
    )
