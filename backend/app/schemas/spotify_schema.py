from datetime import datetime

from pydantic import BaseModel


class SpotifyAuthorizationRead(BaseModel):
    authorization_url: str
    expires_at: datetime

class SpotifyConnectionRead(BaseModel):
    connected: bool
    spotify_user_id: str | None = None
    spotify_profile_url: str | None = None
    connected_at: datetime | None = None

class SpotifyTopItemsRead(BaseModel):
    artists: list[str]
    tracks: list[str]
