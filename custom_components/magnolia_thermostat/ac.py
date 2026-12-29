"""Helpers for driving an A/C climate entity: fan levels and setpoints.

Kept free of Home Assistant imports so the logic is easy to test.
"""

from __future__ import annotations

from collections.abc import Sequence
import math
from typing import Any

# Names A/C integrations use for each fan level, matched case-insensitively.
_SYNONYMS: dict[str, tuple[str, ...]] = {
    "auto": ("auto", "automatic", "auto_fan", "fan_auto"),
    "quiet": ("quiet", "silent", "silence", "mute", "night", "sleep", "low_quiet"),
    "low": ("low", "min", "minimum", "lowest", "level_1", "level1", "1", "speed_1", "speed1"),
    "medium": ("medium", "mid", "middle", "med", "moderate"),
    "high": ("high", "max", "maximum", "highest", "strong"),
}
_SPECIAL = {name for level in ("auto", "quiet") for name in _SYNONYMS[level]}


def _norm(name: str) -> str:
    return name.strip().lower().replace(" ", "_").replace("-", "_")


def pick_fan_mode(level: str | None, fan_modes: Sequence[str] | None) -> str | None:
    """Return the A/C fan mode that best matches a fan level, or None to leave the fan.

    An A/C names its fan modes freely ("low", "Low", "1", "silent", ...). A mode
    with a known name for the level wins. Otherwise the speeds (the modes that
    are neither auto nor quiet, in the order the A/C lists them, slowest first)
    give low = the first, medium = the middle one, high = the last; quiet falls
    back to the slowest speed. Auto with no auto mode leaves the fan alone.
    """
    if not level or not fan_modes:
        return None
    modes = [mode for mode in fan_modes if isinstance(mode, str)]
    by_name = {_norm(mode): mode for mode in modes}
    for name in _SYNONYMS.get(level, (level,)):
        if name in by_name:
            return by_name[name]
    speeds = [mode for mode in modes if _norm(mode) not in _SPECIAL]
    if level == "auto" or not speeds:
        return None
    if level in ("low", "quiet"):
        return speeds[0]
    if level == "high":
        return speeds[-1]
    return speeds[(len(speeds) - 1) // 2]  # medium


def ac_setpoint(target: float, attributes: dict[str, Any], default_step: float = 0.5) -> float:
    """Round a target to the A/C's step and keep it within the A/C's range.

    The target is in the unit the A/C's attributes are in: the one of the unit system.
    """
    step = as_number(attributes.get("target_temp_step")) or default_step
    value = round(target / step) * step
    if (low := as_number(attributes.get("min_temp"))) is not None:
        value = max(value, low)
    if (high := as_number(attributes.get("max_temp"))) is not None:
        value = min(value, high)
    return round(value, 2)


def as_number(value: Any) -> float | None:
    """Return a finite number, or None."""
    if isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None
