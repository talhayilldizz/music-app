import httpx
from fastapi import HTTPException
from pydantic import BaseModel, Field, SecretStr, ValidationError

from app.core.config import settings
from app.services.spotify.oauth import (
    SPOTIFY_SCOPE,
    validate_spotify_settings,
)


SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token"


class SpotifyTokens(BaseModel):
    access_token: SecretStr = Field(min_length=1)
    refresh_token: SecretStr = Field(min_length=1)
    expires_in: int = Field(strict=True, gt=0)
    token_type: str
    scope: str


def exchange_authorization_code(code: str) -> SpotifyTokens:
    validate_spotify_settings()

    if not code.strip():
        raise HTTPException(
            status_code=400,
            detail="Spotify yetkilendirme kodu eksik.",
        )

    try:
        with httpx.Client(timeout=10.0) as client:
            response = client.post(
                SPOTIFY_TOKEN_URL,
                auth=httpx.BasicAuth(
                    settings.SPOTIFY_CLIENT_ID,
                    settings.SPOTIFY_CLIENT_SECRET.get_secret_value(),
                ),
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "redirect_uri": settings.SPOTIFY_REDIRECT_URI,
                },
            )
    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Spotify'a ulaşılamadı. Bağlantıyı yeniden başlat.",
        ) from None

    if response.status_code == 429:
        raise HTTPException(
            status_code=429,
            detail="Spotify istek sınırına ulaşıldı. Daha sonra tekrar dene.",
        )

    if response.status_code == 401:
        raise HTTPException(
            status_code=503,
            detail="Spotify uygulama kimliği doğrulanamadı.",
        )

    if response.status_code == 400:
        try:
            error_data = response.json()
        except ValueError:
            error_data = {}

        error_code = (
            error_data.get("error")
            if isinstance(error_data, dict)
            else None
        )

        if error_code == "invalid_grant":
            raise HTTPException(
                status_code=400,
                detail=(
                    "Spotify yetkilendirme kodu geçersiz veya süresi dolmuş. "
                    "Bağlantıyı yeniden başlat."
                ),
            )

        if error_code == "invalid_client":
            raise HTTPException(
                status_code=503,
                detail="Spotify uygulama ayarları geçersiz.",
            )

    if response.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail="Spotify token işlemi tamamlanamadı.",
        )

    try:
        tokens = SpotifyTokens.model_validate(response.json())
    except (ValidationError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="Spotify'dan geçersiz token yanıtı alındı.",
        ) from None

    if tokens.token_type.lower() != "bearer":
        raise HTTPException(
            status_code=502,
            detail="Spotify'dan desteklenmeyen token türü alındı.",
        )

    if SPOTIFY_SCOPE not in tokens.scope.split():
        raise HTTPException(
            status_code=403,
            detail="En çok dinlenen müziklere erişim izni verilmedi.",
        )

    return tokens


class SpotifyReauthorizationRequired(Exception):
    """Spotify hesabının yeniden bağlanması gerekiyor."""


class SpotifyRefreshedTokens(BaseModel):
    access_token: SecretStr = Field(min_length=1)
    refresh_token: SecretStr | None = Field(default=None, min_length=1)
    expires_in: int = Field(strict=True, gt=0)
    token_type: str
    scope: str | None = None


def refresh_spotify_tokens(
    refresh_token: str,
) -> SpotifyRefreshedTokens:
    validate_spotify_settings()

    try:
        with httpx.Client(timeout=10.0) as client:
            response = client.post(
                SPOTIFY_TOKEN_URL,
                auth=httpx.BasicAuth(
                    settings.SPOTIFY_CLIENT_ID,
                    settings.SPOTIFY_CLIENT_SECRET.get_secret_value(),
                ),
                data={
                    "grant_type": "refresh_token",
                    "refresh_token": refresh_token,
                },
            )
    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Spotify'a ulaşılamadı. Daha sonra tekrar dene.",
        ) from None

    if response.status_code == 429:
        raise HTTPException(
            status_code=429,
            detail="Spotify istek sınırına ulaşıldı. Daha sonra tekrar dene.",
        )

    if response.status_code == 401:
        raise HTTPException(
            status_code=503,
            detail="Spotify uygulama kimliği doğrulanamadı.",
        )

    if response.status_code == 400:
        try:
            error_data = response.json()
        except ValueError:
            error_data = {}

        error_code = (
            error_data.get("error")
            if isinstance(error_data, dict)
            else None
        )

        if error_code == "invalid_grant":
            raise SpotifyReauthorizationRequired()

        if error_code == "invalid_client":
            raise HTTPException(
                status_code=503,
                detail="Spotify uygulama ayarları geçersiz.",
            )

    if response.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail="Spotify token yenileme işlemi tamamlanamadı.",
        )

    try:
        tokens = SpotifyRefreshedTokens.model_validate(
            response.json(),
        )
    except (ValidationError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="Spotify'dan geçersiz token yanıtı alındı.",
        ) from None

    if tokens.token_type.lower() != "bearer":
        raise HTTPException(
            status_code=502,
            detail="Spotify'dan desteklenmeyen token türü alındı.",
        )

    if (
        tokens.scope is not None
        and SPOTIFY_SCOPE not in tokens.scope.split()
    ):
        raise SpotifyReauthorizationRequired()

    return tokens