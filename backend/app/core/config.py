from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str
    SUPABASE_URL: str
    SUPABASE_SECRET_KEY: SecretStr
    SUPABASE_STORAGE_BUCKET: str = "avatars"
    SPOTIFY_CLIENT_ID: str = ""
    SPOTIFY_CLIENT_SECRET: SecretStr = SecretStr("")
    SPOTIFY_REDIRECT_URI: str = "http://127.0.0.1:8000/spotify/callback"
    SPOTIFY_TOKEN_ENCRYPTION_KEY: SecretStr = SecretStr("")
    MESSAGE_ENCRYPTION_KEY: SecretStr = SecretStr("")
    SECRET_KEY: SecretStr = Field(min_length=32)
    OPENAI_API_KEY: SecretStr = SecretStr("")
    OPENAI_MODEL: str = "gpt-4o-mini"

    ALGORITHM: Literal["HS256"] = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(
        default=60,
        ge=1,
        le=60,
    )

    REQUIRE_HTTPS: bool = False
    AUTH_LIMIT_WINDOW_SECONDS: int = Field(default=900, ge=1, le=86400)
    AUTH_LOGIN_IP_LIMIT: int = Field(default=30, ge=1, le=1000)
    AUTH_LOGIN_ACCOUNT_LIMIT: int = Field(default=10, ge=1, le=100)
    AUTH_REGISTER_IP_LIMIT: int = Field(default=10, ge=1, le=100)

    JWT_ISSUER: str = "music-app-api"
    JWT_AUDIENCE: str = "music-app-mobile"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
