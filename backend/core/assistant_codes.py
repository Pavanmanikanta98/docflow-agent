"""Codes that let an AI assistant act for one browser session (ADR 010).

A code can send and read documents. It can never approve one: the review route
refuses it. Only a hash is stored, so reading Redis does not reveal a code.
"""

import hashlib
import secrets
from collections.abc import Mapping

from redis import Redis

PREFIX = "dfa_"


def _code_key(digest: str) -> str:
    return f"assistant:code:{digest}"


def _session_key(session_id: str) -> str:
    return f"assistant:session:{session_id}"


def _digest(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def _text(value: bytes | str | None) -> str | None:
    return value.decode() if isinstance(value, bytes) else value


def create(redis: Redis, session_id: str, ttl_seconds: int) -> str:
    """A new code for this session. Any earlier code stops working."""
    cancel(redis, session_id)
    code = PREFIX + secrets.token_urlsafe(32)
    digest = _digest(code)
    redis.setex(_code_key(digest), ttl_seconds, session_id)
    redis.setex(_session_key(session_id), ttl_seconds, digest)
    return code


def cancel(redis: Redis, session_id: str) -> None:
    digest = _text(redis.get(_session_key(session_id)))
    redis.delete(_session_key(session_id))
    if digest:
        redis.delete(_code_key(digest))


def seconds_left(redis: Redis, session_id: str) -> int:
    """How long this session's code still works; 0 when there is none."""
    return max(0, int(redis.ttl(_session_key(session_id))))


def session_for(redis: Redis, code: str) -> str | None:
    """The session a code acts for, or None when it is unknown or replaced.

    Both keys must agree, so two codes made at the same moment cannot both live.
    """
    digest = _digest(code)
    session_id = _text(redis.get(_code_key(digest)))
    if session_id is None:
        return None
    current = _text(redis.get(_session_key(session_id)))
    return session_id if current == digest else None


def bearer_code(headers: Mapping[str, str]) -> str | None:
    """The code in an Authorization header; None when the caller sent no header."""
    header = headers.get("authorization") or headers.get("Authorization")
    if not header:
        return None
    return header.removeprefix("Bearer ").strip()
