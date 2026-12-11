from __future__ import annotations

from typing import TYPE_CHECKING

import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    SmallInteger,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.user import User

class MusicProfile(Base):
    __tablename__ = "music_profiles"

    __table_args__ = (
        CheckConstraint(
            "hip_hop BETWEEN 0 AND 10",
            name="ck_music_profiles_hip_hop",
        ),
        CheckConstraint(
            "pop BETWEEN 0 AND 10",
            name="ck_music_profiles_pop",
        ),
        CheckConstraint(
            "rock BETWEEN 0 AND 10",
            name="ck_music_profiles_rock",
        ),
        CheckConstraint(
            "trap BETWEEN 0 AND 10",
            name="ck_music_profiles_trap",
        ),
        CheckConstraint(
            "drill BETWEEN 0 AND 10",
            name="ck_music_profiles_drill",
        ),
        CheckConstraint(
            "alternative_rock BETWEEN 0 AND 10",
            name="ck_music_profiles_alternative_rock",
        ),
        CheckConstraint(
            "rb BETWEEN 0 AND 10",
            name="ck_music_profiles_rb",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )

    hip_hop: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
    )

    pop: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
    )

    rock: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
    )

    trap: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
    )

    drill: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
    )

    alternative_rock: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
    )

    rb: Mapped[int] = mapped_column(
        SmallInteger,
        nullable=False,
    )

    analysis_comment: Mapped[str | None] = mapped_column(Text, nullable=True)

    analyzed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    analysis_version: Mapped[str | None] = mapped_column(
        String(32),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    user: Mapped[User] = relationship(
        back_populates="music_profile",
        foreign_keys=[user_id],
    )
