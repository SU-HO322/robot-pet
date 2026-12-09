"""Server-side Google Gemini AI chat integration."""

from __future__ import annotations

import logging
from typing import Any

from google import genai
from google.genai import types

from pet_engine import build_fallback_reply, build_gemini_system_prompt

from .config import GEMINI_API_KEY, GEMINI_MODEL

logger = logging.getLogger(__name__)


def _is_gemini_configured() -> bool:
    return bool(GEMINI_API_KEY) and GEMINI_API_KEY != "your_gemini_api_key_here"


def generate_pet_reply(
    pet: dict[str, Any],
    owner_username: str,
    user_message: str,
    recent_care_logs: list[dict[str, Any]],
    recent_chat: list[dict[str, Any]],
) -> tuple[str, bool]:
    """
    Generate an in-character pet reply via Gemini API.
    Returns (reply_text, used_gemini_bool).
    """
    if not _is_gemini_configured():
        return build_fallback_reply(pet, user_message), False

    system_prompt = build_gemini_system_prompt(
        pet=pet,
        owner_username=owner_username,
        recent_care_logs=recent_care_logs,
    )

    history_lines = []
    for item in recent_chat[-6:]:
        speaker = owner_username if item["sender"] == "user" else pet["name"]
        history_lines.append(f"{speaker}: {item['message']}")
    history_block = "\n".join(history_lines)

    prompt_text = (
        f"Recent conversation:\n{history_block}\n\n"
        f"{owner_username}: {user_message}\n"
        f"{pet['name']}:"
    )

    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt_text,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                temperature=0.8,
                max_output_tokens=220,
            ),
        )
        text = (response.text or "").strip()
        if not text:
            return build_fallback_reply(pet, user_message), False
        return text, True
    except Exception as exc:
        logger.warning("Gemini API call failed, using fallback: %s", type(exc).__name__)
        return build_fallback_reply(pet, user_message), False
