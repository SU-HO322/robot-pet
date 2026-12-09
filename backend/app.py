"""FastAPI application and REST endpoints for TomoGPTchi (Supabase Postgres)."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Literal

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from pet_engine import (
    DEFAULT_PET_NAME,
    PET_LORE,
    apply_care_action,
    calculate_decayed_stats,
)
from pet_engine.state import clamp_stat, derive_expression, utc_now_iso

from .auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from .config import ALLOWED_ORIGINS
from .database import get_connection, init_db
from .gemini_service import generate_pet_reply

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


logger = logging.getLogger(__name__)


_db_initialized = False


def _ensure_db() -> None:
    global _db_initialized
    if not _db_initialized:
        init_db()
        _db_initialized = True


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        _ensure_db()
    except Exception as exc:
        logger.error("Database initialization deferred: %s", exc)
    yield


app = FastAPI(
    title="TomoGPTchi API",
    description="RoboFiesta Build Your Web (PS3) — AI Robot Pet Companion",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS or ["http://localhost:8000", "http://127.0.0.1:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Pydantic Schemas ---


class SignupRequest(BaseModel):
    username: str | None = Field(default=None, min_length=3, max_length=24, pattern=r"^[a-zA-Z0-9_-]+$")
    email: str | None = Field(default=None, min_length=3, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    pet_name: str = Field(default=DEFAULT_PET_NAME, min_length=1, max_length=24)


class LoginRequest(BaseModel):
    username: str | None = Field(default=None, min_length=1, max_length=120)
    email: str | None = Field(default=None, min_length=1, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


class CareRequest(BaseModel):
    action: Literal["feed", "charge", "play"]


class RenamePetRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=24)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)


class InteractRequest(BaseModel):
    interaction: Literal["pet", "boop", "tickle", "status_scan"]


_STATUS_KEYWORDS = (
    "status",
    "how are you",
    "how r u",
    "how do you feel",
    "how's your",
    "hows your",
    "telemetry",
    "stats",
    "sensor",
    "battery",
    "fuel",
    "hunger",
    "energy",
    "mood",
    "health",
    "diagnos",
    "scan",
    "checkup",
    "check-up",
    "vital",
)

_CHIRP_KEYWORDS = (
    "hello",
    "hi ",
    "hey",
    "good bot",
    "cute",
    "pet ",
    "boop",
    "hug",
    "love you",
)


def _detect_chat_cue(message: str) -> tuple[bool, str | None]:
    """Detect whether a chat prompt warrants zooming into VOLT-7's face or a chirp cue."""
    normalized = f" {message.strip().lower()} "
    if any(kw in normalized for kw in _STATUS_KEYWORDS):
        return True, "status_zoom"
    if any(kw in normalized for kw in _CHIRP_KEYWORDS):
        return False, "happy_chirp"
    return False, None


# --- Internal Helpers ---


def _serialize_dt(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def _serialize_pet(pet: dict[str, Any]) -> dict[str, Any]:
    out = dict(pet)
    for key in ("last_updated", "last_care_at", "created_at"):
        if key in out:
            out[key] = _serialize_dt(out[key])
    return out


def _fetch_and_decay_pet(conn: Any, user_id: int) -> dict[str, Any]:
    with conn.cursor() as cur:
        cur.execute("SELECT * FROM pets WHERE user_id = %s", (user_id,))
        row = cur.fetchone()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pet not found for this user.")

    pet = _serialize_pet(dict(row))
    decayed = calculate_decayed_stats(pet)
    with conn.cursor() as cur:
        cur.execute(
            """
            UPDATE pets
            SET hunger = %s, energy = %s, mood = %s, last_updated = %s
            WHERE id = %s
            """,
            (decayed["hunger"], decayed["energy"], decayed["mood"], decayed["last_updated"], pet["id"]),
        )
    conn.commit()
    return _serialize_pet(decayed)


def _fetch_recent_care_logs(conn: Any, pet_id: int, limit: int = 10) -> list[dict[str, Any]]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, action, hunger_after, energy_after, mood_after, created_at
            FROM care_log
            WHERE pet_id = %s
            ORDER BY id DESC
            LIMIT %s
            """,
            (pet_id, limit),
        )
        rows = cur.fetchall()
    return [
        {**dict(r), "created_at": _serialize_dt(r["created_at"])}
        for r in rows
    ]


def _fetch_recent_chat(conn: Any, pet_id: int, limit: int = 20) -> list[dict[str, Any]]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, sender, message, created_at
            FROM chat_messages
            WHERE pet_id = %s
            ORDER BY id DESC
            LIMIT %s
            """,
            (pet_id, limit),
        )
        rows = cur.fetchall()
    return [
        {**dict(r), "created_at": _serialize_dt(r["created_at"])}
        for r in reversed(rows)
    ]


