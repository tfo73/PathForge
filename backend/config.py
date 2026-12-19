"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

# Load .env from backend/ or project root if present
_BACKEND_DIR = Path(__file__).resolve().parent
_ROOT_DIR = _BACKEND_DIR.parent
load_dotenv(_ROOT_DIR / ".env", override=False)
load_dotenv(_BACKEND_DIR / ".env", override=True)


class Settings:
    def __init__(self) -> None:
        self.llm_provider: str = os.getenv("LLM_PROVIDER", "anthropic").strip().lower()
        # Accept either LLM_API_KEY or ANTHROPIC_API_KEY or OPENAI_API_KEY for convenience
        self.llm_api_key: str = (
            os.getenv("LLM_API_KEY")
            or os.getenv("ANTHROPIC_API_KEY")
            or os.getenv("OPENAI_API_KEY")
            or ""
        ).strip()
        self.llm_base_url: str = (
            os.getenv("LLM_BASE_URL")
            or os.getenv("ANTHROPIC_BASE_URL")
            or os.getenv("OPENAI_BASE_URL")
            or ""
        ).strip()
        self.llm_model: str = os.getenv(
            "LLM_MODEL", "claude-sonnet-4-20250514"
        ).strip()

        # Dedicated OpenAI API key for OpenAI Realtime API (falls back to LLM_API_KEY when provider is openai)
        explicit_openai = os.getenv("OPENAI_API_KEY", "").strip()
        self.openai_api_key: str = explicit_openai or (
            self.llm_api_key if self.llm_provider == "openai" else ""
        )

        raw_db_path = os.getenv("DATABASE_PATH", "./data/pathforge.db").strip()
        db_path = Path(raw_db_path)
        if not db_path.is_absolute():
            db_path = (_BACKEND_DIR / db_path).resolve()
        self.database_path: Path = db_path

        raw_origins = os.getenv(
            "CORS_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000,http://group10.gdgoncampusyu.com",
        )
        self.cors_origins: list[str] = [
            o.strip() for o in raw_origins.split(",") if o.strip()
        ]

        try:
            self.max_pdf_size_mb: int = int(os.getenv("MAX_PDF_SIZE_MB", "5"))
        except ValueError:
            self.max_pdf_size_mb = 5

    @property
    def max_pdf_size_bytes(self) -> int:
        return self.max_pdf_size_mb * 1024 * 1024

    @property
    def is_llm_configured(self) -> bool:
        return bool(
            self.llm_api_key
            and self.llm_api_key != "your-claude-api-key-here"
            and len(self.llm_api_key) >= 10
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
