
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    HttpUrl,
    SecretStr,
    field_validator,
    model_validator,
)


class UserCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(
        min_length=3,
        max_length=30,
        pattern=r"^[a-zA-Z0-9_]+$",
    )
    email: EmailStr = Field(max_length=255)
    password: SecretStr = Field(
        min_length=8,
        max_length=128,
    )

    @field_validator("username", "email")
    @classmethod
    def normalize_identifier(cls, value: str) -> str:
        return value.lower()


class UserLogin(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr = Field(max_length=255)
    password: SecretStr = Field(
        min_length=1,
        max_length=128,
    )

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.lower()


class PasswordChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    current_password: SecretStr = Field(min_length=1, max_length=128)
    new_password: SecretStr = Field(min_length=8, max_length=128)


class AccountDeletion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    current_password: SecretStr = Field(min_length=1, max_length=128)
    confirm: Literal[True]


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    email: EmailStr
    bio: str | None
    profile_image_url: str | None
    created_at: datetime


class UserUpdate(BaseModel):
    """Kullanıcının kendi profilini kısmi güncelleme isteği."""

    model_config = ConfigDict(extra="forbid")

    username: str | None = Field(
        default=None,
        min_length=3,
        max_length=30,
        pattern=r"^[a-zA-Z0-9_]+$",
    )
    email: EmailStr | None = Field(
        default=None,
        max_length=255,
    )
    bio: str | None = Field(
        default=None,
        max_length=160,
    )
    profile_image_url: HttpUrl | None = None

    @field_validator("username", "email")
    @classmethod
    def normalize_identifier(cls, value: str | None) -> str | None:
        return value.lower() if value is not None else None

    @model_validator(mode="after")
    def validate_update(self) -> "UserUpdate":
        supplied = self.model_fields_set

        if not supplied:
            raise ValueError("En az bir alan güncellenmelidir.")

        if "username" in supplied and self.username is None:
            raise ValueError("Kullanıcı adı null olamaz.")

        if "email" in supplied and self.email is None:
            raise ValueError("E-posta null olamaz.")

        return self
