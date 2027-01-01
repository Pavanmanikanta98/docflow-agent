"""An assistant's code reads and sends for one session, and can never decide."""

from io import BytesIO

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from backend.api import middleware
from backend.api.deps import get_redis, require_person
from backend.api.main import app
from backend.models.db import Document, DocumentStatus
from backend.tests.integration.conftest import SESSION_A, SESSION_B, session_headers

CODES = "/api/v1/assistant/code"
DOCS = "/api/v1/documents"


class DictRedis:
    """The few Redis commands these routes use, backed by a dict."""

    def __init__(self) -> None:
        self.data: dict[str, bytes] = {}

    def setex(self, key: str, ttl: int, value: str | bytes) -> None:
        self.data[key] = value.encode() if isinstance(value, str) else value

    def get(self, key: str) -> bytes | None:
        return self.data.get(key)

    def mget(self, keys: list[str]) -> list[bytes | None]:
        return [self.data.get(key) for key in keys]

    def delete(self, *keys: str) -> None:
        for key in keys:
            self.data.pop(key, None)

    def ttl(self, key: str) -> int:
        return 100 if key in self.data else -2


@pytest.fixture()
def redis(client: TestClient) -> DictRedis:
    store = DictRedis()
    app.dependency_overrides[get_redis] = lambda: store
    return store


def new_code(client: TestClient, session: str = SESSION_A) -> str:
    response = client.post(CODES, headers=session_headers(session))
    assert response.status_code == 200
    return response.json()["code"]


def bearer(code: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {code}"}


def upload(client: TestClient, headers: dict[str, str]) -> int:
    response = client.post(
        f"{DOCS}/upload",
        files={"file": ("a.pdf", BytesIO(b"%PDF-1.4"), "application/pdf")},
        data={"document_type": "invoice"},
        headers=headers,
    )
    assert response.status_code == 200
    return int(response.json()["document_id"])


def test_a_document_sent_with_a_code_belongs_to_the_browser(client, redis):
    doc_id = upload(client, bearer(new_code(client)))
    url = f"{DOCS}/{doc_id}"
    assert client.get(url, headers=session_headers(SESSION_A)).status_code == 200
    assert client.get(url, headers=session_headers(SESSION_B)).status_code == 404


def test_an_assistant_cannot_approve(client, redis, test_db):
    code = new_code(client)
    doc_id = upload(client, bearer(code))
    doc = test_db.get(Document, doc_id)
    doc.status = DocumentStatus.awaiting_review
    doc.confidence_score = 0.9
    doc.extraction_results = {"vendor_name": "Acme"}
    test_db.commit()
    decision = {"job_id": "x", "human_review_status": "approved"}
    url = f"{DOCS}/{doc_id}/review"

    # Adding a session header does not turn an assistant into a person.
    both = {**bearer(code), **session_headers(SESSION_A)}
    assert client.post(url, json=decision, headers=bearer(code)).status_code == 403
    assert client.post(url, json=decision, headers=both).status_code == 403
    test_db.refresh(doc)
    assert doc.status == DocumentStatus.awaiting_review

    person = client.post(url, json=decision, headers=session_headers(SESSION_A))
    assert person.status_code == 200


def test_an_assistant_never_sees_the_browser_id(client, redis):
    """With that id it could approve, so no response may carry it."""
    headers = bearer(new_code(client))
    doc_id = upload(client, headers)
    for path in (DOCS, f"{DOCS}/{doc_id}"):
        assert SESSION_A not in client.get(path, headers=headers).text


def test_a_new_code_replaces_the_old_one_and_cancel_ends_it(client, redis):
    old, new = new_code(client), new_code(client)
    assert client.get(DOCS, headers=bearer(old)).status_code == 401
    assert client.get(DOCS, headers=bearer(new)).status_code == 200
    assert client.delete(CODES, headers=session_headers()).status_code == 204
    assert client.get(DOCS, headers=bearer(new)).status_code == 401
    assert client.get(CODES, headers=session_headers()).json()["active"] is False


def test_an_assistant_cannot_manage_codes(client, redis):
    headers = bearer(new_code(client))
    assert client.post(CODES, headers=headers).status_code == 403
    assert client.delete(CODES, headers=headers).status_code == 403


def test_redis_holds_no_usable_code(client, redis):
    code = new_code(client)
    assert code not in str(redis.data)


def test_code_and_browser_share_one_daily_limit(client, redis, monkeypatch):
    code = new_code(client)
    monkeypatch.setattr(middleware, "_get_redis", lambda: redis)
    assert middleware.limited_session(bearer(code)) == SESSION_A
    assert middleware.limited_session(session_headers(SESSION_A)) == SESSION_A
    assert middleware.limited_session(bearer("dfa_wrong")) == "anonymous"


def test_every_new_writing_route_is_closed_to_assistants_unless_listed():
    allowed = {f"{DOCS}/upload"}
    for route in app.routes:
        if not isinstance(route, APIRoute) or route.methods <= {"GET", "HEAD"}:
            continue
        guards = {dependency.call for dependency in route.dependant.dependencies}
        assert route.path in allowed or require_person in guards, route.path
