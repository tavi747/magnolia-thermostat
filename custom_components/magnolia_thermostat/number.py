"""Configuration numbers for a thermostat's parameters.

Hysteresis, cooling offset, the radiator valves' offset, and the A/C's restart
delay and minimum run time.
"""

from __future__ import annotations

from dataclasses import dataclass

from homeassistant.components.number import (
    NumberDeviceClass,
    NumberEntity,
    NumberEntityDescription,
    NumberMode,
)
from homeassistant.const import EntityCategory, Platform, UnitOfTemperature, UnitOfTime
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import (
    CONF_AC,
    CONF_AC_MIN_RUN,
    CONF_AC_RESTART_DELAY,
    CONF_COOL_OFFSET,
    CONF_DEVIATION,
    CONF_TRV_OFFSET,
    CONF_PRESENCE,
    CONF_PRESENCE_DELAY,
    CONF_PRESENCE_RETURN_DELAY,
    CONF_PRESENCE_SETBACK,
    CONF_TRVS,
    CONF_WINDOW_GRACE,
    DEFAULT_TRV_OFFSET,
    DEFAULT_PRESENCE_DELAY,
    DEFAULT_PRESENCE_RETURN_DELAY,
    DEFAULT_PRESENCE_SETBACK,
    MAX_PRESENCE_DELAY,
    MAX_PRESENCE_RETURN_DELAY,
    MAX_PRESENCE_SETBACK,
    MIN_PRESENCE_DELAY,
    MIN_PRESENCE_RETURN_DELAY,
    MIN_PRESENCE_SETBACK,
    MAX_TRV_OFFSET,
    MIN_TRV_OFFSET,
    DEFAULT_AC_MIN_RUN,
    DEFAULT_AC_RESTART_DELAY,
    DEFAULT_COOL_OFFSET,
    DEFAULT_DEVIATION,
    DEFAULT_WINDOW_GRACE,
    DOMAIN,
    MAX_AC_MIN_RUN,
    MAX_AC_RESTART_DELAY,
    MAX_COOL_OFFSET,
    MAX_DEVIATION,
    MAX_WINDOW_GRACE,
    MIN_AC_MIN_RUN,
    MIN_AC_RESTART_DELAY,
    MIN_COOL_OFFSET,
    MIN_DEVIATION,
    MIN_WINDOW_GRACE,
    signal_settings,
)
from .data import MagnoliaThermostatConfigEntry, remove_stale_entity
from .devices import in_use


@dataclass(frozen=True, kw_only=True)
class ParameterDescription(NumberEntityDescription):
    """Describes a number stored in the entry's options."""

    default: float
    as_int: bool = False
    needs: str | None = None  # an input the parameter is only used with


