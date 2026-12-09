"""FastAPI application and REST endpoints for TomoGPTchi."""

from __future__ import annotations

from contextlib import asynccontextmanager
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
from .database import get_connection, init_db, row_to_dict
from .gemini_service import generate_pet_reply

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="TomoGPTchi API",
    description="RoboFiesta Build Your Web (PS3) — AI Robot Pet Companion",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Pydantic Schemas ---


class SignupRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=24, pattern=r"^[a-zA-Z0-9_-]+$")
    password: str = Field(..., min_length=6, max_length=128)
    pet_name: str = Field(default=DEFAULT_PET_NAME, min_length=1, max_length=24)


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=24)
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


def _fetch_and_decay_pet(conn: Any, user_id: int) -> dict[str, Any]:
    row = conn.execute("SELECT * FROM pets WHERE user_id = ?", (user_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pet not found for this user.")

    pet = dict(row)
    decayed = calculate_decayed_stats(pet)
    conn.execute(
        """
        UPDATE pets
        SET hunger = ?, energy = ?, mood = ?, last_updated = ?
        WHERE id = ?
        """,
        (decayed["hunger"], decayed["energy"], decayed["mood"], decayed["last_updated"], pet["id"]),
    )
    conn.commit()
    return decayed


def _fetch_recent_care_logs(conn: Any, pet_id: int, limit: int = 8) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT id, action, hunger_after, energy_after, mood_after, created_at "
        "FROM care_logs WHERE pet_id = ? ORDER BY id DESC LIMIT ?",
        (pet_id, limit),
    ).fetchall()
    return [dict(r) for r in rows]


def _fetch_recent_chat(conn: Any, pet_id: int, limit: int = 20) -> list[dict[str, Any]]:
    rows = conn.execute(
        "SELECT id, sender, message, created_at "
        "FROM chat_messages WHERE pet_id = ? ORDER BY id DESC LIMIT ?",
        (pet_id, limit),
    ).fetchall()
    return [dict(r) for r in reversed(rows)]


# --- API Endpoints ---


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "app": "TomoGPTchi"}


@app.get("/api/lore")
def get_lore() -> dict[str, Any]:
    return {"default_name": DEFAULT_PET_NAME, "lore": PET_LORE}


@app.post("/api/auth/signup", status_code=status.HTTP_201_CREATED)
def signup(body: SignupRequest) -> dict[str, Any]:
    username = body.username.strip()
    pet_name = body.pet_name.strip() or DEFAULT_PET_NAME
    conn = get_connection()
    try:
        existing = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already taken.")

        now = utc_now_iso()
        pw_hash, salt = hash_password(body.password)
        cur = conn.execute(
            "INSERT INTO users (username, password_hash, salt, created_at) VALUES (?, ?, ?, ?)",
            (username, pw_hash, salt, now),
        )
        user_id = cur.lastrowid

        cur_pet = conn.execute(
            """
            INSERT INTO pets (user_id, name, hunger, energy, mood, last_updated, created_at)
            VALUES (?, ?, 85.0, 85.0, 85.0, ?, ?)
            """,
            (user_id, pet_name, now, now),
        )
        pet_id = cur_pet.lastrowid
        conn.execute(
            "INSERT INTO chat_messages (pet_id, sender, message, created_at) VALUES (?, 'pet', ?, ?)",
            (pet_id, f"*chirp!* Hello {username}! I'm {pet_name}, your new robot companion!", now),
        )
        conn.commit()

        pet = _fetch_and_decay_pet(conn, user_id)
        token = create_access_token(user_id, username)
        return {
            "token": token,
            "user": {"id": user_id, "username": username},
            "pet": pet,
        }
    finally:
        conn.close()


@app.post("/api/auth/login")
def login(body: LoginRequest) -> dict[str, Any]:
    username = body.username.strip()
    conn = get_connection()
    try:
        user_row = row_to_dict(
            conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
        )
        if not user_row or not verify_password(body.password, user_row["password_hash"], user_row["salt"]):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password.")

        pet = _fetch_and_decay_pet(conn, user_row["id"])
        token = create_access_token(user_row["id"], user_row["username"])
        return {
            "token": token,
            "user": {"id": user_row["id"], "username": user_row["username"]},
            "pet": pet,
        }
    finally:
        conn.close()


@app.get("/api/pet")
def get_pet_state(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    conn = get_connection()
    try:
        pet = _fetch_and_decay_pet(conn, current_user["id"])
        care_logs = _fetch_recent_care_logs(conn, pet["id"])
        chat_history = _fetch_recent_chat(conn, pet["id"])
        return {
            "user": current_user,
            "pet": pet,
            "care_logs": care_logs,
            "chat_history": chat_history,
        }
    finally:
        conn.close()


@app.post("/api/pet/care")
def perform_care_action(
    body: CareRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM pets WHERE user_id = ?", (current_user["id"],)).fetchone()
        if row is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pet not found.")

        updated = apply_care_action(dict(row), body.action)
        conn.execute(
            """
            UPDATE pets
            SET hunger = ?, energy = ?, mood = ?, last_updated = ?, last_care_action = ?, last_care_at = ?
            WHERE id = ?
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
        conn.execute(
            """
            INSERT INTO care_logs (pet_id, action, hunger_after, energy_after, mood_after, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                updated["id"],
                body.action,
                updated["hunger"],
                updated["energy"],
                updated["mood"],
                updated["last_updated"],
            ),
        )
        conn.commit()
        care_logs = _fetch_recent_care_logs(conn, updated["id"])
        return {"pet": updated, "care_logs": care_logs}
    finally:
        conn.close()


@app.post("/api/pet/rename")
def rename_pet(
    body: RenamePetRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    new_name = body.name.strip()
    if not new_name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Pet name cannot be empty.")

    conn = get_connection()
    try:
        conn.execute("UPDATE pets SET name = ? WHERE user_id = ?", (new_name, current_user["id"]))
        conn.commit()
        pet = _fetch_and_decay_pet(conn, current_user["id"])
        return {"pet": pet}
    finally:
        conn.close()


@app.post("/api/pet/interact")
def interact_with_pet(
    body: InteractRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Handle direct tactile/HUD interactions with VOLT-7 on the stage."""
    conn = get_connection()
    try:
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

        conn.execute(
            "UPDATE pets SET mood = ?, last_updated = ? WHERE id = ?",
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
    finally:
        conn.close()


@app.post("/api/chat")
def chat_with_pet(
    body: ChatRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    user_message = body.message.strip()
    if not user_message:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message cannot be empty.")

    conn = get_connection()
    try:
        pet = _fetch_and_decay_pet(conn, current_user["id"])
        care_logs = _fetch_recent_care_logs(conn, pet["id"])
        recent_chat = _fetch_recent_chat(conn, pet["id"])

        now_user = utc_now_iso()
        conn.execute(
            "INSERT INTO chat_messages (pet_id, sender, message, created_at) VALUES (?, 'user', ?, ?)",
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
        conn.execute(
            "INSERT INTO chat_messages (pet_id, sender, message, created_at) VALUES (?, 'pet', ?, ?)",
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
    finally:
        conn.close()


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
