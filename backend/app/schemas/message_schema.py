from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.post_schema import CatalogTrack


class SongSend(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    receiver_id: UUID
    spotify_track_id: str = Field(pattern=r"^[A-Za-z0-9]{22}$")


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


class SongMessageRead(BaseModel):
    id: UUID
    sender_id: UUID
    sent_at: datetime
    track: CatalogTrack


class ConversationRead(BaseModel):
    peer: ChatUser
    last_message: SongMessageRead
    unread_count: int


class SongRequestRead(BaseModel):
    id: UUID
    sender: ChatUser
    created_at: datetime
    track: CatalogTrack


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


class SongReadBoundary(BaseModel):
    model_config = ConfigDict(extra="forbid")
    through: UUID


class SongHistory(BaseModel):
    peer: ChatUser
    items: list[SongMessageRead]
    next_before: UUID | None
