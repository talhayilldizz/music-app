from fastapi import APIRouter

from app.controllers.music_profile_controller import (
    analyze_music_profile,
    get_music_profile,
)
from app.core.deps import CurrentUser, DatabaseConnection
from app.core.rate_limit import enforce_limit
from app.schemas.music_profile_schema import (
    MusicAnalysisRequest,
    MusicAnalysisResult,
    MusicProfileRead,
)


router = APIRouter(prefix="/music-profile", tags=["Music profile"])


@router.get("/me", response_model=MusicProfileRead | None)
def read_my_music_profile(
    current_user: CurrentUser,
    connection: DatabaseConnection,
) -> MusicProfileRead | None:
    return get_music_profile(connection, current_user.id)


@router.post("/analyze", response_model=MusicAnalysisResult)
def analyze_my_music_profile(
    request: MusicAnalysisRequest,
    current_user: CurrentUser,
    connection: DatabaseConnection,
) -> MusicAnalysisResult:
    enforce_limit(f"music-analysis:user:{current_user.id}", 5, 600)
    return analyze_music_profile(connection, current_user.id, request)
