"""Settings of the MCP server, which runs on the user's own computer.

Kept apart from backend/core/config.py, which needs a database and Redis.
"""

from pathlib import Path

from pydantic import DirectoryPath, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class AssistantSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="DOCFLOW_", extra="ignore")

    code: str = Field(..., min_length=1)
    # The only folder the assistant may send files from.
    folder: DirectoryPath = Field(default=...)
    api_url: str = Field("https://docflow-backend-tv1p.onrender.com")
    site_url: str = Field("https://docflow-agent.vercel.app")
    timeout_seconds: float = Field(50)
    # How long one check waits for a result before answering "working".
    check_wait_seconds: float = Field(30)

    @property
    def inbox(self) -> Path:
        return self.folder.resolve()
