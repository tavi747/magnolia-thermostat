"""Which of a room's devices are in use: checked under Devices.

An unchecked device keeps its inputs saved, but its entities are left off the
thermostat's device, and the panel and the dashboard card hide it.
"""

from __future__ import annotations

from typing import Any

from .const import (
    CONF_AC,
    CONF_AC_COOL_ENABLED,
    CONF_AC_HEAT_ENABLED,
    CONF_AC_LIGHT,
    CONF_FLOOR_ENABLED,
    CONF_HEATER,
    CONF_IFEEL,
    CONF_IFEEL_CONFIRM,
    CONF_IFEEL_CONFIRM_MODE,
    CONF_IFEEL_EMITTER,
    CONF_IFEEL_INTERVAL,
    CONF_IFEEL_REMOTE,
    CONF_THERMOSTAT_REQUEST,
)

_MEASURES = ("power_entity", "current_entity", "voltage_entity", "energy_today_entity", "energy_month_entity")
# The inputs of the underfloor heating and of the A/C: their entities exist on the
# device only while that device is checked under Devices.
FLOOR_OPTIONS: frozenset[str] = frozenset((CONF_HEATER, CONF_THERMOSTAT_REQUEST, *_MEASURES))
AC_OPTIONS: frozenset[str] = frozenset((CONF_AC, CONF_AC_LIGHT, *(f"ac_{m}" for m in _MEASURES)))


def floor_on(options: dict[str, Any]) -> bool:
    """Underfloor heating is checked under Devices."""
    return options.get(CONF_FLOOR_ENABLED, True) is not False


def ac_on(options: dict[str, Any]) -> bool:
    """A/C heating or A/C cooling is checked under Devices."""
    return (
        options.get(CONF_AC_HEAT_ENABLED, True) is not False
        or options.get(CONF_AC_COOL_ENABLED, True) is not False
    )


def in_use(options: dict[str, Any], key: str) -> bool:
    """Input option `key` is set and its device (underfloor heating, A/C) is checked.

    Unchecked, the input stays saved but its entities are left off the device.
    """
    if not options.get(key):
        return False
    if key in FLOOR_OPTIONS:
        return floor_on(options)
    if key in AC_OPTIONS:
        return ac_on(options)
    return True


def device_flags(options: dict[str, Any]) -> dict[str, bool]:
    """Whether the underfloor heating and the A/C are in use: a change adds or removes entities."""
    return {"floor_on": floor_on(options), "ac_on": ac_on(options)}


def confirmation_mode(options: dict[str, Any]) -> str:
    """Infer the mode for old entries that have no explicit selection yet."""
    if CONF_IFEEL_CONFIRM_MODE in options:
        return options[CONF_IFEEL_CONFIRM_MODE]
    confirm = options.get(CONF_IFEEL_CONFIRM)
    if not confirm:
        return "disabled"
    return "auto" if confirm == options.get(CONF_AC) else "custom"


def normalize_confirmation(options: dict[str, Any]) -> dict[str, Any]:
    """Store an explicit mode, keeping an entity only for a custom override."""
    result = dict(options)
    mode = result[CONF_IFEEL_CONFIRM_MODE] = confirmation_mode(result)
    if mode != "custom":
        result.pop(CONF_IFEEL_CONFIRM, None)
    return result


def confirmation_entity(options: dict[str, Any]) -> str | None:
    """Resolve the current A/C in automatic mode, never a saved duplicate."""
    mode = confirmation_mode(options)
    if mode == "auto":
        return options.get(CONF_AC)
    if mode == "custom":
        return options.get(CONF_IFEEL_CONFIRM)
    return None


def ifeel_config(options: dict[str, Any]) -> dict[str, Any] | None:
    """How iFeel reaches the room's A/C; None while it is off, or not set up."""
    if not options.get(CONF_IFEEL) or not in_use(options, CONF_AC):
        return None
    if not options.get(CONF_IFEEL_REMOTE) or not options.get(CONF_IFEEL_EMITTER):
        return None
    keys = (CONF_AC, CONF_IFEEL_REMOTE, CONF_IFEEL_EMITTER, CONF_IFEEL_CONFIRM, CONF_IFEEL_INTERVAL)
    return {**{key: options.get(key) for key in keys}, CONF_IFEEL_CONFIRM: confirmation_entity(options)}