PARAMETERS: tuple[ParameterDescription, ...] = (
    ParameterDescription(
        key=CONF_DEVIATION,
        translation_key="deviation",
        native_min_value=MIN_DEVIATION,
        native_max_value=MAX_DEVIATION,
        native_step=0.1,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        default=DEFAULT_DEVIATION,
    ),
    ParameterDescription(
        key=CONF_WINDOW_GRACE,
        translation_key="window_grace",
        native_min_value=MIN_WINDOW_GRACE,
        native_max_value=MAX_WINDOW_GRACE,
        native_step=1,
        native_unit_of_measurement=UnitOfTime.SECONDS,
        device_class=NumberDeviceClass.DURATION,
        default=DEFAULT_WINDOW_GRACE,
        as_int=True,
    ),
    ParameterDescription(
        key=CONF_COOL_OFFSET,
        translation_key="cool_offset",
        native_min_value=MIN_COOL_OFFSET,
        native_max_value=MAX_COOL_OFFSET,
        native_step=0.1,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        default=DEFAULT_COOL_OFFSET,
        needs=CONF_AC,
    ),
    ParameterDescription(
        key=CONF_TRV_OFFSET,
        translation_key="trv_offset",
        native_min_value=MIN_TRV_OFFSET,
        native_max_value=MAX_TRV_OFFSET,
        native_step=0.5,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        default=DEFAULT_TRV_OFFSET,
        needs=CONF_TRVS,
    ),
    ParameterDescription(
        key=CONF_PRESENCE_SETBACK,
        translation_key="presence_setback",
        native_min_value=MIN_PRESENCE_SETBACK,
        native_max_value=MAX_PRESENCE_SETBACK,
        native_step=0.5,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        default=DEFAULT_PRESENCE_SETBACK,
        needs=CONF_PRESENCE,
    ),
    ParameterDescription(
        key=CONF_PRESENCE_DELAY,
        translation_key="presence_delay",
        native_min_value=MIN_PRESENCE_DELAY,
        native_max_value=MAX_PRESENCE_DELAY,
        native_step=1,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        device_class=NumberDeviceClass.DURATION,
        default=DEFAULT_PRESENCE_DELAY,
        as_int=True,
        needs=CONF_PRESENCE,
    ),
    ParameterDescription(
        key=CONF_PRESENCE_RETURN_DELAY,
        translation_key="presence_return_delay",
        native_min_value=MIN_PRESENCE_RETURN_DELAY,
        native_max_value=MAX_PRESENCE_RETURN_DELAY,
        native_step=1,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        device_class=NumberDeviceClass.DURATION,
        default=DEFAULT_PRESENCE_RETURN_DELAY,
        as_int=True,
        needs=CONF_PRESENCE,
    ),
    ParameterDescription(
        key=CONF_AC_RESTART_DELAY,
        translation_key="ac_restart_delay",
        native_min_value=MIN_AC_RESTART_DELAY,
        native_max_value=MAX_AC_RESTART_DELAY,
        native_step=1,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        device_class=NumberDeviceClass.DURATION,
        default=DEFAULT_AC_RESTART_DELAY,
        as_int=True,
        needs=CONF_AC,
    ),
    ParameterDescription(
        key=CONF_AC_MIN_RUN,
        translation_key="ac_min_run",
        native_min_value=MIN_AC_MIN_RUN,
        native_max_value=MAX_AC_MIN_RUN,
        native_step=1,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        device_class=NumberDeviceClass.DURATION,
        default=DEFAULT_AC_MIN_RUN,
        as_int=True,
        needs=CONF_AC,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: MagnoliaThermostatConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the parameter numbers for a thermostat."""
    entities = []
    for description in PARAMETERS:
        if description.needs is None or in_use(entry.options, description.needs):
            entities.append(ParameterNumber(entry, description))
        else:
            remove_stale_entity(hass, Platform.NUMBER, entry.entry_id, description.key)
    async_add_entities(entities)


class ParameterNumber(NumberEntity):
    """A thermostat parameter; changing it applies immediately, without a reload."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_entity_category = EntityCategory.CONFIG
    _attr_mode = NumberMode.BOX

    entity_description: ParameterDescription

    def __init__(
        self, entry: MagnoliaThermostatConfigEntry, description: ParameterDescription
    ) -> None:
        self._entry = entry
        self.entity_description = description
        self._attr_unique_id = f"{entry.entry_id}_{description.key}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})

    async def async_added_to_hass(self) -> None:
        """Follow changes made elsewhere (panel, options dialog)."""
        await super().async_added_to_hass()
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass,
                signal_settings(self._entry.entry_id),
                self.async_write_ha_state,
            )
        )

    @property
    def native_value(self) -> float:
        """Return the value stored in the entry's options."""
        description = self.entity_description
        return self._entry.options.get(description.key, description.default)

    async def async_set_native_value(self, value: float) -> None:
        """Store the new value; the thermostat picks it up immediately."""
        if self.entity_description.as_int:
            value = int(round(value))
        self.hass.config_entries.async_update_entry(
            self._entry,
            options={**self._entry.options, self.entity_description.key: value},
        )
