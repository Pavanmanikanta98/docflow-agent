"""
Central configuration — all env vars loaded here.
Never call os.getenv() anywhere else in the codebase.
"""

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",  # Ignore leftover env vars (e.g. ENCRYPTION_KEY, now unused)
    )

    # LLM (the server's key is used for every request by default)
    llm_provider: str = Field("groq")
    llm_model: str = Field("openai/gpt-oss-20b")
    groq_api_key: str = Field("")
    openai_api_key: str = Field("")
    # Override Groq's base URL to point at scripts/fake_groq.py for a local
    # load test (ADR 006). Empty means "use Groq's real endpoint" — never set
    # in a real deployment.
    groq_base_url: str = Field("")

    # Database
    database_url: str = Field(...)

    # Redis / ARQ
    redis_url: str = Field(...)

    # Rate limiting
    rate_limit_per_session: int = Field(10)  # per session per day
    rate_limit_per_ip: int = Field(30)  # per IP per day
    rate_limit_global: int = Field(500)  # global daily cap

    # App
    allowed_origins: str = Field("http://localhost:3000")
    confidence_threshold: float = Field(...)
    max_upload_size_mb: int = Field(...)
    environment: str = Field(...)
    webhook_timeout_seconds: int = Field(...)
    # Outbound webhooks are off unless explicitly enabled (keep off on the public demo).
    webhooks_enabled: bool = Field(False)
    webhook_secret: str = Field("")

    # ADR 006 — token budget (Groq free tier: 30 RPM, 1K RPD, 8K TPM, 200K TPD).
    # Moving to a paid tier is an env change, not a code change.
    llm_tpm: int = Field(8000)
    llm_rpm: int = Field(30)
    llm_tpd: int = Field(200000)
    llm_rpd: int = Field(1000)
    llm_max_completion_tokens: int = Field(1024)
    # How long an uploaded file may stay in Redis (issue #56). Held for the
    # reviewer while a document awaits review, deleted sooner when not needed.
    file_buffer_ttl_seconds: int = Field(3600)
    # ADR 006 — a request estimated above this share of TPM gets chunked at
    # page boundaries instead of sent as one call.
    llm_max_request_share: float = Field(0.5)
    # How many documents one browser session may have in flight at once,
    # so one visitor's batch upload cannot starve everyone else's queue.
    session_inflight_cap: int = Field(2)
    # How long an AI assistant's code works (ADR 010).
    assistant_code_ttl_days: int = Field(30)
    # How many times a malformed structured reply from the model is retried
    # before the document fails (issue #65). pydantic-ai's own default is 1.
    llm_output_retries: int = Field(3)

    # ADR 006 — paid "Developer" tier limits, for scripts/cost_report.py's
    # throughput comparison only (never used to gate the free-tier demo).
    # 0 means "not verified" — this session has no Developer-tier account to
    # check these against; cost_report.py reports "not measured yet" rather
    # than inventing a number when they are left at 0.
    llm_developer_tpm: int = Field(0)
    llm_developer_rpm: int = Field(0)
    llm_developer_tpd: int = Field(0)
    llm_developer_rpd: int = Field(0)

settings = Settings()


