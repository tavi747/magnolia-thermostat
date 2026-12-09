"""A/C control select: how the thermostat drives the room's A/C."""

from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.const import EntityCategory, Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import AC_CONTROL_SETPOINT, AC_CONTROLS, CONF_AC, CONF_AC_CONTROL, DOMAIN, signal_settings
from .data import MagnoliaThermostatConfigEntry, remove_stale_entity
from .devices import in_use


async def async_setup_entry(
    hass: HomeAssistant,
    entry: MagnoliaThermostatConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Add the A/C control select when the thermostat has an A/C."""
    if in_use(entry.options, CONF_AC):
        async_add_entities([AcControlSelect(entry)])
    else:
        remove_stale_entity(hass, Platform.SELECT, entry.entry_id, CONF_AC_CONTROL)


class AcControlSelect(SelectEntity):
    """setpoint: the A/C regulates itself. on_off: the room sensor switches it."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_entity_category = EntityCategory.CONFIG
    _attr_translation_key = CONF_AC_CONTROL
    _attr_options = list(AC_CONTROLS)

    def __init__(self, entry: MagnoliaThermostatConfigEntry) -> None:
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_{CONF_AC_CONTROL}"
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
    def current_option(self) -> str:
        value = self._entry.options.get(CONF_AC_CONTROL)
        return value if value in AC_CONTROLS else AC_CONTROL_SETPOINT

    async def async_select_option(self, option: str) -> None:
        # Applied without a reload: it isn't an input entity.
        self.hass.config_entries.async_update_entry(
            self._entry, options={**self._entry.options, CONF_AC_CONTROL: option}
        )
