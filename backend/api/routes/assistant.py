"""Routes: make, look up and cancel the code an AI assistant connects with."""

from fastapi import APIRouter, Depends
from redis import Redis

from backend.api.deps import get_redis, require_person
from backend.core import assistant_codes
from backend.core.config import settings
from backend.models.schemas import AssistantCodeResponse, AssistantCodeStatus

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.post("/code", response_model=AssistantCodeResponse)
def create_code(
    session_id: str = Depends(require_person),
    redis: Redis = Depends(get_redis),
) -> AssistantCodeResponse:
    ttl = settings.assistant_code_ttl_days * 24 * 3600
    code = assistant_codes.create(redis, session_id, ttl)
    return AssistantCodeResponse(code=code, expires_in_seconds=ttl)


@router.get("/code", response_model=AssistantCodeStatus)
def get_code_status(
    session_id: str = Depends(require_person),
    redis: Redis = Depends(get_redis),
) -> AssistantCodeStatus:
    left = assistant_codes.seconds_left(redis, session_id)
    return AssistantCodeStatus(active=left > 0, expires_in_seconds=left)


@router.delete("/code", status_code=204)
def cancel_code(
    session_id: str = Depends(require_person),
    redis: Redis = Depends(get_redis),
) -> None:
    assistant_codes.cancel(redis, session_id)
