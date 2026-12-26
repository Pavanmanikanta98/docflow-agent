"""The MCP tools, run through a real MCP client against a stand-in API."""

import json
from pathlib import Path
from typing import Any

import httpx
import pytest
from mcp import Client

from backend.mcp_server.api import DocFlowApi
from backend.mcp_server.config import AssistantSettings
from backend.mcp_server.server import build_server

FIELDS = {
    "vendor_name": "Harbour Print Co.",
    "total_amount": 4932.4,
    "due_date": None,
    "_evidence": {
        "vendor_name": {"status": "found", "quote": "Harbour Print Co.", "line": 1},
        "total_amount": {"status": "found", "quote": "Total 4,932.40", "line": 9},
    },
    "_review_reasons": ["math_mismatch"],
}


class Service:
    """What the DocFlow API would answer. Records the requests it gets."""

    def __init__(self, **document: Any) -> None:
        self.document = {
            "id": 7,
            "status": "completed",
            "human_review_status": None,
            "extraction_results": FIELDS,
            **document,
        }
        self.requests: list[httpx.Request] = []
        self.upload_status = 200

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        path = request.url.path
        if path == "/health":
            return httpx.Response(200, json={"status": "ok"})
        if path.endswith("/upload"):
            body = {"document_id": "7", "message": "Limit reached"}
            return httpx.Response(self.upload_status, json=body)
        if path.endswith("/export"):
            return httpx.Response(200, json=self.document["extraction_results"])
        return httpx.Response(200, json=self.document)


async def call(
    service: Service, folder: Path, tool: str, **arguments: Any
) -> tuple[bool, str]:
    settings = AssistantSettings(
        code="dfa_test", folder=folder, check_wait_seconds=0, _env_file=None
    )
    api = DocFlowApi(settings, transport=httpx.MockTransport(service))
    async with Client(build_server(settings, api)) as client:
        result = await client.call_tool(tool, arguments)
    return bool(result.is_error), "".join(part.text for part in result.content)


async def test_there_is_no_approve_tool(tmp_path: Path) -> None:
    settings = AssistantSettings(code="dfa_test", folder=tmp_path, _env_file=None)
    async with Client(build_server(settings)) as client:
        names = {tool.name for tool in (await client.list_tools()).tools}
    assert names == {"send_document", "check_document", "get_approved_data"}


async def test_sending_uses_the_code_and_returns_an_id(tmp_path: Path) -> None:
    (tmp_path / "a.pdf").write_bytes(b"%PDF-1.4")
    service = Service()
    failed, text = await call(
        service, tmp_path, "send_document", file="a.pdf", document_type="invoice"
    )
    assert not failed
    assert json.loads(text)["document_id"] == 7
    assert service.requests[-1].headers["authorization"] == "Bearer dfa_test"


@pytest.mark.parametrize("name", ["../secret.pdf", "/etc/hosts", "link.pdf", "a.txt"])
async def test_only_documents_inside_the_folder_are_sent(
    tmp_path: Path, name: str
) -> None:
    folder = tmp_path / "inbox"
    folder.mkdir()
    (tmp_path / "secret.pdf").write_bytes(b"%PDF-1.4")
    (folder / "a.txt").write_text("notes")
    (folder / "link.pdf").symlink_to(tmp_path / "secret.pdf")
    service = Service()
    failed, _ = await call(
        service, folder, "send_document", file=name, document_type="invoice"
    )
    assert failed
    assert service.requests == []


async def test_a_held_document_gives_reasons_and_a_link_but_no_values(
    tmp_path: Path,
) -> None:
    service = Service(status="awaiting_review")
    for tool in ("check_document", "get_approved_data"):
        _, text = await call(service, tmp_path, tool, document_id=7)
        assert "/review/7" in text
        assert "Subtotal plus tax does not equal the total" in text
        assert "4932.4" not in text


async def test_finished_data_says_where_each_value_came_from(tmp_path: Path) -> None:
    failed, text = await call(Service(), tmp_path, "get_approved_data", document_id=7)
    data = json.loads(text)
    assert not failed
    assert data["decided_by"] == "checks"
    assert data["values"]["total_amount"] == {
        "value": 4932.4,
        "source": {"status": "found", "quote": "Total 4,932.40", "line": 9},
    }
    assert data["values"]["due_date"] == {"value": None, "source": None}


async def test_a_person_s_approval_and_rejection_are_told_apart(tmp_path: Path) -> None:
    approved = Service(human_review_status="approved")
    _, text = await call(approved, tmp_path, "get_approved_data", document_id=7)
    assert json.loads(text)["decided_by"] == "person"

    rejected = Service(
        status="awaiting_review",
        human_review_status="rejected",
        human_review_rejection_reason="Wrong supplier",
    )
    _, text = await call(rejected, tmp_path, "check_document", document_id=7)
    assert json.loads(text)["status"] == "rejected"
    assert "Wrong supplier" in text


async def test_the_daily_limit_is_explained(tmp_path: Path) -> None:
    (tmp_path / "a.pdf").write_bytes(b"%PDF-1.4")
    service = Service()
    service.upload_status = 429
    failed, text = await call(
        service, tmp_path, "send_document", file="a.pdf", document_type="invoice"
    )
    assert failed
    assert "Limit reached" in text


async def test_a_sleeping_server_is_explained_and_nothing_is_sent(
    tmp_path: Path,
) -> None:
    (tmp_path / "a.pdf").write_bytes(b"%PDF-1.4")
    sent: list[str] = []

    def asleep(request: httpx.Request) -> httpx.Response:
        sent.append(request.url.path)
        raise httpx.ReadTimeout("asleep", request=request)

    failed, text = await call(
        asleep, tmp_path, "send_document", file="a.pdf", document_type="invoice"
    )
    assert failed
    assert "waking up" in text
    assert sent == ["/health"]
