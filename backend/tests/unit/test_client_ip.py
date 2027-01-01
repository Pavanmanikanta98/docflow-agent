"""The per-IP daily limit must count each visitor, not the load balancer.

Behind Render's load balancer every request arrives from the balancer's own
address, so ``request.client.host`` is the same for all visitors unless
uvicorn trusts ``X-Forwarded-For`` (issue #69).
"""

import re
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from backend.api import middleware
from backend.api.middleware import RateLimitMiddleware

START_SCRIPT = Path(__file__).resolve().parents[2] / "start.sh"
UPLOAD_PATH = "/api/v1/documents/upload"
BALANCER_IP = "10.1.2.3"
VISITOR_IP = "203.0.113.7"


class _RecordingPipeline:
    """Minimal Redis pipeline: every counter reads 0; keys are recorded."""

    def __init__(self, keys: list[str]) -> None:
        self._keys = keys
        self._ops = 0

    def get(self, key: str) -> None:
        self._keys.append(key)
        self._ops += 1

    def incr(self, key: str) -> None:
        self._ops += 1

    def expire(self, key: str, ttl: int) -> None:
        self._ops += 1

    def execute(self) -> list[None]:
        return [None] * self._ops


class _RecordingRedis:
    def __init__(self) -> None:
        self.keys: list[str] = []

    def pipeline(self) -> _RecordingPipeline:
        return _RecordingPipeline(self.keys)


def _uvicorn_commands() -> list[str]:
    """Each uvicorn command in start.sh, with line continuations joined."""
    script = START_SCRIPT.read_text().replace("\\\n", " ")
    return [line for line in script.splitlines() if "uvicorn " in line]


def _build_app(trusted_hosts: str) -> ProxyHeadersMiddleware:
    app = FastAPI()
    app.add_middleware(RateLimitMiddleware)

    @app.post(UPLOAD_PATH)
    async def upload() -> dict[str, bool]:
        return {"ok": True}

    return ProxyHeadersMiddleware(app, trusted_hosts=trusted_hosts)


async def _counted_ip(trusted_hosts: str, monkeypatch: pytest.MonkeyPatch) -> str:
    redis = _RecordingRedis()
    monkeypatch.setattr(middleware, "_get_redis", lambda: redis)
    transport = httpx.ASGITransport(
        app=_build_app(trusted_hosts), client=(BALANCER_IP, 50000)
    )
    async with httpx.AsyncClient(transport=transport, base_url="http://t") as client:
        response = await client.post(
            UPLOAD_PATH, headers={"X-Forwarded-For": VISITOR_IP}
        )
    assert response.status_code == 200
    (ip_key,) = [k for k in redis.keys if k.startswith("ratelimit:ip:")]
    return ip_key.split(":")[2]


def test_start_script_trusts_forwarded_client_address() -> None:
    commands = _uvicorn_commands()
    assert commands, "start.sh should start uvicorn"
    for command in commands:
        assert "--proxy-headers" in command
        assert re.search(r"--forwarded-allow-ips\s+\S+", command), command
    assert 'FORWARDED_ALLOW_IPS="${FORWARDED_ALLOW_IPS:-*}"' in START_SCRIPT.read_text()


@pytest.mark.asyncio
async def test_per_ip_limit_counts_the_visitor_when_proxy_is_trusted(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert await _counted_ip("*", monkeypatch) == VISITOR_IP


@pytest.mark.asyncio
async def test_per_ip_limit_counts_the_balancer_with_uvicorn_default(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """uvicorn's default trusts only 127.0.0.1: the bug from issue #69."""
    assert await _counted_ip("127.0.0.1", monkeypatch) == BALANCER_IP
