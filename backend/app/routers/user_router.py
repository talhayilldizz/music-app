
from fastapi import APIRouter, Response

from app.controllers.user_controller import update_user_profile
from app.core.deps import CurrentUser, DatabaseConnection
from app.schemas.user_schema import UserRead, UserUpdate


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
