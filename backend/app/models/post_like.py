from __future__ import annotations

from typing import TYPE_CHECKING

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.post import Post
    from app.models.user import User

class PostLike(Base):
    __tablename__ = "post_likes"

    __table_args__ = (
        Index(
            "ix_post_likes_user_id_created_at",
            "user_id",
            "created_at",
        ),
    )

    post_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("posts.id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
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

    post: Mapped[Post] = relationship(
        back_populates="likes",
        foreign_keys=[post_id],
    )

    user: Mapped[User] = relationship(
        back_populates="post_likes",
        foreign_keys=[user_id],
    )
