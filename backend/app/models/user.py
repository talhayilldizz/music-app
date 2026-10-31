from __future__ import annotations

from typing import TYPE_CHECKING

import uuid
from datetime import datetime


from sqlalchemy import DateTime, Index, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


if TYPE_CHECKING:
    from app.models.comment import Comment
    from app.models.follow import Follow
    from app.models.music_profile import MusicProfile
    from app.models.post import Post
    from app.models.post_like import PostLike
    from app.models.song_message import SongMessage
    from app.models.spotify_accounts import SpotifyAccount
    from app.models.streak import Streak
    from app.models.user_badge import UserBadge

class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )

    username: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
    )

    email: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )

    password_hash: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )

    bio: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    profile_image_url: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    spotify_account: Mapped[SpotifyAccount | None] = relationship(
        back_populates="user",
        foreign_keys="SpotifyAccount.user_id",
    )

    music_profile: Mapped[MusicProfile | None] = relationship(
        back_populates="user",
        foreign_keys="MusicProfile.user_id",
    )

    following_links: Mapped[list[Follow]] = relationship(
        back_populates="follower",
        foreign_keys="Follow.follower_id",
    )

    follower_links: Mapped[list[Follow]] = relationship(
        back_populates="following",
        foreign_keys="Follow.following_id",
    )

    posts: Mapped[list[Post]] = relationship(
        back_populates="user",
        foreign_keys="Post.user_id",
    )

    post_likes: Mapped[list[PostLike]] = relationship(
        back_populates="user",
        foreign_keys="PostLike.user_id",
    )

    comments: Mapped[list[Comment]] = relationship(
        back_populates="user",
        foreign_keys="Comment.user_id",
    )

    sent_messages: Mapped[list[SongMessage]] = relationship(
        back_populates="sender",
        foreign_keys="SongMessage.sender_id",
    )

    received_messages: Mapped[list[SongMessage]] = relationship(
        back_populates="receiver",
        foreign_keys="SongMessage.receiver_id",
    )

    streaks_as_a: Mapped[list[Streak]] = relationship(
        back_populates="user_a",
        foreign_keys="Streak.user_a_id",
    )

    streaks_as_b: Mapped[list[Streak]] = relationship(
        back_populates="user_b",
        foreign_keys="Streak.user_b_id",
    )

    badge_links: Mapped[list[UserBadge]] = relationship(
        back_populates="user",
        foreign_keys="UserBadge.user_id",
    )


Index("uq_users_email_lower", func.lower(User.email), unique=True)
Index("uq_users_username_lower", func.lower(User.username), unique=True)
