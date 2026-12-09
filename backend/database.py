"""PostgreSQL (Supabase) database connection, schema bootstrap, and demo seeding."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import psycopg
from psycopg.rows import dict_row

from pet_engine import DEFAULT_PET_NAME

from .auth import hash_password
from .config import DATABASE_URL

SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def get_connection(database_url: str | None = None) -> psycopg.Connection[dict[str, Any]]:
    """Open a PostgreSQL connection with dict_row factory."""
    dsn = database_url or DATABASE_URL
    if not dsn:
        raise RuntimeError("DATABASE_URL environment variable is not set.")
    return psycopg.connect(dsn, row_factory=dict_row, connect_timeout=5)


def init_db(database_url: str | None = None) -> None:
    """Apply schema.sql if tables are missing and seed demo accounts."""
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with get_connection(database_url) as conn:
        with conn.cursor() as cur:
            cur.execute(schema_sql)
        conn.commit()
        _seed_demo_user(conn, "demo@tomogptchi.app", "demo_judge", "demo1234", DEFAULT_PET_NAME)
        _seed_demo_user(conn, "demo@robofiesta.local", "demo", "robofiesta2026", DEFAULT_PET_NAME)


def _seed_demo_user(
    conn: psycopg.Connection[dict[str, Any]],
    email: str,
    username: str,
    password: str,
    pet_name: str,
) -> None:
    """Create a demo user and pet if not already present."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT id FROM users WHERE email = %s OR username = %s",
            (email, username),
        )
        if cur.fetchone():
            return

        now = datetime.now(timezone.utc)
        pw_hash = hash_password(password)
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
            INSERT INTO pets (user_id, name, hunger, energy, mood, last_updated, last_care_action, last_care_at, created_at)
            VALUES (%s, %s, 76.0, 72.0, 84.0, %s, 'play', %s, %s)
            RETURNING id
            """,
            (user_id, pet_name, now, now, now),
        )
        pet_id = cur.fetchone()["id"]

        cur.execute(
            """
            INSERT INTO care_log (pet_id, action, hunger_after, energy_after, mood_after, created_at)
            VALUES (%s, 'play', 76.0, 72.0, 84.0, %s)
            """,
            (pet_id, now),
        )
        cur.execute(
            """
            INSERT INTO chat_messages (pet_id, sender, message, created_at)
            VALUES (%s, 'pet', %s, %s)
            """,
            (
                pet_id,
                "*chirp-whir!* Boot sequence complete! I'm VOLT-7—ready for Byte-Berries, Solar-Dock naps, and Holo-Fetch!",
                now,
            ),
        )
    conn.commit()
