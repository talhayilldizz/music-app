from fastapi import APIRouter, Depends, Response

from app.controllers.auth_controller import (
    change_password, delete_account, login_user, logout_all_sessions, logout_user, register_user,
)
from app.core.config import settings
from app.core.deps import CurrentClaims, CurrentUser, DatabaseConnection
from app.core.rate_limit import enforce_limit, limit_auth_ip
from app.schemas.auth import RegistrationResponse, TokenResponse
from app.schemas.user_schema import AccountDeletion, PasswordChange, UserCreate, UserLogin, UserRead

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.post("/register", response_model=RegistrationResponse, status_code=201, dependencies=[Depends(limit_auth_ip)])
def register(data: UserCreate, connection: DatabaseConnection):
    return register_user(connection, data)


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(limit_auth_ip)])
def login(data: UserLogin, connection: DatabaseConnection):
    enforce_limit("login:account:" + str(data.email).lower(), settings.AUTH_LOGIN_ACCOUNT_LIMIT, settings.AUTH_LIMIT_WINDOW_SECONDS)
    return login_user(connection, data)


@router.get("/me", response_model=UserRead)
def get_me(current_user: CurrentUser):
    return current_user


@router.post("/logout", status_code=204)
def logout(current_user: CurrentUser, claims: CurrentClaims, connection: DatabaseConnection):
    logout_user(connection, current_user.id, claims.token_id)
    return Response(status_code=204)


@router.post("/logout-all", status_code=204)
def logout_all(current_user: CurrentUser, connection: DatabaseConnection):
    logout_all_sessions(connection, current_user.id)
    return Response(status_code=204)


def limit_account_confirmation(user: CurrentUser) -> None:
    enforce_limit(f"account-confirmation:{user.id}", settings.AUTH_LOGIN_ACCOUNT_LIMIT, settings.AUTH_LIMIT_WINDOW_SECONDS)


@router.post("/change-password", status_code=204, dependencies=[Depends(limit_account_confirmation)])
def update_password(data: PasswordChange, claims: CurrentClaims, connection: DatabaseConnection):
    change_password(
        connection, claims, data.current_password.get_secret_value(), data.new_password.get_secret_value(),
    )
    return Response(status_code=204)


@router.post("/delete-account", status_code=204, dependencies=[Depends(limit_account_confirmation)])
def remove_account(data: AccountDeletion, claims: CurrentClaims, connection: DatabaseConnection):
    delete_account(connection, claims, data.current_password.get_secret_value())
    return Response(status_code=204)
