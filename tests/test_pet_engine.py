"""Unit tests for pet_engine decay, care actions, and expression derivation."""

from datetime import datetime, timedelta, timezone

import pytest

from pet_engine import apply_care_action, calculate_decayed_stats, derive_expression


def test_real_time_decay_over_two_hours():
    t0 = datetime(2026, 12, 9, 10, 0, 0, tzinfo=timezone.utc)
    t1 = t0 + timedelta(hours=2)
    pet = {
        "name": "VOLT-7",
        "hunger": 80.0,
        "energy": 70.0,
        "mood": 90.0,
        "last_updated": t0.isoformat(),
    }

    decayed = calculate_decayed_stats(pet, now=t1)
    assert decayed["hunger"] == pytest.approx(68.0)  # -6/hr * 2
    assert decayed["energy"] == pytest.approx(60.0)  # -5/hr * 2
    assert decayed["mood"] == pytest.approx(75.0)    # -7.5/hr * 2
    assert decayed["elapsed_seconds"] == pytest.approx(7200.0)


def test_decay_clamps_to_zero():
    t0 = datetime(2026, 12, 9, 0, 0, 0, tzinfo=timezone.utc)
    t1 = t0 + timedelta(days=5)
    pet = {
        "name": "VOLT-7",
        "hunger": 50.0,
        "energy": 50.0,
        "mood": 50.0,
        "last_updated": t0.isoformat(),
    }
    decayed = calculate_decayed_stats(pet, now=t1)
    assert decayed["hunger"] == 0.0
    assert decayed["energy"] == 0.0
    assert decayed["mood"] == 0.0
    assert decayed["expression"] == "critical"


def test_care_actions_update_stats_and_expression():
    t0 = datetime(2026, 12, 9, 10, 0, 0, tzinfo=timezone.utc)
    pet = {
        "name": "VOLT-7",
        "hunger": 20.0,
        "energy": 70.0,
        "mood": 70.0,
        "last_updated": t0.isoformat(),
    }
    assert derive_expression(pet) == "hungry"

    fed = apply_care_action(pet, "feed", now=t0)
    assert fed["hunger"] == pytest.approx(48.0)
    assert fed["last_care_action"] == "feed"

    charged = apply_care_action(fed, "charge", now=t0)
    assert charged["energy"] == pytest.approx(99.0)

    played = apply_care_action(charged, "play", now=t0)
    assert played["mood"] == pytest.approx(100.0)
    assert played["last_care_action"] == "play"
