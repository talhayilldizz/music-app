from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint(
            "type IN ('follow', 'spotify_connected', 'post_like', 'post_comment', "
            "'song_request', 'song_message', 'conversation_started')",
            name="ck_notifications_type",
        ),
        UniqueConstraint("recipient_id", "type", "event_id", name="uq_notifications_recipient_event"),
    )

    id: Mapped[UUID] = mapped_column(primary_key=True, server_default=func.gen_random_uuid())
    recipient_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    actor_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    type: Mapped[str] = mapped_column(String(32))
    post_id: Mapped[UUID | None] = mapped_column(ForeignKey("posts.id", name="fk_notifications_post_id", ondelete="SET NULL"))
    event_id: Mapped[UUID]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


Index("ix_notifications_recipient_created", Notification.recipient_id, Notification.created_at.desc(), Notification.id.desc())
Index("ix_notifications_recipient_unread", Notification.recipient_id, postgresql_where=text("read_at IS NULL"))
Index("ix_notifications_actor", Notification.actor_id)
Index("ix_notifications_post_id", Notification.post_id)
