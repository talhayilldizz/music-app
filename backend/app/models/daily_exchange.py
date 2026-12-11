from __future__ import annotations

from typing import TYPE_CHECKING

import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    false,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.streak import Streak

class DailyExchange(Base):
    __tablename__ = "daily_exchanges"

    __table_args__ = (
        UniqueConstraint(
            "streak_id",
            "exchange_date",
            name="uq_daily_exchanges_streak_date",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )

    streak_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("streaks.id", ondelete="CASCADE"),
        nullable=False,
    )

    exchange_date: Mapped[date] = mapped_column(
        Date,
        nullable=False,
    )

    user_a_sent: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=false(),
    )

    user_b_sent: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=false(),
    )

    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    streak: Mapped[Streak] = relationship(
        back_populates="daily_exchanges",
        foreign_keys=[streak_id],
    )
