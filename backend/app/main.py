from app.routers.post_router import router as post_router
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.routers.auth_router import router as auth_router
from app.routers.user_router import router as user_router
from app.routers.notification_router import router as notification_router
from app.routers.follow_router import router as follow_router
from app.routers.spotify_router import router as spotify_router
from app.routers.music_profile_router import router as music_profile_router
from app.routers.message_router import router as message_router
from app.core.config import settings


app = FastAPI(title="Music App API")

app.include_router(post_router)
app.include_router(auth_router)
app.include_router(user_router)
app.include_router(follow_router)
app.include_router(notification_router)
app.include_router(spotify_router)
app.include_router(music_profile_router)
app.include_router(message_router)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    request: Request,
    exc: RequestValidationError,
):
    errors = [
        {
            "loc": error["loc"],
            "msg": error["msg"],
            "type": error["type"],
        }
        for error in exc.errors()
    ]

    return JSONResponse(
        status_code=422,
        content={"detail": errors},
        headers={"Cache-Control": "no-store"},
    )


@app.middleware("http")
async def security_headers(request: Request, call_next):
    if settings.REQUIRE_HTTPS and request.url.scheme != "https":
        return JSONResponse(status_code=400, content={"detail": "HTTPS bağlantısı gereklidir."}, headers={"Cache-Control": "no-store"})
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.url.path.startswith(("/auth", "/spotify", "/posts", "/notifications", "/music-profile", "/messages")) or request.url.path.endswith("/posts"):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    if settings.REQUIRE_HTTPS:
        response.headers["Strict-Transport-Security"] = "max-age=31536000"
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8081",
        "http://127.0.0.1:8081",
    ],
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

@app.get("/")
def home():
    return {"message": "Music App API çalışıyor"}
