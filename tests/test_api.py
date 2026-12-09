"""Integration tests for FastAPI endpoints, auth, demo account, and persistence."""

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_tomogptchi.db"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    monkeypatch.setenv("GEMINI_API_KEY", "")

    # Reload config & database modules to pick up temp DB path
    import importlib
    import backend.config as cfg
    import backend.database as db
    import backend.app as app_mod

    importlib.reload(cfg)
    importlib.reload(db)
    importlib.reload(app_mod)

    with TestClient(app_mod.app) as c:
        yield c


def test_health_and_demo_login_and_care_and_chat(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    # Demo login
    login_res = client.post(
        "/api/auth/login",
        json={"username": "demo", "password": "robofiesta2026"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Fetch pet
    pet_res = client.get("/api/pet", headers=headers)
    assert pet_res.status_code == 200
    initial_hunger = pet_res.json()["pet"]["hunger"]

    # Feed pet
    care_res = client.post("/api/pet/care", json={"action": "feed"}, headers=headers)
    assert care_res.status_code == 200
    assert care_res.json()["pet"]["hunger"] > initial_hunger

    # Chat with pet (fallback mode without GEMINI_API_KEY)
    chat_res = client.post("/api/chat", json={"message": "How are you?"}, headers=headers)
    assert chat_res.status_code == 200
    assert "reply" in chat_res.json()
    assert len(chat_res.json()["chat_history"]) >= 2


def test_signup_creates_new_user_and_pet(client: TestClient):
    res = client.post(
        "/api/auth/signup",
        json={"username": "alice_bot", "password": "password123", "pet_name": "SPARK-9"},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["user"]["username"] == "alice_bot"
    assert data["pet"]["name"] == "SPARK-9"
