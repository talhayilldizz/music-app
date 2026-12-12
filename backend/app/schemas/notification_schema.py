from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel


class NotificationRead(BaseModel):
    id: UUID
    actor_id: UUID
    post_id: UUID | None = None
    username: str
    profile_image_url: str | None
    type: Literal[
        "follow", "spotify_connected", "post_like", "post_comment",
        "song_request", "song_message", "conversation_started",
    ]
    created_at: datetime
    read_at: datetime | None


class NotificationPage(BaseModel):
    items: list[NotificationRead]
    next_offset: int | None


class UnreadCount(BaseModel):
    count: int
