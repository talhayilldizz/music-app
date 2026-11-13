from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, SmallInteger, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class MusicProfileArtist(Base):
    __tablename__ = "music_profile_artists"
    __table_args__ = (
        CheckConstraint("position BETWEEN 1 AND 3", name="ck_music_profile_artists_position"),
        UniqueConstraint("music_profile_id", "artist_id", name="uq_music_profile_artists_artist"),
    )

    music_profile_id: Mapped[UUID] = mapped_column(
        ForeignKey("music_profiles.id", ondelete="CASCADE"), primary_key=True,
    )
    position: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    artist_id: Mapped[UUID] = mapped_column(ForeignKey("artists.id"), nullable=False)


class MusicProfileTrack(Base):
    __tablename__ = "music_profile_tracks"
    __table_args__ = (
        CheckConstraint("position BETWEEN 1 AND 3", name="ck_music_profile_tracks_position"),
        UniqueConstraint("music_profile_id", "track_id", name="uq_music_profile_tracks_track"),
    )

    music_profile_id: Mapped[UUID] = mapped_column(
        ForeignKey("music_profiles.id", ondelete="CASCADE"), primary_key=True,
    )
    position: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    track_id: Mapped[UUID] = mapped_column(ForeignKey("tracks.id"), nullable=False)