def _execute_care_action(user_id: int, action: str) -> dict[str, Any]:
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM pets WHERE user_id = %s", (user_id,))
            row = cur.fetchone()
        if row is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pet not found.")

        updated = apply_care_action(_serialize_pet(dict(row)), action)
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE pets
                SET hunger = %s, energy = %s, mood = %s, last_updated = %s,
                    last_care_action = %s, last_care_at = %s
                WHERE id = %s
                """,
                (
                    updated["hunger"],
                    updated["energy"],
                    updated["mood"],
                    updated["last_updated"],
                    updated["last_care_action"],
                    updated["last_care_at"],
                    updated["id"],
                ),
            )
            cur.execute(
                """
                INSERT INTO care_log (pet_id, action, hunger_after, energy_after, mood_after, created_at)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (
                    updated["id"],
                    action,
                    updated["hunger"],
                    updated["energy"],
                    updated["mood"],
                    updated["last_updated"],
                ),
            )
        conn.commit()
        care_logs = _fetch_recent_care_logs(conn, updated["id"])
        return {"pet": _serialize_pet(updated), "care_logs": care_logs}


# --- Health & Lore ---


@app.get("/health")
@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "app": "TomoGPTchi"}


@app.get("/api/lore")
def get_lore() -> dict[str, Any]:
    return {"default_name": DEFAULT_PET_NAME, "lore": PET_LORE}


# --- Auth ---


@app.post("/api/auth/signup", status_code=status.HTTP_201_CREATED)
def signup(body: SignupRequest) -> dict[str, Any]:
    raw_email = (body.email or "").strip().lower()
    raw_username = (body.username or "").strip()

    if not raw_email and not raw_username:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username or email is required.")

    username = raw_username or raw_email.split("@")[0][:24]
    email = raw_email or f"{username.lower()}@tomogptchi.local"
    pet_name = body.pet_name.strip() or DEFAULT_PET_NAME

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id FROM users WHERE email = %s OR username = %s",
                (email, username),
            )
            if cur.fetchone():
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username or email is already taken.")

            now = utc_now_iso()
            pw_hash = hash_password(body.password)
            cur.execute(
                """
                INSERT INTO users (email, username, password_hash, created_at)
                VALUES (%s, %s, %s, %s)
                RETURNING id
                """,
                (email, username, pw_hash, now),
            )
            user_id = cur.fetchone()["id"]

            cur.execute(
                """
                INSERT INTO pets (user_id, name, hunger, energy, mood, last_updated, created_at)
                VALUES (%s, %s, 85.0, 85.0, 85.0, %s, %s)
                RETURNING id
                """,
                (user_id, pet_name, now, now),
            )
            pet_id = cur.fetchone()["id"]
            cur.execute(
                "INSERT INTO chat_messages (pet_id, sender, message, created_at) VALUES (%s, 'pet', %s, %s)",
                (pet_id, f"*chirp!* Hello {username}! I'm {pet_name}, your new robot companion!", now),
            )
        conn.commit()

        pet = _fetch_and_decay_pet(conn, user_id)
        token = create_access_token(user_id, username, email)
        return {
            "token": token,
            "user": {"id": user_id, "username": username, "email": email},
            "pet": pet,
        }


@app.post("/api/auth/login")
def login(body: LoginRequest) -> dict[str, Any]:
    identifier = (body.email or body.username or "").strip()
    if not identifier:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username or email is required.")

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT * FROM users WHERE email = %s OR username = %s",
                (identifier.lower(), identifier),
            )
            user_row = cur.fetchone()

        if not user_row or not verify_password(body.password, user_row["password_hash"]):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials.")

        pet = _fetch_and_decay_pet(conn, user_row["id"])
        token = create_access_token(user_row["id"], user_row["username"], user_row["email"])
        return {
            "token": token,
            "user": {
                "id": user_row["id"],
                "username": user_row["username"],
                "email": user_row["email"],
            },
            "pet": pet,
        }


# --- Pet & Care ---


