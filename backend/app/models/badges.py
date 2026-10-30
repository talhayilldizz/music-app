from __future__ import annotations

from typing import TYPE_CHECKING

import uuid

from sqlalchemy import CheckConstraint, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.user_badge import UserBadge

class Badge(Base):
    __tablename__ = "badges"

    __table_args__ = (
        CheckConstraint(
            "threshold >= 0",
            name="ck_badges_threshold_nonnegative",
        ),
    )

    badge_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )

    name: Mapped[str] = mapped_column(
        String(100),
        unique=True,
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    condition_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
    )

    threshold: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
    )

    icon_url: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    user_links: Mapped[list[UserBadge]] = relationship(
        back_populates="badge",
        foreign_keys="UserBadge.badge_id",
    )
