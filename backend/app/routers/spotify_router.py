from app.core.deps import (
    CurrentClaims,
    CurrentUser,
    DatabaseConnection,
)
from app.core.rate_limit import enforce_limit
from app.schemas.post_schema import CatalogArtist
from app.services.spotify.catalog import search_artists
from app.schemas.spotify_schema import (
    SpotifyAuthorizationRead,
    SpotifyConnectionRead,
    SpotifyTopItemsRead
)
from html import escape
from fastapi import APIRouter, HTTPException, Query, Response
from fastapi.responses import HTMLResponse

from app.controllers.spotify_controller import (
    complete_spotify_connection,
    disconnect_spotify,
    get_spotify_connection,
    start_spotify_connection,
    get_spotify_top_items
)


router = APIRouter(
    prefix="/spotify",
    tags=["Spotify"],
)


@router.post("/connect", response_model=SpotifyAuthorizationRead)
def connect_spotify(
    current_user: CurrentUser,
    claims: CurrentClaims,
    connection: DatabaseConnection,
) -> SpotifyAuthorizationRead:
    enforce_limit(
        key=f"spotify-connect:user:{current_user.id}",
        limit=10,
        window_seconds=600,
    )

    return start_spotify_connection(
        connection=connection,
        user_id=current_user.id,
        session_id=claims.token_id,
    )


@router.get("/callback", response_class=HTMLResponse)
def spotify_callback(
    connection: DatabaseConnection,
    state: str = Query(min_length=1, max_length=128),
    code: str | None = Query(default=None, max_length=4096),
    error: str | None = Query(default=None, max_length=128),
) -> HTMLResponse:
    status_code = 200
    title = "Spotify hesabın bağlandı"
    message = "Bu sekmeyi kapatıp uygulamaya dönebilirsin."

    try:
        complete_spotify_connection(
            connection=connection,
            state=state,
            code=code,
            error=error,
        )
    except HTTPException as exc:
        status_code = exc.status_code
        title = "Spotify bağlantısı tamamlanamadı"
        message = str(exc.detail)

    return HTMLResponse(
        content=f"""
        <!doctype html>
        <html lang="tr">
            <head>
                <meta charset="utf-8">
                <meta name="viewport"
                      content="width=device-width, initial-scale=1">
                <title>{escape(title)}</title>
            </head>
            <body>
                <h1>{escape(title)}</h1>
                <p>{escape(message)}</p>
            </body>
        </html>
        """,
        status_code=status_code,
        headers={
            "Cache-Control": "no-store",
            "Pragma": "no-cache",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": (
                "default-src 'none'; frame-ancestors 'none'"
            ),
        },
    )


@router.get("/status", response_model=SpotifyConnectionRead)
def spotify_status(
    current_user: CurrentUser,
    connection: DatabaseConnection,
) -> SpotifyConnectionRead:
    return get_spotify_connection(
        connection=connection,
        user_id=current_user.id,
    )


@router.delete("/disconnect", status_code=204)
def remove_spotify_connection(
    current_user: CurrentUser,
    connection: DatabaseConnection,
) -> Response:
    disconnect_spotify(
        connection=connection,
        user_id=current_user.id,
    )

    return Response(status_code=204)

@router.get("/top-items", response_model=SpotifyTopItemsRead)
def spotify_top_items(
    current_user: CurrentUser,
    connection: DatabaseConnection,
) -> SpotifyTopItemsRead:
    return get_spotify_top_items(
        connection=connection,
        user_id=current_user.id,
    )


@router.get("/artists/search", response_model=list[CatalogArtist])
def spotify_artist_search(
    current_user: CurrentUser,
    q: str = Query(min_length=2, max_length=100),
) -> list[CatalogArtist]:
    enforce_limit(f"artist-search:{current_user.id}", 60, 60)
    query = q.strip()
    return search_artists(query, limit=6) if len(query) >= 2 else []
