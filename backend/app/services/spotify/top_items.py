from typing import Literal

import httpx
from fastapi import HTTPException
from pydantic import ValidationError

from app.schemas.post_schema import CatalogArtist, CatalogTrack
from app.services.spotify.catalog import parse_track


def _get_top_items(
    access_token: str,
    item_type: Literal["artists", "tracks"],
) -> list[dict]:
    try:
        response = httpx.get(
            f"https://api.spotify.com/v1/me/top/{item_type}",
            headers={"Authorization": f"Bearer {access_token}"},
            params={"time_range": "medium_term", "limit": 10},
            timeout=10.0,
        )
    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Spotify’a ulaşılamadı.",
        ) from None

    if response.status_code == 401:
        raise HTTPException(
            status_code=409,
            detail="Spotify yetkilendirmesi geçersiz. Hesabını yeniden bağla.",
        )
    if response.status_code == 403:
        raise HTTPException(
            status_code=403,
            detail="Spotify dinleme listesine erişim izni vermedi.",
        )
    if response.status_code == 429:
        raise HTTPException(
            status_code=429,
            detail="Spotify istek sınırına ulaşıldı. Bir süre sonra tekrar dene.",
        )
    if response.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail="Spotify dinleme listesi alınamadı.",
        )

    try:
        payload = response.json()
    except ValueError:
        payload = None

    items = payload.get("items") if isinstance(payload, dict) else None
    if not isinstance(items, list):
        raise HTTPException(
            status_code=502,
            detail="Spotify geçersiz bir liste döndürdü.",
        )

    return [item for item in items if isinstance(item, dict)]


def get_top_items(access_token: str, item_type: Literal["artists", "tracks"]) -> list[str]:
    return [item["name"].strip() for item in _get_top_items(access_token, item_type)
            if isinstance(item.get("name"), str) and item["name"].strip()]


def get_top_catalog_items(access_token: str) -> tuple[list[CatalogArtist], list[CatalogTrack]]:
    try:
        artists = [CatalogArtist.model_validate(item) for item in _get_top_items(access_token, "artists")]
    except ValidationError:
        raise HTTPException(502, "Spotify’dan geçersiz sanatçı bilgisi alındı.") from None
    tracks = []
    for item in _get_top_items(access_token, "tracks"):
        try:
            tracks.append(parse_track(item))
        except HTTPException as exc:
            if exc.status_code != 404:
                raise
    # Keep Spotify's ranking while removing repeated IDs.
    return (
        list({item.id: item for item in artists}.values()),
        list({item.id: item for item in tracks}.values()),
    )
