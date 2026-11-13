from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response

from app.controllers.follow_controller import (
    follow_user,
    get_public_profile,
    list_followers,
    list_following,
    search_users,
    suggest_users,
    unfollow_user,
)
from app.core.deps import CurrentUser, DatabaseConnection
from app.schemas.follow_schema import (
    PublicUserProfileRead,
    PublicUserRead,
    UserSuggestionsRead,
)

router = APIRouter(
    prefix="/users",
    tags=["Follows"],
)


@router.get("/search", response_model=list[PublicUserRead])
def search_users_endpoint(
    current_user: CurrentUser,
    connection: DatabaseConnection,
    q: Annotated[str, Query(min_length=2, max_length=30)],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> list[PublicUserRead]:
    """Kullanıcı adına göre diğer kullanıcıları arar."""

    return search_users(
        connection=connection,
        current_user_id=current_user.id,
        query=q,
        limit=limit,
    )

@router.get("/suggestions", response_model=UserSuggestionsRead)
def suggest_users_endpoint(
    current_user: CurrentUser,
    connection: DatabaseConnection,
    response: Response,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> UserSuggestionsRead:
    response.headers["Cache-Control"] = "no-store"
    return suggest_users(connection, current_user.id, limit, offset)


@router.post("/{user_id}/follow", status_code=204)
def follow_user_endpoint(
    user_id: UUID,
    current_user: CurrentUser,
    connection: DatabaseConnection,
) -> None:
    """Giriş yapan kullanıcı, belirtilen kullanıcıyı takip eder."""

    follow_user(
        connection=connection,
        follower_id=current_user.id,
        following_id=user_id,
    )


@router.delete("/{user_id}/follow", status_code=204)
def unfollow_user_endpoint(
    user_id: UUID,
    current_user: CurrentUser,
    connection: DatabaseConnection,
) -> None:
    """Giriş yapan kullanıcı, belirtilen kullanıcıyı takipten çıkarır."""

    unfollow_user(
        connection=connection,
        follower_id=current_user.id,
        following_id=user_id,
    )

@router.get("/{user_id}", response_model=PublicUserProfileRead)
def get_user_profile_endpoint(
    user_id: UUID,
    current_user: CurrentUser,
    connection: DatabaseConnection,
    response: Response,
) -> PublicUserProfileRead:
    """Kullanıcının herkese açık profilini getirir."""

    response.headers["Cache-Control"] = "no-store"
    return get_public_profile(
        connection=connection,
        current_user_id=current_user.id,
        user_id=user_id,
    )


@router.get("/{user_id}/followers", response_model=list[PublicUserRead])
def get_followers_endpoint(
    user_id: UUID,
    current_user: CurrentUser,
    connection: DatabaseConnection,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[PublicUserRead]:
    """Kullanıcının takipçilerini getirir."""

    get_public_profile(connection, current_user.id, user_id)

    return list_followers(
        connection=connection,
        current_user_id=current_user.id,
        user_id=user_id,
        limit=limit,
        offset=offset,
    )


@router.get("/{user_id}/following", response_model=list[PublicUserRead])
def get_following_endpoint(
    user_id: UUID,
    current_user: CurrentUser,
    connection: DatabaseConnection,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[PublicUserRead]:
    """Kullanıcının takip ettiği hesapları getirir."""

    get_public_profile(connection, current_user.id, user_id)

    return list_following(
        connection=connection,
        current_user_id=current_user.id,
        user_id=user_id,
        limit=limit,
        offset=offset,
    )
