
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.music_profile_schema import MusicProfileRead


class PublicUserRead(BaseModel):
    """Arama sonuçları ve takip listeleri için kullanıcı bilgileri."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    bio: str | None
    profile_image_url: str | None
    is_following: bool


class ProfileBadgeRead(BaseModel):
    id: UUID
    name: str
    description: str | None
    icon_url: str | None
    earned_at: datetime | None


class PublicUserProfileRead(PublicUserRead):
    """Bir kullanıcının herkese açık profil detayları."""

    followers_count: int = Field(ge=0)
    following_count: int = Field(ge=0)
    spotify_connected: bool = False
    spotify_profile_url: str | None = None
    spotify_visible: bool = False
    music_profile: MusicProfileRead | None = None
    music_compatibility: int | None = Field(default=None, ge=0, le=100)
    badges: list[ProfileBadgeRead] = Field(default_factory=list)


class SuggestedUserRead(PublicUserRead):
    common_connections_count: int = Field(ge=0)
    music_match: bool = False


class UserSuggestionsRead(BaseModel):
    items: list[SuggestedUserRead]
    next_offset: int | None