@app.get("/api/pet")
def get_pet_state(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    with get_connection() as conn:
        pet = _fetch_and_decay_pet(conn, current_user["id"])
        care_logs = _fetch_recent_care_logs(conn, pet["id"])
        chat_history = _fetch_recent_chat(conn, pet["id"])
        return {
            "user": current_user,
            "pet": pet,
            "care_logs": care_logs,
            "chat_history": chat_history,
        }


@app.post("/api/pet/care")
def perform_care_action(
    body: CareRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    return _execute_care_action(current_user["id"], body.action)


@app.post("/api/feed")
def feed_pet(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return _execute_care_action(current_user["id"], "feed")


@app.post("/api/charge")
def charge_pet(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return _execute_care_action(current_user["id"], "charge")


@app.post("/api/play")
def play_pet(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return _execute_care_action(current_user["id"], "play")


@app.post("/api/pet/rename")
def rename_pet(
    body: RenamePetRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    new_name = body.name.strip()
    if not new_name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Pet name cannot be empty.")

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("UPDATE pets SET name = %s WHERE user_id = %s", (new_name, current_user["id"]))
        conn.commit()
        pet = _fetch_and_decay_pet(conn, current_user["id"])
        return {"pet": pet}


# --- Public Leaderboard ---


@app.get("/api/leaderboard")
def get_leaderboard(limit: int = 10) -> dict[str, Any]:
    safe_limit = max(1, min(50, limit))
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT
                    p.id,
                    p.name AS pet_name,
                    u.username AS owner,
                    p.hunger,
                    p.energy,
                    p.mood,
                    ROUND(((p.hunger + p.energy + p.mood) / 3.0)::numeric, 1) AS happiness_score
                FROM pets p
                JOIN users u ON u.id = p.user_id
                ORDER BY happiness_score DESC, p.mood DESC
                LIMIT %s
                """,
                (safe_limit,),
            )
            rows = cur.fetchall()
    return {"leaderboard": [dict(r) for r in rows]}


# --- AI Chat ---


@app.post("/api/pet/interact")
def interact_with_pet(
    body: InteractRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Handle direct tactile/HUD interactions with VOLT-7 on the stage."""
    with get_connection() as conn:
        pet = _fetch_and_decay_pet(conn, current_user["id"])
        kind = body.interaction

        if kind == "status_scan":
            reaction = (
                f"*visor zoom* Fuel {pet['hunger']:.0f}% · "
                f"Battery {pet['energy']:.0f}% · Mood {pet['mood']:.0f}% ({pet['expression']})"
            )
            return {
                "pet": pet,
                "interaction": kind,
                "focus_face": True,
                "reaction": reaction,
            }

        mood_deltas = {"pet": 3.0, "tickle": 4.0, "boop": 2.0}
        now = utc_now_iso()
        pet["mood"] = clamp_stat(float(pet["mood"]) + mood_deltas[kind])
        pet["last_updated"] = now
        pet["expression"] = derive_expression(pet)

        with conn.cursor() as cur:
            cur.execute(
                "UPDATE pets SET mood = %s, last_updated = %s WHERE id = %s",
                (pet["mood"], pet["last_updated"], pet["id"]),
            )
        conn.commit()

        reactions = {
            "pet": f"*happy chime!* {pet['name']} leans into your hand (+3 Mood)!",
            "tickle": f"*giggle-whir!* Core resonance tickles! (+4 Mood)",
            "boop": f"*bzz-boing!* Antenna relay calibrated! (+2 Mood)",
        }
        return {
            "pet": pet,
            "interaction": kind,
            "focus_face": False,
            "reaction": reactions[kind],
        }


@app.post("/api/chat")
def chat_with_pet(
    body: ChatRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    user_message = body.message.strip()
    if not user_message:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty.")

    with get_connection() as conn:
        pet = _fetch_and_decay_pet(conn, current_user["id"])
        care_logs = _fetch_recent_care_logs(conn, pet["id"], limit=10)
        recent_chat = _fetch_recent_chat(conn, pet["id"])

        now_user = utc_now_iso()
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO chat_messages (pet_id, sender, message, created_at) VALUES (%s, 'user', %s, %s)",
                (pet["id"], user_message, now_user),
            )

        reply_text, used_gemini = generate_pet_reply(
            pet=pet,
            owner_username=current_user["username"],
            user_message=user_message,
            recent_care_logs=care_logs,
            recent_chat=recent_chat,
        )

        now_pet = utc_now_iso()
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO chat_messages (pet_id, sender, message, created_at) VALUES (%s, 'pet', %s, %s)",
                (pet["id"], reply_text, now_pet),
            )
        conn.commit()

        focus_face, interaction_cue = _detect_chat_cue(user_message)
        return {
            "reply": reply_text,
            "used_gemini": used_gemini,
            "pet": pet,
            "chat_history": _fetch_recent_chat(conn, pet["id"]),
            "focus_face": focus_face,
            "interaction_cue": interaction_cue,
        }


# --- Static Frontend Hosting ---

FRONTEND_DIST_DIR = FRONTEND_DIR / "dist"

if (FRONTEND_DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")), name="assets")

if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


def _resolve_index() -> Path:
    dist_index = FRONTEND_DIST_DIR / "index.html"
    if dist_index.exists():
        return dist_index
    return FRONTEND_DIR / "index.html"


@app.get("/")
def serve_index() -> FileResponse:
    index_path = _resolve_index()
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Frontend index.html not found.")
    return FileResponse(str(index_path))


@app.get("/{full_path:path}")
def serve_spa(full_path: str) -> FileResponse:
    if full_path.startswith(("api/", "api", "assets/", "static/")):
        raise HTTPException(status_code=404, detail="Not found.")
    index_path = _resolve_index()
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Frontend index.html not found.")
    return FileResponse(str(index_path))
