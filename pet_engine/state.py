"""Real-time stat decay, care actions, and expression derivation."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

# Decay rates per hour of real elapsed time (works while logged out).
DECAY_RATES_PER_HOUR = {
    "hunger": 6.0,   # ~16.6 hours from 100 -> 0
    "energy": 5.0,   # ~20.0 hours from 100 -> 0
    "mood": 7.5,     # ~13.3 hours from 100 -> 0
}

CARE_EFFECTS: dict[str, dict[str, float]] = {
    "feed": {"hunger": 28.0, "energy": -3.0, "mood": 6.0},
    "charge": {"hunger": -4.0, "energy": 32.0, "mood": 5.0},
    "play": {"hunger": -10.0, "energy": -14.0, "mood": 30.0},
}

CARE_LABELS: dict[str, str] = {
    "feed": "Thermal Byte-Berry",
    "charge": "Solar-Dock Charge",
    "play": "Holo-Fetch Play",
}


def clamp_stat(value: float) -> float:
    """Clamp a stat to [0.0, 100.0] rounded to 2 decimal places."""
    return round(max(0.0, min(100.0, float(value))), 2)


def parse_utc_timestamp(ts: str | datetime) -> datetime:
    """Parse an ISO-8601 timestamp string or datetime into a UTC-aware datetime."""
    if isinstance(ts, datetime):
        dt = ts
    else:
        dt = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def utc_now_iso(now: datetime | None = None) -> str:
    """Return current UTC time as an ISO-8601 string."""
    dt = parse_utc_timestamp(now) if now is not None else datetime.now(timezone.utc)
    return dt.isoformat()


def calculate_decayed_stats(
    pet: dict[str, Any],
    now: datetime | None = None,
) -> dict[str, Any]:
    """
    Calculate decayed Hunger, Energy, and Mood based on real elapsed time
    since `pet['last_updated']`. Pure function returning a new state dict.
    """
    current_dt = parse_utc_timestamp(now) if now is not None else datetime.now(timezone.utc)
    last_dt = parse_utc_timestamp(pet["last_updated"])
    elapsed_seconds = max(0.0, (current_dt - last_dt).total_seconds())
    elapsed_hours = elapsed_seconds / 3600.0

    hunger = clamp_stat(pet["hunger"] - DECAY_RATES_PER_HOUR["hunger"] * elapsed_hours)
    energy = clamp_stat(pet["energy"] - DECAY_RATES_PER_HOUR["energy"] * elapsed_hours)
    mood = clamp_stat(pet["mood"] - DECAY_RATES_PER_HOUR["mood"] * elapsed_hours)

    updated = dict(pet)
    updated["hunger"] = hunger
    updated["energy"] = energy
    updated["mood"] = mood
    updated["last_updated"] = current_dt.isoformat()
    updated["elapsed_seconds"] = round(elapsed_seconds, 2)
    updated["expression"] = derive_expression(updated)
    return updated


def apply_care_action(
    pet: dict[str, Any],
    action: str,
    now: datetime | None = None,
) -> dict[str, Any]:
    """
    First apply real-time decay up to `now`, then apply a care action
    ('feed', 'charge', or 'play'). Raises ValueError for unknown actions.
    """
    action_key = action.strip().lower()
    if action_key not in CARE_EFFECTS:
        raise ValueError(f"Unsupported care action: {action!r}. Must be one of {list(CARE_EFFECTS)}.")

    current_dt = parse_utc_timestamp(now) if now is not None else datetime.now(timezone.utc)
    decayed = calculate_decayed_stats(pet, now=current_dt)
    deltas = CARE_EFFECTS[action_key]

    decayed["hunger"] = clamp_stat(decayed["hunger"] + deltas["hunger"])
    decayed["energy"] = clamp_stat(decayed["energy"] + deltas["energy"])
    decayed["mood"] = clamp_stat(decayed["mood"] + deltas["mood"])
    decayed["last_updated"] = current_dt.isoformat()
    decayed["last_care_action"] = action_key
    decayed["last_care_at"] = current_dt.isoformat()
    decayed["expression"] = derive_expression(decayed)
    return decayed


def derive_expression(pet: dict[str, Any]) -> str:
    """
    Derive the robot pet's visual expression & emotional state from its stats.
    Returns one of: 'critical', 'hungry', 'sleepy', 'sad', 'ecstatic', 'happy', 'neutral'.
    """
    hunger = float(pet["hunger"])
    energy = float(pet["energy"])
    mood = float(pet["mood"])

    if energy <= 15 or (hunger <= 15 and mood <= 15):
        return "critical"
    if hunger <= 30:
        return "hungry"
    if energy <= 30:
        return "sleepy"
    if mood <= 30:
        return "sad"
    if hunger >= 80 and energy >= 80 and mood >= 80:
        return "ecstatic"
    if (hunger + energy + mood) / 3.0 >= 60:
        return "happy"
    return "neutral"
