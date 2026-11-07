import hashlib
import secrets
from urllib.parse import urlencode, urlsplit

from fastapi import HTTPException

from app.core.config import settings
from app.services.spotify.crypto import get_cipher


SPOTIFY_AUTHORIZE_URL = "https://accounts.spotify.com/authorize"
SPOTIFY_SCOPE = "user-top-read"


def validate_spotify_settings() -> None:
    if (
        not settings.SPOTIFY_CLIENT_ID.strip()
        or not settings.SPOTIFY_CLIENT_SECRET.get_secret_value().strip()
    ):
        raise HTTPException(
            status_code=503,
            detail="Spotify uygulama ayarları eksik.",
        )

    redirect = urlsplit(settings.SPOTIFY_REDIRECT_URI)

    is_https = redirect.scheme == "https" and bool(redirect.hostname)
    is_local_http = (
        redirect.scheme == "http"
        and redirect.hostname in {"127.0.0.1", "::1"}
    )

    if (
        not (is_https or is_local_http)
        or redirect.username is not None
        or redirect.password is not None
        or redirect.query
        or redirect.fragment
        or redirect.path != "/spotify/callback"
    ):
        raise HTTPException(
            status_code=503,
            detail="Spotify dönüş adresi geçersiz.",
        )

    get_cipher()


def hash_oauth_state(state: str) -> str:
    return hashlib.sha256(state.encode("utf-8")).hexdigest()


def create_authorization_request() -> tuple[str, str]:
    validate_spotify_settings()

    state = secrets.token_urlsafe(32)
    state_hash = hash_oauth_state(state)

    query = urlencode(
        {
            "response_type": "code",
            "client_id": settings.SPOTIFY_CLIENT_ID,
            "redirect_uri": settings.SPOTIFY_REDIRECT_URI,
            "scope": SPOTIFY_SCOPE,
            "state": state,
            "show_dialog": "true",
        }
    )

    authorization_url = f"{SPOTIFY_AUTHORIZE_URL}?{query}"

    return authorization_url, state_hash