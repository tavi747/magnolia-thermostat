"""Apply schedule button: return a thermostat to the period that is active now."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .away import async_set_away
from .const import AWAY_SOURCE_MANUAL, DOMAIN, signal_settings, signal_state
from .data import MagnoliaThermostatConfigEntry


async def async_setup_entry(
    hass: HomeAssistant,
    entry: MagnoliaThermostatConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the Apply schedule button for a thermostat."""
    async_add_entities([ApplyScheduleButton(entry)])


class ApplyScheduleButton(ButtonEntity):
    """Turn Override and Away off and apply the current period as if it had just started.

    The thermostat takes the period's target and mode, and the A/C gets the
    period's mode, setpoint and fan (an A/C set by hand is taken over), or is
    switched off when the room needs nothing.
    """

    _attr_has_entity_name = True
    _attr_translation_key = "apply_schedule"

    def __init__(self, entry: MagnoliaThermostatConfigEntry) -> None:
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_apply_schedule"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})

    async def async_press(self) -> None:
        # Back on schedule: the room is no longer away either.
        async_set_away(self.hass, self._entry, False, AWAY_SOURCE_MANUAL)
        runtime = self._entry.runtime_data
        runtime.override = False
        runtime.apply_period = True
        # The Override switch follows; the thermostat re-evaluates at once.
        async_dispatcher_send(self.hass, signal_state(self._entry.entry_id))
        async_dispatcher_send(self.hass, signal_settings(self._entry.entry_id))
