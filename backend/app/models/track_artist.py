from __future__ import annotations

from typing import TYPE_CHECKING

import uuid

from sqlalchemy import ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.artist import Artist
    from app.models.tracks import Track

class TrackArtist(Base):
    __tablename__ = "track_artists"

    __table_args__ = (
        Index("ix_track_artists_artist_id", "artist_id"),
    )

    track_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tracks.track_id"),
        primary_key=True,
        nullable=False,
    )

    artist_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("artists.artist_id"),
        primary_key=True,
        nullable=False,
    )

    track: Mapped[Track] = relationship(
        back_populates="artist_links",
        foreign_keys=[track_id],
    )

    artist: Mapped[Artist] = relationship(
        back_populates="track_links",
        foreign_keys=[artist_id],
    )
