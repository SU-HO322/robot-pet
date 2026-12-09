"""SQLite database schema, helpers, and demo account seeding."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

from pet_engine import DEFAULT_PET_NAME
from pet_engine.state import utc_now_iso

from .auth import hash_password
from .config import DATABASE_PATH, DEMO_PASSWORD, DEMO_USERNAME


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    """Open a SQLite connection with Row factory and foreign keys enabled."""
    target = db_path or DATABASE_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db(db_path: Path | None = None) -> None:
    """Create tables if they do not exist and seed the demo account."""
    conn = get_connection(db_path)
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                salt TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS pets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL UNIQUE,
                name TEXT NOT NULL,
                hunger REAL NOT NULL DEFAULT 80.0,
                energy REAL NOT NULL DEFAULT 80.0,
                mood REAL NOT NULL DEFAULT 80.0,
                last_updated TEXT NOT NULL,
                last_care_action TEXT,
                last_care_at TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS care_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                pet_id INTEGER NOT NULL,
                action TEXT NOT NULL,
                hunger_after REAL NOT NULL,
                energy_after REAL NOT NULL,
                mood_after REAL NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                pet_id INTEGER NOT NULL,
                sender TEXT NOT NULL CHECK (sender IN ('user', 'pet')),
                message TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (pet_id) REFERENCES pets (id) ON DELETE CASCADE
            );
            """
        )
        conn.commit()
        _seed_demo_account(conn)
    finally:
        conn.close()


def _seed_demo_account(conn: sqlite3.Connection) -> None:
    """Ensure the judge-ready demo account and its pet exist."""
    existing = conn.execute(
        "SELECT id FROM users WHERE username = ?", (DEMO_USERNAME,)
    ).fetchone()
    if existing:
        return

    now = utc_now_iso()
    pw_hash, salt = hash_password(DEMO_PASSWORD)
    cur = conn.execute(
        "INSERT INTO users (username, password_hash, salt, created_at) VALUES (?, ?, ?, ?)",
        (DEMO_USERNAME, pw_hash, salt, now),
    )
    user_id = cur.lastrowid
    cur_pet = conn.execute(
        """
        INSERT INTO pets (user_id, name, hunger, energy, mood, last_updated, last_care_action, last_care_at, created_at)
        VALUES (?, ?, 74.0, 68.0, 82.0, ?, 'play', ?, ?)
        """,
        (user_id, DEFAULT_PET_NAME, now, now, now),
    )
    pet_id = cur_pet.lastrowid
    conn.execute(
        """
        INSERT INTO care_logs (pet_id, action, hunger_after, energy_after, mood_after, created_at)
        VALUES (?, 'play', 74.0, 68.0, 82.0, ?)
        """,
        (pet_id, now),
    )
    conn.execute(
        """
        INSERT INTO chat_messages (pet_id, sender, message, created_at)
        VALUES (?, 'pet', ?, ?)
        """,
        (
            pet_id,
            "*chirp-whir!* Boot sequence complete! I'm VOLT-7—ready for Byte-Berries, Solar-Dock naps, and Holo-Fetch!",
            now,
        ),
    )
    conn.commit()


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    """Convert a sqlite3.Row to a plain dictionary."""
    return dict(row) if row is not None else None
