"""The uploaded file's temporary home: Redis, never Postgres.

Rules (issue #56):
- The file is stored at upload with a time limit (`file_buffer_ttl_seconds`).
- While a document is held for human review the reviewer needs to see it, so
  the file stays, with a fresh time limit.
- Once nobody needs it (the document completed, failed, or the reviewer
  approved or rejected it) it is deleted at once.

The text read from the file follows the same rules, so the reviewer can see what
the model saw without the document text ever reaching Postgres.

Upload, worker and review route all go through here, so the rule lives in one
place.
"""

from typing import Any

from backend.core.config import settings
from backend.models.db import DocumentStatus


def buffer_key(document_id: int) -> str:
    return f"doc_bytes:{document_id}"


def store(redis: Any, document_id: int, file_bytes: bytes) -> None:
    redis.setex(buffer_key(document_id), settings.file_buffer_ttl_seconds, file_bytes)


def text_key(document_id: int) -> str:
    return f"doc_text:{document_id}"


def store_text(redis: Any, document_id: int, text: str) -> None:
    redis.setex(
        text_key(document_id), settings.file_buffer_ttl_seconds, text.encode("utf-8")
    )


def read_text(redis: Any, document_id: int) -> str | None:
    raw = redis.get(text_key(document_id))
    return raw.decode("utf-8", errors="replace") if raw else None


def release(redis: Any, document_id: int) -> None:
    redis.delete(text_key(document_id))
    redis.delete(buffer_key(document_id))


def keep_for_review_or_release(
    redis: Any, document_id: int, status: DocumentStatus
) -> None:
    """After processing: keep the file only for a document awaiting review."""
    if status == DocumentStatus.awaiting_review:
        redis.expire(text_key(document_id), settings.file_buffer_ttl_seconds)
        redis.expire(buffer_key(document_id), settings.file_buffer_ttl_seconds)
    else:
        release(redis, document_id)
