from __future__ import annotations

from typing import TYPE_CHECKING

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.user import User

class Follow(Base):
    __tablename__ = "follows"

    __table_args__ = (
        CheckConstraint(
            "follower_id <> following_id",
            name="ck_follows_not_self",
        ),
        Index(
            "ix_follows_following_id_created_at",
            "following_id",
            "created_at",
        ),
    )

    follower_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
    )

    following_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    follower: Mapped[User] = relationship(
        back_populates="following_links",
        foreign_keys=[follower_id],
    )

    following: Mapped[User] = relationship(
        back_populates="follower_links",
        foreign_keys=[following_id],
    )
