"""Binary sensors that show a thermostat's inputs and its heat demand."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
    BinarySensorEntityDescription,
)
from homeassistant.const import STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN, EntityCategory, Platform
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.event import async_track_state_change_event

from .const import (
    ATTR_SOURCE_ENTITY,
    CONF_AC,
    CONF_HEATER,
    CONF_MASTER,
    CONF_PRESENCE,
    CONF_THERMOSTAT_REQUEST,
    CONF_WINDOW,
    DOMAIN,
    signal_state,
)
from .data import MagnoliaThermostatConfigEntry, remove_stale_entity
from .devices import in_use
from .ifeel_entity import IFeelEntity


@dataclass(frozen=True, kw_only=True)
class MirrorDescription(BinarySensorEntityDescription):
    """Describes a binary sensor that mirrors one input entity."""

    option: str


MIRRORS: tuple[MirrorDescription, ...] = (
    MirrorDescription(key="master", translation_key="master", option=CONF_MASTER),
    MirrorDescription(
        key="thermostat_request",
        translation_key="thermostat_request",
        option=CONF_THERMOSTAT_REQUEST,
    ),
    MirrorDescription(
        key="window",
        translation_key="window",
        option=CONF_WINDOW,
        device_class=BinarySensorDeviceClass.WINDOW,
    ),
    MirrorDescription(
        key="presence",
        translation_key="presence",
        option=CONF_PRESENCE,
        device_class=BinarySensorDeviceClass.OCCUPANCY,
    ),
    MirrorDescription(
        key="heater",
        translation_key="heater",
        option=CONF_HEATER,
        device_class=BinarySensorDeviceClass.POWER,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: MagnoliaThermostatConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the binary sensors for a thermostat.

    The relay, request and presence inputs are optional: their mirrors exist only when set.
    The cool demand sensor exists only with an A/C. The underfloor heating's and the
    A/C's entities are left out while that device is unchecked under Devices.
    """
    entities: list[BinarySensorEntity] = []
    for description in MIRRORS:
        if in_use(entry.options, description.option):
            entities.append(MirrorBinarySensor(entry, description))
        else:
            remove_stale_entity(hass, Platform.BINARY_SENSOR, entry.entry_id, description.key)
    entities.append(DemandBinarySensor(entry, "heat_demand"))
    if in_use(entry.options, CONF_AC):
        entities.append(DemandBinarySensor(entry, "cool_demand"))
    else:
        remove_stale_entity(hass, Platform.BINARY_SENSOR, entry.entry_id, "cool_demand")
    sender = entry.runtime_data.ifeel
    if sender is not None and sender.confirm_entity:
        entities.append(IFeelConfirmedSensor(entry, "ifeel_confirmed"))
    else:
        remove_stale_entity(hass, Platform.BINARY_SENSOR, entry.entry_id, "ifeel_confirmed")
    async_add_entities(entities)


class _ThermostatBinarySensor(BinarySensorEntity):
    """Base class: attached to the thermostat's device."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, entry: MagnoliaThermostatConfigEntry, key: str) -> None:
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})


class MirrorBinarySensor(_ThermostatBinarySensor):
    """Shows the state of one input entity on the thermostat's device."""

    entity_description: MirrorDescription

    def __init__(
        self, entry: MagnoliaThermostatConfigEntry, description: MirrorDescription
    ) -> None:
        super().__init__(entry, description.key)
        self.entity_description = description
        self._source: str = entry.options[description.option]

    async def async_added_to_hass(self) -> None:
        """Follow the source entity."""
        await super().async_added_to_hass()
        self.async_on_remove(
            async_track_state_change_event(
                self.hass, [self._source], self._async_source_changed
            )
        )
        self._update_from_source()

    @callback
    def _async_source_changed(self, _event: Event[EventStateChangedData]) -> None:
        self._update_from_source()
        self.async_write_ha_state()

    @callback
    def _update_from_source(self) -> None:
        state = self.hass.states.get(self._source)
        if state is None or state.state in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            self._attr_available = False
            self._attr_is_on = None
        else:
            self._attr_available = True
            self._attr_is_on = state.state == STATE_ON

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Name the entity this sensor mirrors."""
        return {ATTR_SOURCE_ENTITY: self._source}


class DemandBinarySensor(_ThermostatBinarySensor):
    """Shows a hysteresis memory: on while the room needs heat (or cooling)."""

    def __init__(self, entry: MagnoliaThermostatConfigEntry, key: str) -> None:
        super().__init__(entry, key)
        self._key = key
        self._attr_translation_key = key

    async def async_added_to_hass(self) -> None:
        """Update whenever the thermostat re-evaluates."""
        await super().async_added_to_hass()
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass, signal_state(self._entry.entry_id), self.async_write_ha_state
            )
        )

    @property
    def is_on(self) -> bool:
        """Return the hysteresis memory."""
        return getattr(self._entry.runtime_data, self._key)


class IFeelConfirmedSensor(IFeelEntity, BinarySensorEntity):
    """On: the A/C shows the temperature it was told. Off: it doesn't. Unknown: nothing to compare, or too early."""

    _attr_entity_category = EntityCategory.DIAGNOSTIC

    @property
    def is_on(self) -> bool | None:
        """Return whether the A/C shows the temperature."""
        return self._sender.confirmed
