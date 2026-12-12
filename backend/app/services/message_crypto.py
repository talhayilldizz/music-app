from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from app.core.config import settings


def message_cipher() -> Fernet:
    key = settings.MESSAGE_ENCRYPTION_KEY.get_secret_value()
    try:
        return Fernet(key.encode("ascii"))
    except (ValueError, TypeError, UnicodeError):
        raise HTTPException(503, "Mesaj şifreleme anahtarı yapılandırılmamış veya geçersiz.") from None


def encrypt_message(content: str | None) -> str | None:
    return message_cipher().encrypt(content.encode("utf-8")).decode("ascii") if content is not None else None


def decrypt_message(content: str | None) -> str | None:
    if content is None:
        return None
    try:
        return message_cipher().decrypt(content.encode("ascii")).decode("utf-8")
    except (InvalidToken, UnicodeError):
        raise HTTPException(503, "Mesaj içeriği okunamadı.") from None
