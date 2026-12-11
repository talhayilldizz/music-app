from __future__ import annotations

from typing import TYPE_CHECKING

import uuid
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.daily_exchange import DailyExchange
    from app.models.user import User

class Streak(Base):
    __tablename__ = "streaks"

    __table_args__ = (
        UniqueConstraint(
            "user_a_id",
            "user_b_id",
            name="uq_streaks_user_pair",
        ),
        CheckConstraint(
            "user_a_id < user_b_id",
            name="ck_streaks_user_order",
        ),
        CheckConstraint(
            "current_streak >= 0 AND longest_streak >= 0",
            name="ck_streaks_nonnegative",
        ),
        Index("ix_streaks_user_b_id", "user_b_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )

    user_a_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    user_b_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    current_streak: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        server_default=text("0"),
    )

    longest_streak: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        server_default=text("0"),
    )

    last_completed_date: Mapped[date | None] = mapped_column(
        Date,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    user_a: Mapped[User] = relationship(
        back_populates="streaks_as_a",
        foreign_keys=[user_a_id],
    )

    user_b: Mapped[User] = relationship(
        back_populates="streaks_as_b",
        foreign_keys=[user_b_id],
    )

    daily_exchanges: Mapped[list[DailyExchange]] = relationship(
        back_populates="streak",
        foreign_keys="DailyExchange.streak_id",
    )
