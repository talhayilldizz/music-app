import re
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field, ValidationError


SPOTIFY_PROFILE_URL = "https://api.spotify.com/v1/me"


def normalize_spotify_profile_url(value: str | None) -> str | None:
    if not value:
        return None
    try:
        url = urlsplit(value)
    except ValueError:
        return None
    if (
        url.scheme != "https"
        or url.netloc != "open.spotify.com"
        or re.fullmatch(r"/user/[A-Za-z0-9._~%+-]+", url.path) is None
    ):
        return None
    return f"https://open.spotify.com{url.path}"


class SpotifyIdentity(BaseModel):
    account_id: str = Field(min_length=1, max_length=255)
    external_urls: dict[str, str | None] | None = None

    @property
    def profile_url(self) -> str | None:
        return normalize_spotify_profile_url((self.external_urls or {}).get("spotify"))


def get_spotify_identity(access_token: str) -> SpotifyIdentity:
    try:
        with httpx.Client(timeout=10.0) as client:
            response = client.get(
                SPOTIFY_PROFILE_URL,
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Accept": "application/json",
                },
            )
    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Spotify hesap bilgilerine ulaşılamadı.",
        ) from None

    if response.status_code == 401:
        raise HTTPException(
            status_code=400,
            detail="Spotify yetkilendirmesi geçersiz. Bağlantıyı yeniden başlat.",
        )

    if response.status_code == 403:
        raise HTTPException(
            status_code=403,
            detail=(
                "Spotify hesap bilgilerine erişim reddedildi. "
                "Geliştirme modunda hesabın izin listesinde olduğunu kontrol et."
            ),
        )

    if response.status_code == 429:
        raise HTTPException(
            status_code=429,
            detail="Spotify istek sınırına ulaşıldı. Daha sonra tekrar dene.",
        )

    if response.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail="Spotify hesap bilgileri alınamadı.",
        )

    try:
        return SpotifyIdentity.model_validate(response.json())
    except (ValidationError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="Spotify'dan geçersiz hesap bilgisi alındı.",
        ) from None
