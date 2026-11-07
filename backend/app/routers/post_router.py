from uuid import UUID

from fastapi import APIRouter, Query, Response

from app.core.deps import CurrentUser, DatabaseConnection
from app.core.rate_limit import enforce_limit
from app.controllers.post_controller import create_post, delete_post, list_posts
from app.schemas.post_schema import PostCreate, PostPage, PostRead, TrackSearchRead
from app.services.spotify.catalog import search_tracks

router = APIRouter(tags=["Müzik gönderileri"])


@router.get("/spotify/tracks/search", response_model=TrackSearchRead)
def search(
    current_user: CurrentUser,
    q: str = Query(min_length=2, max_length=100),
    limit: int = Query(default=10, ge=1, le=10),
    offset: int = Query(default=0, ge=0, le=1000),
):
    enforce_limit(key=f"track-search:{current_user.id}", limit=60, window_seconds=60)
    if len(q.strip()) < 2:
        return TrackSearchRead(items=[], next_offset=None)
    return search_tracks(q.strip(), limit, offset)


@router.post("/posts", response_model=PostRead, status_code=201)
def publish(
    data: PostCreate, current_user: CurrentUser, connection: DatabaseConnection
):
    enforce_limit(key=f"post-create:{current_user.id}", limit=20, window_seconds=60)
    return create_post(connection, current_user.id, data)


@router.get("/users/{user_id}/posts", response_model=PostPage)
def profile_posts(
    user_id: UUID,
    current_user: CurrentUser,
    connection: DatabaseConnection,
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
):
    return list_posts(connection, user_id, limit, offset)


@router.delete("/posts/{post_id}", status_code=204)
def remove(post_id: UUID, current_user: CurrentUser, connection: DatabaseConnection):
    delete_post(connection, current_user.id, post_id)
    return Response(status_code=204)
