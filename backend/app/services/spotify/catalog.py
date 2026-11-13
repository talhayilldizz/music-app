"""Spotify catalog access using application credentials, independent of OAuth accounts."""

from threading import Lock
from time import monotonic
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException
from pydantic import ValidationError

from app.core.config import settings
from app.schemas.post_schema import CatalogArtist, CatalogTrack, TrackSearchRead

_token_lock = Lock()
_token = ""
_expires = 0.0


def check_response(response: httpx.Response) -> None:
    if response.status_code == 429:
        retry = response.headers.get("Retry-After", "")
        headers = {"Retry-After": retry} if retry.isdigit() else None
        raise HTTPException(
            429,
            "Spotify istek sınırına ulaşıldı. Biraz sonra tekrar dene.",
            headers=headers,
        )
    if response.status_code == 404:
        raise HTTPException(404, "Şarkı artık Spotify’da bulunamıyor.")
    if response.status_code in (401, 403):
        raise HTTPException(
            503, "Spotify erişimi kullanılamıyor. Uygulama ayarlarını kontrol edin."
        )
    if response.status_code != 200:
        raise HTTPException(502, "Spotify şu an yanıt veremiyor. Tekrar dene.")


def access_token(force: bool = False) -> str:
    global _token, _expires
    with _token_lock:
        if not force and _token and monotonic() < _expires:
            return _token
        if (
            not settings.SPOTIFY_CLIENT_ID
            or not settings.SPOTIFY_CLIENT_SECRET.get_secret_value()
        ):
            raise HTTPException(503, "Spotify uygulama ayarları eksik.")
        with httpx.Client(timeout=10) as client:
            response = client.post(
                "https://accounts.spotify.com/api/token",
                auth=(
                    settings.SPOTIFY_CLIENT_ID,
                    settings.SPOTIFY_CLIENT_SECRET.get_secret_value(),
                ),
                data={"grant_type": "client_credentials"},
            )
        check_response(response)
        data = response.json()
        if (
            not isinstance(data.get("access_token"), str)
            or not data["access_token"]
            or data.get("token_type", "").lower() != "bearer"
        ):
            raise ValueError("Invalid token response")
        lifetime = int(data["expires_in"])
        if lifetime <= 0:
            raise ValueError("Invalid expiry")
        _token = data["access_token"]
        _expires = monotonic() + max(0, lifetime - 60)
        return _token


def spotify_get(path: str, params: dict) -> dict:
    try:
        token = access_token()
        with httpx.Client(timeout=10) as client:
            response = client.get(
                "https://api.spotify.com/v1/" + path,
                params=params,
                headers={"Authorization": f"Bearer {token}"},
            )
            if response.status_code == 401:
                token = access_token(force=True)
                response = client.get(
                    "https://api.spotify.com/v1/" + path,
                    params=params,
                    headers={"Authorization": f"Bearer {token}"},
                )
        check_response(response)
        data = response.json()
        if not isinstance(data, dict):
            raise ValueError("Invalid catalog response")
        return data
    except httpx.RequestError:
        raise HTTPException(502, "Spotify’a bağlanılamadı. Tekrar dene.") from None
    except (ValueError, TypeError, KeyError, AttributeError):
        raise HTTPException(502, "Spotify’dan geçersiz yanıt alındı.") from None


def parse_track(data: dict) -> CatalogTrack:
    if not isinstance(data, dict):
        raise HTTPException(502, "Spotify’dan geçersiz şarkı bilgisi alındı.")
    if (
        data.get("is_local")
        or data.get("is_playable") is False
        or data.get("restrictions")
    ):
        raise HTTPException(404, "Bu şarkı şu an paylaşılamıyor.")
    try:
        album = data.get("album") or {}
        images = album.get("images") or []
        cover = images[0]["url"] if images else None
        if cover and (
            urlsplit(cover).scheme != "https" or urlsplit(cover).hostname != "i.scdn.co"
        ):
            cover = None
        if not data.get("artists"):
            raise ValueError("Missing artist")
        return CatalogTrack(
            id=data["id"],
            title=data["name"],
            album_name=album.get("name"),
            cover_image_url=cover,
            spotify_url=f'https://open.spotify.com/track/{data["id"]}',
            artists=data["artists"],
        )
    except (KeyError, TypeError, IndexError, ValueError, ValidationError):
        raise HTTPException(502, "Spotify’dan eksik şarkı bilgisi alındı.") from None


def search_tracks(query: str, limit: int, offset: int) -> TrackSearchRead:
    data = spotify_get(
        "search",
        {"q": query, "type": "track", "market": "TR", "limit": limit, "offset": offset},
    )
    try:
        page = data["tracks"]
        items = page["items"]
        result = []
        for item in items:
            if item is None:
                continue
            try:
                result.append(parse_track(item))
            except HTTPException as exc:
                if exc.status_code != 404:
                    raise
        next_offset = offset + len(items)
        return TrackSearchRead(
            items=result,
            next_offset=(
                next_offset
                if items and page.get("next") and next_offset <= 1000
                else None
            ),
        )
    except (KeyError, TypeError, AttributeError):
        raise HTTPException(502, "Spotify’dan geçersiz arama yanıtı alındı.") from None


def get_track(track_id: str) -> CatalogTrack:
    track = parse_track(spotify_get(f"tracks/{track_id}", {"market": "TR"}))
    # Keep the verified lookup ID stable even when Spotify relinks an edition.
    return track.model_copy(
        update={
            "id": track_id,
            "spotify_url": f"https://open.spotify.com/track/{track_id}",
        }
    )


def get_artist(artist_id: str) -> CatalogArtist:
    try:
        return CatalogArtist.model_validate(spotify_get(f"artists/{artist_id}", {}))
    except ValidationError:
        raise HTTPException(502, "Spotify’dan geçersiz sanatçı bilgisi alındı.") from None


def search_artists(query: str, limit: int) -> list[CatalogArtist]:
    data = spotify_get("search", {"q": query, "type": "artist", "limit": limit})
    page = data.get("artists")
    items = page.get("items") if isinstance(page, dict) else None
    if not isinstance(items, list):
        raise HTTPException(502, "Spotify’dan geçersiz sanatçı arama yanıtı alındı.")
    try:
        return [CatalogArtist.model_validate(item) for item in items if item is not None]
    except ValidationError:
        raise HTTPException(502, "Spotify’dan geçersiz sanatçı bilgisi alındı.") from None
