"""Base of the entities that show what is sent to the A/C with iFeel."""

from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity

from .const import DOMAIN
from .data import MagnoliaThermostatConfigEntry


class IFeelEntity(Entity):
    """Shows the sender of a thermostat that has one."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, entry: MagnoliaThermostatConfigEntry, key: str) -> None:
        """Set up the entity on the thermostat's device."""
        sender = entry.runtime_data.ifeel
        assert sender is not None
        self._sender = sender
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})

    async def async_added_to_hass(self) -> None:
        """Update whenever something is sent or confirmed."""
        await super().async_added_to_hass()
        self.async_on_remove(self._sender.add_listener(self.async_write_ha_state))
