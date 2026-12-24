"""A thermostat's switches.

Override lets it be controlled by hand instead of by its schedule. Away tells
it that nobody is in the room, so it uses its away temperature. The device
switches turn the use of the underfloor relay, A/C heating, A/C cooling and
the radiator valves on or off; they are stored in the entry's options and apply at once.
"""

from __future__ import annotations

from typing import Any

from homeassistant.components.switch import SwitchEntity
from homeassistant.const import EntityCategory, Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect,
    async_dispatcher_send,
)
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import (
    CONF_AC,
    CONF_AC_COOL_ENABLED,
    CONF_AC_HEAT_ENABLED,
    CONF_FLOOR_ENABLED,
    CONF_HEATER,
    CONF_TRV_ENABLED,
    CONF_TRVS,
    AWAY_SOURCE_MANUAL,
    DOMAIN,
    signal_settings,
    signal_state,
)
from .away import async_set_away
from .data import MagnoliaThermostatConfigEntry, remove_stale_entity

# Device switch -> the input it needs.
DEVICE_SWITCHES: dict[str, str] = {
    CONF_FLOOR_ENABLED: CONF_HEATER,
    CONF_AC_HEAT_ENABLED: CONF_AC,
    CONF_AC_COOL_ENABLED: CONF_AC,
    CONF_TRV_ENABLED: CONF_TRVS,
}


async def async_setup_entry(
    hass: HomeAssistant,
    entry: MagnoliaThermostatConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the Override and Away switches, and a switch for each device the thermostat has."""
    entities: list[SwitchEntity] = [OverrideSwitch(entry), AwaySwitch(entry)]
    for key, needs in DEVICE_SWITCHES.items():
        if entry.options.get(needs):
            entities.append(DeviceSwitch(entry, key))
        else:
            remove_stale_entity(hass, Platform.SWITCH, entry.entry_id, key)
    async_add_entities(entities)


class OverrideSwitch(SwitchEntity):
    """On: the thermostat is controlled by hand, whatever Away and room presence say. Off: it follows its schedule."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_translation_key = "override"

    def __init__(self, entry: MagnoliaThermostatConfigEntry) -> None:
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_override"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})

    async def async_added_to_hass(self) -> None:
        """Follow the climate entity, which restores the value after a restart."""
        await super().async_added_to_hass()
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, signal_state(self._entry.entry_id), self.async_write_ha_state
            )
        )

    @property
    def is_on(self) -> bool:
        return self._entry.runtime_data.override

    async def async_turn_on(self, **kwargs: Any) -> None:
        await self._async_set(True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        await self._async_set(False)

    async def _async_set(self, value: bool) -> None:
        runtime = self._entry.runtime_data
        if runtime.override and not value and runtime.away:
            runtime.apply_period = True  # Away, on meanwhile, takes effect now
        runtime.override = value
        self.async_write_ha_state()
        # The thermostat re-evaluates: back on schedule at once when turned off.
        async_dispatcher_send(self.hass, signal_settings(self._entry.entry_id))


class DeviceSwitch(SwitchEntity):
    """On: the thermostat may use this device (underfloor relay, A/C heating or cooling, radiator valves)."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, entry: MagnoliaThermostatConfigEntry, key: str) -> None:
        self._entry = entry
        self._key = key
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})

    async def async_added_to_hass(self) -> None:
        """Follow changes made elsewhere (panel, options dialog)."""
        await super().async_added_to_hass()
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, signal_settings(self._entry.entry_id), self.async_write_ha_state
            )
        )

    @property
    def is_on(self) -> bool:
        return self._entry.options.get(self._key, True) is not False

    async def async_turn_on(self, **kwargs: Any) -> None:
        self._set(True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        self._set(False)

    def _set(self, value: bool) -> None:
        # The update listener applies it without a reload (it isn't an input entity).
        self.hass.config_entries.async_update_entry(
            self._entry, options={**self._entry.options, self._key: value}
        )


class AwaySwitch(SwitchEntity):
    """On: nobody is in the room, and the thermostat uses the Away temperature.

    Off: it follows its schedule again. While Override is on, it changes
    nothing until Override is turned off. Automations can drive it, for example
    from the occupant's person entity. Who set it last and when are kept on the
    climate entity (away_source, away_since), which restores them.
    """

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_translation_key = "away"

    def __init__(self, entry: MagnoliaThermostatConfigEntry) -> None:
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_away"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})

    async def async_added_to_hass(self) -> None:
        """Follow the climate entity, which restores the value after a restart."""
        await super().async_added_to_hass()
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, signal_state(self._entry.entry_id), self.async_write_ha_state
            )
        )

    @property
    def is_on(self) -> bool:
        return self._entry.runtime_data.away

    async def async_turn_on(self, **kwargs: Any) -> None:
        async_set_away(self.hass, self._entry, True, AWAY_SOURCE_MANUAL)

    async def async_turn_off(self, **kwargs: Any) -> None:
        async_set_away(self.hass, self._entry, False, AWAY_SOURCE_MANUAL)
