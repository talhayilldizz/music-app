from typing import Literal
from uuid import UUID

from app.controllers.feed_controller import list_feed

from fastapi import APIRouter, HTTPException, Query, Response

from app.core.deps import CurrentUser, DatabaseConnection
from app.core.rate_limit import enforce_limit
from app.controllers.post_controller import (
    read_post,
    create_comment,
    create_post,
    delete_comment,
    delete_post,
    like_post,
    list_comments,
    list_posts,
    unlike_post,
    list_liked_posts
)
from app.schemas.post_schema import (
    CommentCreate,
    CommentCreated,
    CommentPage,
    PostCreate,
    PostEngagement,
    PostPage,
    PostRead,
    TrackSearchRead,
)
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


@router.get("/posts/feed", response_model=PostPage)
def feed(
    current_user: CurrentUser,
    connection: DatabaseConnection,
    tab: Literal["following", "for-you"] = "following",
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0, le=2147483647),
):
    return list_feed(connection, current_user.id, tab, limit, offset)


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
    return list_posts(connection, user_id, current_user.id, limit, offset)


@router.get("/posts/{post_id}", response_model=PostRead)
def post_detail(
    post_id: UUID, current_user: CurrentUser, connection: DatabaseConnection
):
    post = read_post(connection, post_id, current_user.id)
    if post is None:
        raise HTTPException(status_code=404, detail="Gönderi bulunamadı.")
    return post


@router.delete("/posts/{post_id}", status_code=204)
def remove(post_id: UUID, current_user: CurrentUser, connection: DatabaseConnection):
    delete_post(connection, current_user.id, post_id)
    return Response(status_code=204)


@router.put("/posts/{post_id}/like", response_model=PostEngagement)
def add_like(post_id: UUID, current_user: CurrentUser, connection: DatabaseConnection):
    return like_post(connection, current_user.id, post_id)


@router.delete("/posts/{post_id}/like", response_model=PostEngagement)
def remove_like(post_id: UUID, current_user: CurrentUser, connection: DatabaseConnection):
    return unlike_post(connection, current_user.id, post_id)


@router.get("/posts/{post_id}/comments", response_model=CommentPage)
def comments(
    post_id: UUID,
    current_user: CurrentUser,
    connection: DatabaseConnection,
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0, le=2_147_483_647),
):
    return list_comments(connection, current_user.id, post_id, limit, offset)


@router.post("/posts/{post_id}/comments", response_model=CommentCreated, status_code=201)
def add_comment(
    post_id: UUID, data: CommentCreate, current_user: CurrentUser, connection: DatabaseConnection
):
    enforce_limit(key=f"comment-create:{current_user.id}", limit=30, window_seconds=60)
    return create_comment(connection, current_user.id, post_id, data)


@router.delete("/posts/{post_id}/comments/{comment_id}", response_model=PostEngagement)
def remove_comment(
    post_id: UUID, comment_id: UUID, current_user: CurrentUser, connection: DatabaseConnection
):
    return delete_comment(connection, current_user.id, post_id, comment_id)


@router.get("/posts/liked", response_model=PostPage)
def liked_posts(
    current_user: CurrentUser,
    connection: DatabaseConnection,
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0, le=2_147_483_647),
):
    return list_liked_posts(connection, current_user.id, limit, offset)
