from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class CatalogArtist(BaseModel):
    id: str = Field(pattern=r"^[A-Za-z0-9]{22}$")
    name: str = Field(min_length=1, max_length=255)


class CatalogTrack(BaseModel):
    id: str = Field(pattern=r"^[A-Za-z0-9]{22}$")
    title: str = Field(min_length=1, max_length=255)
    album_name: str | None
    cover_image_url: str | None
    spotify_url: str
    artists: list[CatalogArtist]


class TrackSearchRead(BaseModel):
    items: list[CatalogTrack]
    next_offset: int | None


class PostCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: UUID
    spotify_track_id: str = Field(pattern=r"^[A-Za-z0-9]{22}$")
    caption: str | None = Field(default=None, max_length=500)

    @field_validator("caption")
    @classmethod
    def normalize_caption(cls, value: str | None) -> str | None:
        return (value.strip() or None) if value is not None else None


class PostRead(BaseModel):
    id: UUID
    user_id: UUID
    username: str
    caption: str | None
    created_at: datetime
    track: CatalogTrack


class PostPage(BaseModel):
    items: list[PostRead]
    total: int
    next_offset: int | None
