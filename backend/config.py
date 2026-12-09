"""Server configuration loaded from environment variables (backend/.env or process env)."""

from __future__ import annotations

import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
BASE_DIR = BACKEND_DIR.parent

load_dotenv(BACKEND_DIR / ".env")
load_dotenv(BASE_DIR / ".env")

DATABASE_URL: str = os.getenv("DATABASE_URL", "").strip()

AI_API_KEY: str = (
    os.getenv("AI_API_KEY", "").strip()
    or os.getenv("GEMINI_API_KEY", "").strip()
)
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"

_env_jwt = os.getenv("JWT_SECRET", "").strip()
JWT_SECRET: str = _env_jwt if _env_jwt else secrets.token_urlsafe(32)

FRONTEND_URL: str = os.getenv("FRONTEND_URL", "").strip()
PORT: int = int(os.getenv("PORT", "8000"))

ALLOWED_ORIGINS: list[str] = [
    origin
    for origin in [
        FRONTEND_URL,
        "http://localhost:3000",
        "http://localhost:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]
    if origin
]
