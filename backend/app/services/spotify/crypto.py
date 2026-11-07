from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from app.core.config import settings


def get_cipher() -> Fernet:
    key = settings.SPOTIFY_TOKEN_ENCRYPTION_KEY.get_secret_value()

    if not key:
        raise HTTPException(
            status_code=503,
            detail="Spotify token şifreleme anahtarı yapılandırılmamış.",
        )

    try:
        return Fernet(key.encode("utf-8"))
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=503,
            detail="Spotify token şifreleme anahtarı geçersiz.",
        ) from None


def encrypt_spotify_token(token: str) -> str:
    cipher = get_cipher()
    return cipher.encrypt(token.encode("utf-8")).decode("utf-8")


def decrypt_spotify_token(encrypted_token: str) -> str:
    cipher = get_cipher()

    try:
        return cipher.decrypt(
            encrypted_token.encode("utf-8")
        ).decode("utf-8")
    except (InvalidToken, UnicodeError):
        raise HTTPException(
            status_code=503,
            detail="Spotify bağlantı bilgileri okunamadı.",
        ) from None