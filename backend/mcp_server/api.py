"""The few DocFlow API calls the MCP tools need."""

from typing import Any

import httpx

from backend.mcp_server.config import AssistantSettings

NO_ANSWER = (
    "DocFlow did not answer. It may be waking up, which takes about a minute. "
    "Try again shortly."
)
UNSURE = (
    "The connection broke while sending. Ask the user to look in Your documents "
    "on the site before sending the file again."
)


class DocFlowError(Exception):
    """Something the assistant can explain to its user."""


def _message(response: httpx.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        body = {}
    body = body if isinstance(body, dict) else {}
    text = body.get("message") if response.status_code == 429 else body.get("detail")
    return str(text or f"DocFlow answered with an error ({response.status_code}).")


class DocFlowApi:
    def __init__(
        self,
        settings: AssistantSettings,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._settings = settings
        self._transport = transport

    async def _request(self, method: str, path: str, **options: Any) -> Any:
        async with httpx.AsyncClient(
            base_url=self._settings.api_url,
            headers={"Authorization": f"Bearer {self._settings.code}"},
            timeout=self._settings.timeout_seconds,
            transport=self._transport,
        ) as client:
            try:
                response = await client.request(method, path, **options)
            except httpx.HTTPError as exc:
                raise DocFlowError(NO_ANSWER if method == "GET" else UNSURE) from exc
        if response.is_error:
            raise DocFlowError(_message(response))
        return response.json()

    async def upload(
        self, name: str, content: bytes, mime_type: str, document_type: str
    ) -> int:
        # Wake the server first: a timeout here has not sent the document, so
        # trying again cannot send it twice.
        await self._request("GET", "/health")
        body = await self._request(
            "POST",
            "/api/v1/documents/upload",
            files={"file": (name, content, mime_type)},
            data={"document_type": document_type},
        )
        return int(body["document_id"])

    async def document(self, document_id: int) -> dict[str, Any]:
        return await self._request("GET", f"/api/v1/documents/{document_id}")

    async def export(self, document_id: int) -> dict[str, Any]:
        return await self._request("GET", f"/api/v1/documents/{document_id}/export")
