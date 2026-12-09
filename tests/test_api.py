"""Integration tests for FastAPI endpoints, auth, demo account, and persistence."""

import asyncio
import importlib
from pathlib import Path

import httpx
import pytest


def _load_test_app(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_tomogptchi.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    monkeypatch.setenv("GEMINI_API_KEY", "")

    import backend.config as cfg
    import backend.database as db
    import backend.app as app_mod

    importlib.reload(cfg)
    importlib.reload(db)
    importlib.reload(app_mod)
    db.init_db(db_file)
    return app_mod.app


def test_health_and_demo_login_and_care_and_chat(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    app = _load_test_app(tmp_path, monkeypatch)

    async def scenario():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.get("/api/health")
            assert res.status_code == 200
            assert res.json()["status"] == "ok"

            # Demo login
            login_res = await client.post(
                "/api/auth/login",
                json={"username": "demo", "password": "robofiesta2026"},
            )
            assert login_res.status_code == 200
            token = login_res.json()["token"]
            headers = {"Authorization": f"Bearer {token}"}

            # Fetch pet
            pet_res = await client.get("/api/pet", headers=headers)
            assert pet_res.status_code == 200
            initial_hunger = pet_res.json()["pet"]["hunger"]

            # Feed pet
            care_res = await client.post("/api/pet/care", json={"action": "feed"}, headers=headers)
            assert care_res.status_code == 200
            assert care_res.json()["pet"]["hunger"] > initial_hunger

            # Chat with pet (fallback mode without GEMINI_API_KEY)
            chat_res = await client.post("/api/chat", json={"message": "How are you?"}, headers=headers)
            assert chat_res.status_code == 200
            assert "reply" in chat_res.json()
            assert len(chat_res.json()["chat_history"]) >= 2

    asyncio.run(scenario())


def test_signup_creates_new_user_and_pet(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    app = _load_test_app(tmp_path, monkeypatch)

    async def scenario():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            res = await client.post(
                "/api/auth/signup",
                json={"username": "alice_bot", "password": "password123", "pet_name": "SPARK-9"},
            )
            assert res.status_code == 201
            data = res.json()
            assert data["user"]["username"] == "alice_bot"
            assert data["pet"]["name"] == "SPARK-9"

    asyncio.run(scenario())
