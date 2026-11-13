from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query

from app.controllers.notification_controller import (
    count_unread,
    list_notifications,
    mark_all_read,
    mark_read,
)
from app.core.deps import CurrentUser, DatabaseConnection
from app.schemas.notification_schema import NotificationPage, UnreadCount

router = APIRouter(prefix="/notifications", tags=["Bildirimler"])


@router.get("")
def list_page(
    current_user: CurrentUser,
    connection: DatabaseConnection,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=2147483647)] = 0,
) -> NotificationPage:
    return list_notifications(connection, current_user.id, limit, offset)


@router.get("/unread-count")
def unread_count(current_user: CurrentUser, connection: DatabaseConnection) -> UnreadCount:
    return count_unread(connection, current_user.id)


@router.patch("/read-all", status_code=204)
def read_all(current_user: CurrentUser, connection: DatabaseConnection) -> None:
    mark_all_read(connection, current_user.id)


@router.patch("/{notification_id}/read", status_code=204)
def read_one(
    notification_id: UUID, current_user: CurrentUser, connection: DatabaseConnection
) -> None:
    mark_read(connection, current_user.id, notification_id)
