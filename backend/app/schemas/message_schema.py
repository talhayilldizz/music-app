from datetime import datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.schemas.post_schema import CatalogTrack


class MessageSend(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    receiver_id: UUID
    message_type: Literal["song", "text"] = "song"
    spotify_track_id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9]{22}$")
    text_content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)] | None = None

    @model_validator(mode="after")
    def validate_content(self) -> Self:
        if self.message_type == "song" and (self.spotify_track_id is None or self.text_content is not None):
            raise ValueError("Şarkı mesajı için yalnızca şarkı seçilmelidir.")
        if self.message_type == "text" and (
            self.text_content is None or "\x00" in self.text_content or self.spotify_track_id is not None
        ):
            raise ValueError("Yazılı mesaj için yalnızca metin girilmelidir.")
        return self


class SongSendResult(BaseModel):
    id: UUID
    status: Literal["sent", "pending", "accepted", "rejected"]


class SongRequestDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["accepted", "rejected"]


class ChatUser(BaseModel):
    id: UUID
    username: str
    profile_image_url: str | None


class MessageContent(BaseModel):
    message_type: Literal["song", "text"]
    track: CatalogTrack | None
    text_content: str | None


class MessageRead(MessageContent):
    id: UUID
    sender_id: UUID
    sent_at: datetime


class ConversationRead(BaseModel):
    peer: ChatUser
    last_message: MessageRead
    unread_count: int


class SongRequestRead(MessageContent):
    id: UUID
    sender: ChatUser
    created_at: datetime


class ConversationPage(BaseModel):
    items: list[ConversationRead]
    next_offset: int | None


class SongRequestPage(BaseModel):
    items: list[SongRequestRead]
    next_offset: int | None


class SongRequestCount(BaseModel):
    count: int


class MessageCounts(BaseModel):
    pending_requests: int
    unread_messages: int
    unread_conversations: int


class SongReadBoundary(BaseModel):
    model_config = ConfigDict(extra="forbid")
    through: UUID


class ChatStreak(BaseModel):
    current_streak: int = 0
    longest_streak: int = 0
    viewer_sent_today: bool = False
    peer_sent_today: bool = False
    seconds_until_reset: int


class SongHistory(BaseModel):
    peer: ChatUser
    items: list[MessageRead]
    next_before: UUID | None
    streak: ChatStreak
