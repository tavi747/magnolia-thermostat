"""Read an A/C's settings from its climate entity, in the words of a remote's command.

Some remotes send the room temperature only together with the mode, set temperature
and fan speed. To report one, the settings that go with it must be the A/C's own.
"""

from __future__ import annotations

from collections.abc import Sequence
import re

from homeassistant.const import STATE_OFF, STATE_UNAVAILABLE, STATE_UNKNOWN, UnitOfTemperature
from homeassistant.core import HomeAssistant
from homeassistant.util.unit_conversion import TemperatureConverter

from .protocol.command import Command, State
from .protocol.fields import round_half_up

_MODES = {"heat": "heat", "cool": "cool", "dry": "dry", "fan_only": "fan", "auto": "auto", "heat_cool": "auto"}
_FANS = {
    "auto": ("auto", "automatic"),
    "quiet": ("quiet", "silent", "silence", "mute", "night", "sleep"),
    "low": ("low", "min", "minimum", "lowest"),
    "medium_low": ("medium_low", "mid_low", "low_medium", "low_mid", "mediumlow", "midlow"),
    "medium": ("medium", "mid", "middle", "med"),
    "medium_high": ("medium_high", "mid_high", "high_medium", "high_mid", "mediumhigh", "midhigh"),
    "high": ("high", "max", "maximum", "highest"),
    "turbo": ("turbo", "boost", "powerful", "strong"),
}
_BY_NAME = {name: fan for fan, names in _FANS.items() for name in names}
# Speeds that only have numbers, slowest first.
_NUMBERED = {
    3: ("low", "medium", "high"),
    5: ("low", "medium_low", "medium", "medium_high", "high"),
    6: ("quiet", "low", "medium_low", "medium", "medium_high", "high"),
}
# The fan and dry modes may have no set temperature. The command still has a place for one.
_NO_SET = 24


class NotNow(Exception):
    """The settings can't be sent now. Says why."""


def fan_speed(name: str, names: Sequence[str]) -> str | None:
    """Return a climate entity's fan mode as a remote's fan speed, or None when it isn't clear."""
    plain = re.sub(r"^\d+\s*-\s*", "", name.strip().lower())  # "2 - Medium"
    if (known := _BY_NAME.get(re.sub(r"[\s-]+", "_", plain))) is not None:
        return known
    numbers = sorted({int(n) for n in names if n.strip().isdigit()} - {0})
    if plain.isdigit() and int(plain) in numbers and (speeds := _NUMBERED.get(len(numbers))):
        return speeds[numbers.index(int(plain))]
    return None


def read_settings(hass: HomeAssistant, entity_id: str, command: Command) -> State:
    """Return the settings of an A/C that is on. Raise NotNow when they can't be sent."""
    state = hass.states.get(entity_id)
    if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
        raise NotNow(f"{entity_id} is not available")
    if state.state == STATE_OFF:
        raise NotNow("the A/C is off")  # a full command would turn it on
    mode = _MODES.get(state.state)
    if mode not in command.modes:
        raise NotNow(f"the remote wasn't taught the mode {state.state}")

    name = state.attributes.get("fan_mode")
    if name is None:
        fan: str | None = "auto"
    else:
        fan = fan_speed(str(name), [str(n) for n in state.attributes.get("fan_modes") or ()])
    known = command.fans_in(mode)
    if fan not in known:
        if mode != "dry" or not known:
            raise NotNow(f"the remote wasn't taught the fan speed {name or 'auto'} in this mode")
        fan = known[0]  # dry sets its own

    value = state.attributes.get("temperature")
    if isinstance(value, (int, float)):
        shown = TemperatureConverter.convert(float(value), hass.config.units.temperature_unit, UnitOfTemperature.CELSIUS)
        half = round_half_up(shown * 2) / 2
        set_to = half if half in command.temperatures else float(round_half_up(shown))
    elif mode in ("fan", "dry"):
        set_to = float(min(command.temperatures, key=lambda t: abs(t - _NO_SET)))
    else:
        raise NotNow("the A/C shows no set temperature")
    if set_to not in command.temperatures:
        raise NotNow(f"the remote can't set {set_to:g} °C")
    return State(set_to, True, mode, fan)
