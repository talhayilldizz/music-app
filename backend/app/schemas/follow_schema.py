
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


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
