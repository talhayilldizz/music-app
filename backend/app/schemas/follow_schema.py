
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


class PublicUserProfileRead(PublicUserRead):
    """Bir kullanıcının herkese açık profil detayları."""

    followers_count: int = Field(ge=0)
    following_count: int = Field(ge=0)
    spotify_connected: bool = False
    spotify_profile_url: str | None = None
    music_profile: MusicProfileRead | None = None
    music_compatibility: int | None = Field(default=None, ge=0, le=100)


class SuggestedUserRead(PublicUserRead):
    common_connections_count: int = Field(ge=1)


class UserSuggestionsRead(BaseModel):
    items: list[SuggestedUserRead]
    next_offset: int | None
