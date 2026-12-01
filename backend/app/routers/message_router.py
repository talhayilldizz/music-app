from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response

from app.controllers.message_controller import (
    count_pending_requests,
    decide_request,
    get_message_counts,
    list_conversations,
    list_requests,
    mark_conversation_read,
    send_message,
    song_history,
)
from app.core.deps import CurrentUser, DatabaseConnection
from app.core.rate_limit import enforce_limit
from app.schemas.message_schema import (
    ConversationPage,
    MessageCounts,
    MessageSend,
    SongHistory,
    SongReadBoundary,
    SongRequestCount,
    SongRequestDecision,
    SongRequestPage,
    SongSendResult,
)

router = APIRouter(prefix="/messages", tags=["Mesajlar"])
PageSize = Annotated[int, Query(ge=1, le=50)]
PageOffset = Annotated[int, Query(ge=0, le=2_147_483_647)]


@router.get("", response_model=ConversationPage)
def conversations(user: CurrentUser, db: DatabaseConnection, limit: PageSize = 20, offset: PageOffset = 0):
    return list_conversations(db, user.id, limit, offset)


@router.post("", response_model=SongSendResult)
def send(data: MessageSend, user: CurrentUser, db: DatabaseConnection):
    enforce_limit(key=f"song-message:{user.id}", limit=30, window_seconds=60)
    return send_message(db, user.id, data)


@router.get("/counts", response_model=MessageCounts)
def counts(user: CurrentUser, db: DatabaseConnection):
    return get_message_counts(db, user.id)


@router.get("/requests", response_model=SongRequestPage)
def incoming(user: CurrentUser, db: DatabaseConnection, limit: PageSize = 20, offset: PageOffset = 0):
    return list_requests(db, user.id, limit, offset)


@router.get("/requests/count", response_model=SongRequestCount)
def incoming_count(user: CurrentUser, db: DatabaseConnection):
    return SongRequestCount(count=count_pending_requests(db, user.id))


@router.patch("/requests/{request_id}", response_model=SongSendResult)
def decide(request_id: UUID, data: SongRequestDecision, user: CurrentUser, db: DatabaseConnection):
    return decide_request(db, user.id, request_id, data.status)


@router.get("/with/{peer_id}", response_model=SongHistory)
def history(peer_id: UUID, user: CurrentUser, db: DatabaseConnection, limit: PageSize = 20, before: UUID | None = None):
    return song_history(db, user.id, peer_id, limit, before)


@router.patch("/with/{peer_id}/read", status_code=204)
def read_history(peer_id: UUID, data: SongReadBoundary, user: CurrentUser, db: DatabaseConnection):
    mark_conversation_read(db, user.id, peer_id, data.through)
    return Response(status_code=204)
