"""Server configuration loaded from environment variables."""

from __future__ import annotations

import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

_env_jwt = os.getenv("JWT_SECRET", "").strip()
JWT_SECRET: str = _env_jwt if _env_jwt else secrets.token_urlsafe(32)

DATABASE_PATH: Path = Path(
    os.getenv("DATABASE_PATH", str(BASE_DIR / "data" / "tomogptchi.db"))
)
PORT: int = int(os.getenv("PORT", "8000"))

DEMO_USERNAME: str = "demo"
DEMO_PASSWORD: str = "robofiesta2026"
