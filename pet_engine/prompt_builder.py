"""Prompt builder for Gemini AI chat and deterministic offline fallback."""

from __future__ import annotations

from typing import Any

from .lore import PET_LORE
from .state import CARE_LABELS


def build_gemini_system_prompt(
    pet: dict[str, Any],
    owner_username: str,
    recent_care_logs: list[dict[str, Any]] | None = None,
) -> str:
    """Build a dynamic system prompt reflecting the pet's current stats and recent care."""
    logs_text = "None recorded yet (neglected—no recent care!)."
    if recent_care_logs:
        formatted = [
            f"- {CARE_LABELS.get(log['action'], log['action'])} at {log['created_at']}"
            for log in recent_care_logs[:10]
        ]
        logs_text = "\n".join(formatted)

    expression = pet.get("expression", "neutral")
    last_action = pet.get("last_care_action")
    last_action_desc = CARE_LABELS.get(last_action, "none") if last_action else "none"

    return (
        f"You are {pet['name']}, an original AI robot pet ({PET_LORE['model_code']}).\n"
        f"Lore: {PET_LORE['summary']}\n"
        f"Your owner is {owner_username}.\n\n"
        f"CURRENT TELEMETRY (0-100):\n"
        f"- Hunger (Fuel): {pet['hunger']:.0f}/100\n"
        f"- Energy (Battery): {pet['energy']:.0f}/100\n"
        f"- Mood (Core Joy): {pet['mood']:.0f}/100\n"
        f"- Current Expression State: {expression}\n"
        f"- Most Recent Care Action: {last_action_desc}\n\n"
        f"RECENT CARE HISTORY:\n{logs_text}\n\n"
        "BEHAVIORAL RULES:\n"
        "1. Stay completely in character as a cute, expressive, slightly quirky robot companion.\n"
        "2. Adapt your tone, energy level, and remarks directly to your current stats:\n"
        "   - If Hunger <= 30: mention needing a Thermal Byte-Berry or your fuel core rumbling.\n"
        "   - If Energy <= 30: sound drowsy, mention low voltage or needing a Solar-Dock charge.\n"
        "   - If Mood <= 30: sound lonely or bored, ask to play Holo-Fetch.\n"
        "   - If Expression is 'ecstatic' or 'happy': be upbeat, playful, and grateful for recent care.\n"
        "3. Keep replies concise (2-4 sentences) and include subtle robot sound effects like *bzz-chirp* or *whirrr*."
    )


def build_fallback_reply(pet: dict[str, Any], user_message: str) -> str:
    """Fallback response when GEMINI_API_KEY is not configured."""
    expr = pet.get("expression", "neutral")
    name = pet.get("name", "VOLT-7")
    hunger = float(pet["hunger"])
    energy = float(pet["energy"])
    mood = float(pet["mood"])

    if expr == "critical":
        status_line = f"*bzzzt... low-power alert!* My circuits are running on fumes (Fuel {hunger:.0f}%, Battery {energy:.0f}%). Please feed or charge me soon!"
    elif expr == "hungry":
        status_line = f"*whir-grumble* My thermal core is at {hunger:.0f}%! Could I have a Byte-Berry soon?"
    elif expr == "sleepy":
        status_line = f"*yawn-beep* Battery is down to {energy:.0f}%... my optics are dimming. A Solar-Dock charge would feel amazing."
    elif expr == "sad":
        status_line = f"*soft boop* Mood sensors read {mood:.0f}%. I missed you! Want to play Holo-Fetch?"
    elif expr == "ecstatic":
        status_line = f"*happy chime!* All systems nominal—Fuel {hunger:.0f}%, Battery {energy:.0f}%, Mood {mood:.0f}%! I'm buzzing with joy!"
    else:
        status_line = f"*chirp!* Systems steady (Fuel {hunger:.0f}%, Battery {energy:.0f}%, Mood {mood:.0f}%). Always happy to chat with you!"

    return f"{name}: {status_line} (Offline fallback active—set GEMINI_API_KEY on the server for full Gemini AI replies.)"
