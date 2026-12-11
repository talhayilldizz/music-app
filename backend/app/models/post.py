from __future__ import annotations

from typing import TYPE_CHECKING

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.comment import Comment
    from app.models.post_like import PostLike
    from app.models.tracks import Track
    from app.models.user import User

class Post(Base):
    __tablename__ = "posts"

    __table_args__ = (
        Index(
            "ix_posts_user_id_created_at",
            "user_id",
            "created_at",
        ),
        Index("ix_posts_track_id", "track_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    track_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tracks.id"),
        nullable=False,
    )

    caption: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    user: Mapped[User] = relationship(
        back_populates="posts",
        foreign_keys=[user_id],
    )

    track: Mapped[Track] = relationship(
        back_populates="posts",
        foreign_keys=[track_id],
    )

    likes: Mapped[list[PostLike]] = relationship(
        back_populates="post",
        foreign_keys="PostLike.post_id",
    )

    comments: Mapped[list[Comment]] = relationship(
        back_populates="post",
        foreign_keys="Comment.post_id",
    )
