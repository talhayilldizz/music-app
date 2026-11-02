from app.core.deps import CurrentUser, DatabaseConnection
from app.schemas.user_schema import UserRead, UserUpdate
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Response, UploadFile

from app.controllers.user_controller import (
    update_user_avatar,
    update_user_profile,
)
from app.services.avatar_service import MAX_FILE_SIZE


router = APIRouter(
    prefix="/users",
    tags=["Users"],
)


@router.patch("/me", response_model=UserRead)
def update_me(
    data: UserUpdate,
    current_user: CurrentUser,
    connection: DatabaseConnection,
    response: Response,
) -> UserRead:
    """Oturum açmış kullanıcının profil bilgilerini günceller."""

    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"

    return update_user_profile(
        connection=connection,
        current_user=current_user,
        data=data,
    )

@router.post("/me/avatar", response_model=UserRead)
def upload_my_avatar(
    current_user: CurrentUser,
    connection: DatabaseConnection,
    response: Response,
    file: Annotated[UploadFile, File()],
) -> UserRead:
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"

    content = file.file.read(MAX_FILE_SIZE + 1)

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Fotoğraf en fazla 5 MB olabilir.",
        )

    return update_user_avatar(
        connection=connection,
        current_user=current_user,
        content=content,
    )
