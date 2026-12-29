"""Temperature units at the edges: the integration works in °C.

Home Assistant shows a climate entity's temperatures, and takes the one in
climate.set_temperature, in the unit system the user chose. A sensor has a unit
of its own. Everything read is converted to °C here, and everything sent from it.
"""

from __future__ import annotations

from typing import Any

from homeassistant.const import ATTR_UNIT_OF_MEASUREMENT, UnitOfTemperature
from homeassistant.core import HomeAssistant, State
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util.unit_conversion import TemperatureConverter

from .average import reading

_CELSIUS = UnitOfTemperature.CELSIUS


def sensor_celsius(state: State | None) -> float | None:
    """A sensor's temperature in °C, or None without a usable one. No unit counts as °C."""
    if state is None or (value := reading(state.state)) is None:
        return None
    unit = state.attributes.get(ATTR_UNIT_OF_MEASUREMENT) or _CELSIUS
    if unit == _CELSIUS:
        return value
    try:
        return round(TemperatureConverter.convert(value, unit, _CELSIUS), 2)
    except HomeAssistantError:  # not a unit of temperature
        return None


def is_celsius(hass: HomeAssistant) -> bool:
    """Whether climate entities show °C."""
    return hass.config.units.temperature_unit == _CELSIUS


def to_system(hass: HomeAssistant, celsius: float) -> float:
    """A temperature in the unit climate entities are told."""
    if is_celsius(hass):
        return celsius
    return round(TemperatureConverter.convert(celsius, _CELSIUS, hass.config.units.temperature_unit), 2)


def from_system(hass: HomeAssistant, value: Any) -> float | None:
    """A temperature a climate entity shows or was told, in °C, or None when it isn't a number."""
    if (number := reading(value)) is None or is_celsius(hass):
        return number
    return round(TemperatureConverter.convert(number, hass.config.units.temperature_unit, _CELSIUS), 2)
