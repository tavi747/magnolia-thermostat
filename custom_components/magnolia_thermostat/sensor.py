"""Sensors that show the heating circuit's measurements on the thermostat's device."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import (
    ATTR_UNIT_OF_MEASUREMENT,
    STATE_UNAVAILABLE,
    STATE_UNKNOWN,
    EntityCategory,
    Platform,
    UnitOfTemperature,
)
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.event import async_track_state_change_event

from .const import (
    ATTR_SOURCE_ENTITY,
    CONF_TOTALS,
    DOMAIN,
    TOTAL_SENSOR_KEYS,
)
from .data import MagnoliaThermostatConfigEntry, remove_stale_entity
from .devices import in_use
from .ifeel_entity import IFeelEntity


@dataclass(frozen=True, kw_only=True)
class MeasurementDescription(SensorEntityDescription):
    """Describes a sensor that shows one optional measurement input."""

    option: str


def _measurements(
    prefix: str, option_prefix: str, voltage: bool = True
) -> tuple[MeasurementDescription, ...]:
    """The power, current, (voltage) and energy sensors of one circuit."""
    descriptions = [
        MeasurementDescription(
            key=f"{prefix}power",
            translation_key=f"{prefix}power",
            option=f"{option_prefix}power_entity",
            device_class=SensorDeviceClass.POWER,
            state_class=SensorStateClass.MEASUREMENT,
        ),
        MeasurementDescription(
            key=f"{prefix}current",
            translation_key=f"{prefix}current",
            option=f"{option_prefix}current_entity",
            device_class=SensorDeviceClass.CURRENT,
            state_class=SensorStateClass.MEASUREMENT,
        ),
    ]
    if voltage:
        descriptions.append(
            MeasurementDescription(
                key=f"{prefix}voltage",
                translation_key=f"{prefix}voltage",
                option=f"{option_prefix}voltage_entity",
                device_class=SensorDeviceClass.VOLTAGE,
                state_class=SensorStateClass.MEASUREMENT,
            )
        )
    # No state class on the energy sensors: the source already records the
    # long-term statistics, so a copy would show up twice in the Energy dashboard.
    descriptions += [
        MeasurementDescription(
            key=f"{prefix}energy_month",
            translation_key=f"{prefix}energy_month",
            option=f"{option_prefix}energy_month_entity",
            device_class=SensorDeviceClass.ENERGY,
        ),
        MeasurementDescription(
            key=f"{prefix}energy_today",
            translation_key=f"{prefix}energy_today",
            option=f"{option_prefix}energy_today_entity",
            device_class=SensorDeviceClass.ENERGY,
        ),
    ]
    return tuple(descriptions)


# Underfloor heating (unprefixed, as before), A/C, and the room's totals.
MEASUREMENTS: tuple[MeasurementDescription, ...] = (
    *_measurements("", ""),
    *_measurements("ac_", "ac_"),
    *_measurements("total_", "total_", voltage=False),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: MagnoliaThermostatConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Add a sensor for each measurement input that is configured and whose device is in use."""
    totals = bool(entry.options.get(CONF_TOTALS))
    configured = [
        d
        for d in MEASUREMENTS
        if in_use(entry.options, d.option) and (totals or d.option not in TOTAL_SENSOR_KEYS)
    ]

    # Remove the sensors of inputs that were cleared, so they don't linger
    # on the device as "unavailable".
    ent_reg = er.async_get(hass)
    for description in MEASUREMENTS:
        if description in configured:
            continue
        unique_id = f"{entry.entry_id}_{description.key}"
        if entity_id := ent_reg.async_get_entity_id(Platform.SENSOR, DOMAIN, unique_id):
            ent_reg.async_remove(entity_id)

    async_add_entities(MeasurementSensor(entry, d) for d in configured)

    if entry.runtime_data.ifeel is not None:
        async_add_entities(
            [IFeelTemperatureSensor(entry, "ifeel_temperature"), IFeelLastSentSensor(entry, "ifeel_last_sent")]
        )
    else:
        for key in ("ifeel_temperature", "ifeel_last_sent"):
            remove_stale_entity(hass, Platform.SENSOR, entry.entry_id, key)


class MeasurementSensor(SensorEntity):
    """Shows the value of one measurement input on the thermostat's device."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    entity_description: MeasurementDescription

    def __init__(
        self, entry: MagnoliaThermostatConfigEntry, description: MeasurementDescription
    ) -> None:
        self.entity_description = description
        self._source: str = entry.options[description.option]
        self._attr_unique_id = f"{entry.entry_id}_{description.key}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})

    async def async_added_to_hass(self) -> None:
        """Follow the source entity."""
        await super().async_added_to_hass()
        # Start with the unit the source is registered with, in case it is
        # unavailable right now and its state carries no unit.
        if (reg := er.async_get(self.hass).async_get(self._source)) is not None:
            self._attr_native_unit_of_measurement = reg.unit_of_measurement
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
            self._attr_native_value = None
            return
        self._attr_available = True
        # Keep the source's unit (W or kW, Wh or kWh, ...) so values are not rescaled.
        if unit := state.attributes.get(ATTR_UNIT_OF_MEASUREMENT):
            self._attr_native_unit_of_measurement = unit
        try:
            self._attr_native_value = float(state.state)
        except ValueError:
            self._attr_available = False
            self._attr_native_value = None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Name the entity this sensor shows."""
        return {ATTR_SOURCE_ENTITY: self._source}


class IFeelTemperatureSensor(IFeelEntity, SensorEntity):
    """The temperature the A/C is told. Unknown while it isn't told one."""

    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    @property
    def available(self) -> bool:
        """Available while the IR emitter is."""
        return self._sender.available

    @property
    def native_value(self) -> float | None:
        """Return the temperature being reported."""
        return self._sender.reported

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        """Return the settings that go with the temperature, or why it isn't sent now."""
        if self._sender.climate_entity is None:
            return None
        settings, reason = self._sender.settings()
        sent = None if settings is None else {"mode": settings.mode, "set": settings.set, "fan": settings.fan}
        return {"sent_with": sent, "not_sent_because": reason}


class IFeelLastSentSensor(IFeelEntity, SensorEntity):
    """When the IR emitter last accepted a report. It can't tell whether the A/C received it."""

    _attr_device_class = SensorDeviceClass.TIMESTAMP
    _attr_entity_category = EntityCategory.DIAGNOSTIC

    @property
    def native_value(self) -> datetime | None:
        """Return the time of the last report."""
        return self._sender.last_sent
