"""Pet Engine module: isolated state, time-based decay, care actions, and AI prompt builder."""

from .lore import DEFAULT_PET_NAME, PET_LORE
from .state import (
    DECAY_RATES_PER_HOUR,
    apply_care_action,
    calculate_decayed_stats,
    derive_expression,
)
from .prompt_builder import build_fallback_reply, build_gemini_system_prompt

__all__ = [
    "DEFAULT_PET_NAME",
    "PET_LORE",
    "DECAY_RATES_PER_HOUR",
    "apply_care_action",
    "calculate_decayed_stats",
    "derive_expression",
    "build_gemini_system_prompt",
    "build_fallback_reply",
]
