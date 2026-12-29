"""Helpers for driving radiator valves (TRVs): what each valve should be told.

Kept free of Home Assistant imports so the logic is easy to test.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

from .ac import ac_setpoint, as_number

# A valve that can't be turned off is set to its lowest setpoint instead, or to
# this (°C) when it doesn't report one.
TRV_FLOOR_TEMP = 5.0


def trv_command(
    heat: bool,
    setpoint: float,
    attributes: dict[str, Any],
    floor: float = TRV_FLOOR_TEMP,
    default_step: float = 0.5,
) -> tuple[str, float | None]:
    """Return (hvac mode, setpoint) for a valve, or (mode, None) to send no setpoint.

    While the room may heat, the valve heats to the setpoint (rounded to its
    step, within its range). Otherwise it is turned off, or, when it has no
    Off mode, kept at its lowest setpoint so it stays closed. `setpoint` and
    `floor` are in the unit the attributes are in: the one of the unit system.
    """
    modes = _modes(attributes.get("hvac_modes"))
    heat_mode = _heat_mode(modes)
    if heat:
        return heat_mode, ac_setpoint(setpoint, attributes, default_step)
    if not modes or "off" in modes:
        return "off", None
    low = as_number(attributes.get("min_temp"))
    return heat_mode, ac_setpoint(low if low is not None else floor, attributes, default_step)


def _modes(value: Any) -> list[str]:
    if not isinstance(value, Sequence) or isinstance(value, str):
        return []
    return [mode for mode in value if isinstance(mode, str)]


def _heat_mode(modes: list[str]) -> str:
    """Heat, or the closest mode a valve has: some offer only Auto (with their own schedule)."""
    if not modes or "heat" in modes:
        return "heat"
    for mode in ("heat_cool", "auto"):
        if mode in modes:
            return mode
    return "heat"
