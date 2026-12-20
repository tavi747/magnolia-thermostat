"""Config flow for the Magnolia Thermostat integration."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import voluptuous as vol

from homeassistant.components.infrared import DOMAIN as INFRARED_DOMAIN, async_get_emitters
from homeassistant.components.sensor import SensorDeviceClass
from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.const import CONF_NAME, UnitOfTemperature
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er, selector

from .const import (
    AC_CONTROL_ON_OFF,
    AC_CONTROL_SETPOINT,
    AC_CONTROLS,
    CONF_AC,
    CONF_AC_LIGHT,
    CONF_AC_CONTROL,
    CONF_AC_COOL_ENABLED,
    CONF_AC_HEAT_ENABLED,
    CONF_AREA,
    CONF_AC_MIN_RUN,
    CONF_AC_RESTART_DELAY,
    CONF_COOL_OFFSET,
    CONF_IFEEL,
    CONF_IFEEL_COOL,
    CONF_IFEEL_CONFIRM,
    CONF_IFEEL_CONFIRM_MODE,
    IFEEL_CONFIRM_MODES,
    CONF_IFEEL_EMITTER,
    CONF_IFEEL_HEAT,
    CONF_IFEEL_INTERVAL,
    CONF_IFEEL_REMOTE,
    CONF_FLOOR_ENABLED,
    CONF_CURRENT,
    CONF_AC_CURRENT,
    CONF_AC_ENERGY_MONTH,
    CONF_AC_ENERGY_TODAY,
    CONF_AC_POWER,
    CONF_AC_VOLTAGE,
    CONF_TOTAL_CURRENT,
    CONF_TOTAL_ENERGY_MONTH,
    CONF_TOTAL_ENERGY_TODAY,
    CONF_TOTAL_POWER,
    CONF_TOTALS,
    CONF_DEVIATION,
    CONF_ENERGY_MONTH,
    CONF_ENTRY_TYPE,
    CONF_ENERGY_TODAY,
    CONF_HEATER,
    CONF_MASTER,
    CONF_POWER,
    CONF_PRESENCE,
    CONF_SENSOR,
    CONF_THERMOSTAT_REQUEST,
    CONF_TRV_ENABLED,
    CONF_TRV_OFFSET,
    CONF_PRESENCE_DELAY,
    CONF_PRESENCE_RETURN_DELAY,
    CONF_PRESENCE_SETBACK,
    CONF_TRVS,
    CONF_VOLTAGE,
    CONF_WINDOW,
    CONF_WINDOW_GRACE,
    DEFAULT_AC_MIN_RUN,
    DEFAULT_AC_RESTART_DELAY,
    DEFAULT_COOL_OFFSET,
    DEFAULT_DEVIATION,
    DEFAULT_IFEEL_COOL,
    DEFAULT_IFEEL_HEAT,
    DEFAULT_IFEEL_INTERVAL,
    DEFAULT_TRV_OFFSET,
    DEFAULT_PRESENCE_DELAY,
    DEFAULT_PRESENCE_RETURN_DELAY,
    DEFAULT_PRESENCE_SETBACK,
    DEFAULT_WINDOW_GRACE,
    DOMAIN,
    ENTRY_TYPE_HUB,
    HUB_TITLE,
    HUB_UNIQUE_ID,
    IFEEL_FEEDBACKS,
    IFEEL_NUMBERS,
    MAX_AC_MIN_RUN,
    MAX_AC_RESTART_DELAY,
    MAX_COOL_OFFSET,
    MAX_DEVIATION,
    MAX_IFEEL_INTERVAL,
    MAX_TRV_OFFSET,
    MAX_PRESENCE_DELAY,
    MAX_PRESENCE_RETURN_DELAY,
    MAX_PRESENCE_SETBACK,
    MAX_WINDOW_GRACE,
    MIN_AC_MIN_RUN,
    MIN_IFEEL_INTERVAL,
    MIN_AC_RESTART_DELAY,
    MIN_COOL_OFFSET,
    MIN_DEVIATION,
    MIN_TRV_OFFSET,
    MIN_PRESENCE_DELAY,
    MIN_PRESENCE_RETURN_DELAY,
    MIN_PRESENCE_SETBACK,
    MIN_WINDOW_GRACE,
    AWAY_KEYS,
    SCHEDULE_KEYS,
)
from .data import is_hub
from .devices import ac_on, normalize_confirmation
from .ifeel_remotes import usable_remotes

# Optional measurement inputs and the sensor device class each must have.
OPTIONAL_SENSOR_CLASSES: dict[str, SensorDeviceClass] = {
    CONF_POWER: SensorDeviceClass.POWER,
    CONF_CURRENT: SensorDeviceClass.CURRENT,
    CONF_VOLTAGE: SensorDeviceClass.VOLTAGE,
    CONF_ENERGY_MONTH: SensorDeviceClass.ENERGY,
    CONF_ENERGY_TODAY: SensorDeviceClass.ENERGY,
    CONF_AC_POWER: SensorDeviceClass.POWER,
    CONF_AC_CURRENT: SensorDeviceClass.CURRENT,
    CONF_AC_VOLTAGE: SensorDeviceClass.VOLTAGE,
    CONF_AC_ENERGY_MONTH: SensorDeviceClass.ENERGY,
    CONF_AC_ENERGY_TODAY: SensorDeviceClass.ENERGY,
    CONF_TOTAL_POWER: SensorDeviceClass.POWER,
    CONF_TOTAL_CURRENT: SensorDeviceClass.CURRENT,
    CONF_TOTAL_ENERGY_MONTH: SensorDeviceClass.ENERGY,
    CONF_TOTAL_ENERGY_TODAY: SensorDeviceClass.ENERGY,
}
# The totals' fields come after this checkbox.
_TOTALS_FIRST = CONF_TOTAL_POWER


def _sensor_selector(device_class: SensorDeviceClass) -> selector.EntitySelector:
    return selector.EntitySelector(
        selector.EntitySelectorConfig(domain="sensor", device_class=device_class)
    )


def _ifeel_schema(hass: HomeAssistant, saved: Mapping[str, Any]) -> dict[vol.Marker, Any]:
    """The remote and IR emitter for iFeel. A saved one that is gone stays, so the rest can be changed."""
    remotes = {key: profile.name for key, profile in usable_remotes(hass).items()}
    if (remote := saved.get(CONF_IFEEL_REMOTE)) and remote not in remotes:
        remotes[remote] = remote
    emitters = async_get_emitters(hass)
    if (emitter := saved.get(CONF_IFEEL_EMITTER)) and emitter not in emitters:
        emitters = [*emitters, emitter]
    return {
        vol.Required(CONF_IFEEL, default=False): selector.BooleanSelector(),
        vol.Optional(CONF_IFEEL_REMOTE): selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=[selector.SelectOptionDict(value=k, label=name) for k, name in remotes.items()],
                mode=selector.SelectSelectorMode.DROPDOWN,
            )
        ),
        vol.Optional(CONF_IFEEL_EMITTER): selector.EntitySelector(
            selector.EntitySelectorConfig(domain=INFRARED_DOMAIN, include_entities=emitters)
        ),
        vol.Required(CONF_IFEEL_INTERVAL, default=DEFAULT_IFEEL_INTERVAL): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_IFEEL_INTERVAL,
                max=MAX_IFEEL_INTERVAL,
                step=1,
                unit_of_measurement="min",
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
        vol.Required(CONF_IFEEL_CONFIRM_MODE, default="auto"): selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=list(IFEEL_CONFIRM_MODES),
                translation_key="ifeel_confirm_mode",
                mode=selector.SelectSelectorMode.DROPDOWN,
            )
        ),
        vol.Optional(CONF_IFEEL_CONFIRM): selector.EntitySelector(
            selector.EntitySelectorConfig(
                filter=[
                    selector.EntityFilterSelectorConfig(domain="climate"),
                    selector.EntityFilterSelectorConfig(domain="sensor", device_class="temperature"),
                ]
            )
        ),
    }


def settings_schema(hass: HomeAssistant, saved: Mapping[str, Any] | None = None) -> vol.Schema:
    """Schema for the entities and parameters, shared by setup and options."""
    schema: dict[vol.Marker, Any] = {
        vol.Optional(CONF_MASTER): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="input_boolean")
        ),
        vol.Optional(CONF_THERMOSTAT_REQUEST): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="binary_sensor")
        ),
        vol.Required(CONF_WINDOW): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="binary_sensor")
        ),
        vol.Optional(CONF_PRESENCE): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="binary_sensor")
        ),
        vol.Required(CONF_SENSOR): _sensor_selector(SensorDeviceClass.TEMPERATURE),
        vol.Optional(CONF_HEATER): selector.EntitySelector(
            selector.EntitySelectorConfig(domain=["switch", "light"])
        ),
        vol.Optional(CONF_AC): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="climate")
        ),
        vol.Optional(CONF_AC_LIGHT): selector.EntitySelector(
            selector.EntitySelectorConfig(domain=["switch", "light"])
        ),
        vol.Optional(CONF_TRVS): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="climate", multiple=True)
        ),
        vol.Required(CONF_FLOOR_ENABLED, default=True): selector.BooleanSelector(),
        vol.Required(CONF_AC_HEAT_ENABLED, default=True): selector.BooleanSelector(),
        vol.Required(CONF_AC_COOL_ENABLED, default=True): selector.BooleanSelector(),
        vol.Required(CONF_TRV_ENABLED, default=True): selector.BooleanSelector(),
        vol.Required(CONF_AC_CONTROL, default=AC_CONTROL_SETPOINT): selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=list(AC_CONTROLS),
                translation_key=CONF_AC_CONTROL,
                mode=selector.SelectSelectorMode.DROPDOWN,
            )
        ),
        vol.Required(CONF_DEVIATION, default=DEFAULT_DEVIATION): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_DEVIATION,
                max=MAX_DEVIATION,
                step=0.1,
                unit_of_measurement=UnitOfTemperature.CELSIUS,
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
        vol.Required(
            CONF_WINDOW_GRACE, default=DEFAULT_WINDOW_GRACE
        ): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_WINDOW_GRACE,
                max=MAX_WINDOW_GRACE,
                step=1,
                unit_of_measurement="s",
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
        vol.Required(CONF_COOL_OFFSET, default=DEFAULT_COOL_OFFSET): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_COOL_OFFSET,
                max=MAX_COOL_OFFSET,
                step=0.1,
                unit_of_measurement=UnitOfTemperature.CELSIUS,
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
        vol.Required(CONF_TRV_OFFSET, default=DEFAULT_TRV_OFFSET): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_TRV_OFFSET,
                max=MAX_TRV_OFFSET,
                step=0.5,
                unit_of_measurement=UnitOfTemperature.CELSIUS,
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
        vol.Required(CONF_PRESENCE_SETBACK, default=DEFAULT_PRESENCE_SETBACK): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_PRESENCE_SETBACK,
                max=MAX_PRESENCE_SETBACK,
                step=0.5,
                unit_of_measurement=UnitOfTemperature.CELSIUS,
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
        vol.Required(CONF_PRESENCE_DELAY, default=DEFAULT_PRESENCE_DELAY): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_PRESENCE_DELAY,
                max=MAX_PRESENCE_DELAY,
                step=1,
                unit_of_measurement="min",
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
        vol.Required(CONF_PRESENCE_RETURN_DELAY, default=DEFAULT_PRESENCE_RETURN_DELAY): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_PRESENCE_RETURN_DELAY,
                max=MAX_PRESENCE_RETURN_DELAY,
                step=1,
                unit_of_measurement="min",
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
        vol.Required(
            CONF_AC_RESTART_DELAY, default=DEFAULT_AC_RESTART_DELAY
        ): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_AC_RESTART_DELAY,
                max=MAX_AC_RESTART_DELAY,
                step=1,
                unit_of_measurement="min",
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
        vol.Required(CONF_AC_MIN_RUN, default=DEFAULT_AC_MIN_RUN): selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=MIN_AC_MIN_RUN,
                max=MAX_AC_MIN_RUN,
                step=1,
                unit_of_measurement="min",
                mode=selector.NumberSelectorMode.BOX,
            )
        ),
    }
    schema.update(_ifeel_schema(hass, saved or {}))
    for key, default in ((CONF_IFEEL_HEAT, DEFAULT_IFEEL_HEAT), (CONF_IFEEL_COOL, DEFAULT_IFEEL_COOL)):
        schema[vol.Required(key, default=default)] = selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=list(IFEEL_FEEDBACKS),
                translation_key="ifeel_feedback",
                mode=selector.SelectSelectorMode.DROPDOWN,
            )
        )
    for key, (default, low, high, step) in IFEEL_NUMBERS.items():
        schema[vol.Required(key, default=default)] = selector.NumberSelector(
            selector.NumberSelectorConfig(
                min=low,
                max=high,
                step=step,
                unit_of_measurement=UnitOfTemperature.CELSIUS,
                mode=selector.NumberSelectorMode.BOX,
            )
        )
    # Any sensor: helpers that add up sensors often have no device class.
    measurement = selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor"))
    for key in OPTIONAL_SENSOR_CLASSES:
        if key == _TOTALS_FIRST:
            schema[vol.Required(CONF_TOTALS, default=False)] = selector.BooleanSelector()
        schema[vol.Optional(key)] = measurement
    return vol.Schema(schema)


def device_errors(
    hass: HomeAssistant, options: dict[str, Any], exclude_entry_id: str | None = None
) -> dict[str, str]:
    """Check the devices a thermostat drives; return form errors by field.

    A thermostat needs a heating relay, an A/C or a radiator valve. Each relay,
    A/C and valve may have one thermostat only (two controllers would fight),
    and none can be one of this integration's own thermostats. A valve can't
    also be the room's A/C. iFeel needs a remote that sends the room temperature and
    an IR emitter, and no other room may send the same kind of report through it.
    """
    trvs = list(options.get(CONF_TRVS) or [])
    if not options.get(CONF_HEATER) and not options.get(CONF_AC) and not trvs:
        return {"base": "no_device"}
    errors: dict[str, str] = {}
    ac = options.get(CONF_AC)
    self_regulates = options.get(CONF_AC_CONTROL) != AC_CONTROL_ON_OFF
    ifeel = bool(options.get(CONF_IFEEL) and ac and ac_on(options) and self_regulates)
    remote, emitter = options.get(CONF_IFEEL_REMOTE), options.get(CONF_IFEEL_EMITTER)
    if ifeel and not remote:
        errors[CONF_IFEEL_REMOTE] = "ifeel_no_remote"
    elif ifeel and remote not in usable_remotes(hass):
        errors[CONF_IFEEL_REMOTE] = "ifeel_bad_remote"
    if ifeel and not emitter:
        errors[CONF_IFEEL_EMITTER] = "ifeel_no_emitter"
    if options.get(CONF_IFEEL_CONFIRM_MODE) == "custom" and not options.get(CONF_IFEEL_CONFIRM):
        errors[CONF_IFEEL_CONFIRM] = "ifeel_no_confirmation"
    ent_reg = er.async_get(hass)
    if ac and (reg := ent_reg.async_get(ac)) is not None and reg.platform == DOMAIN:
        errors[CONF_AC] = "own_thermostat"
    if any((reg := ent_reg.async_get(trv)) is not None and reg.platform == DOMAIN for trv in trvs):
        errors[CONF_TRVS] = "trv_own_thermostat"
    elif ac and ac in trvs:
        errors[CONF_TRVS] = "trv_is_ac"
    for other in hass.config_entries.async_entries(DOMAIN):
        if other.entry_id == exclude_entry_id or is_hub(other):
            continue
        if options.get(CONF_HEATER) and other.options.get(CONF_HEATER) == options[CONF_HEATER]:
            errors[CONF_HEATER] = "already_configured"
        if ac and other.options.get(CONF_AC) == ac:
            errors[CONF_AC] = "ac_already_configured"
        if (
            ifeel
            and emitter
            and other.options.get(CONF_IFEEL)
            and other.options.get(CONF_IFEEL_EMITTER) == emitter
            and other.options.get(CONF_IFEEL_REMOTE) == remote
        ):
            errors[CONF_IFEEL_EMITTER] = "ifeel_already_configured"
        taken = {other.options.get(CONF_AC), *(other.options.get(CONF_TRVS) or [])}
        if CONF_TRVS not in errors and taken.intersection(trvs):
            errors[CONF_TRVS] = "trv_already_configured"
        if ac and ac in (other.options.get(CONF_TRVS) or []):
            errors[CONF_AC] = "ac_already_configured"
    return errors


class MagnoliaThermostatConfigFlow(ConfigFlow, domain=DOMAIN):
    """Create the hub (sidebar panel) first, then one thermostat per room."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Ask for the room name, area, entities and parameters.

        Before the hub exists, set up the hub instead. The panel's API passes
        user_input directly and always creates a thermostat.
        """
        if user_input is None and HUB_UNIQUE_ID not in self._async_current_ids():
            return await self.async_step_hub()

        errors: dict[str, str] = {}
        if user_input is not None:
            if not (errors := device_errors(self.hass, user_input)):
                user_input = dict(user_input)
                name = user_input.pop(CONF_NAME)
                area = user_input.pop(CONF_AREA, None)
                return self.async_create_entry(
                    title=name,
                    data={CONF_AREA: area} if area else {},
                    options=normalize_confirmation({CONF_IFEEL_CONFIRM_MODE: "auto", **user_input}),
                )

        schema = vol.Schema(
            {
                vol.Required(CONF_NAME): selector.TextSelector(),
                vol.Optional(CONF_AREA): selector.AreaSelector(),
            }
        ).extend(settings_schema(self.hass).schema)
        suggested: dict[str, Any] = {}
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(schema, user_input or suggested),
            errors=errors,
        )

    async def async_step_hub(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Confirm adding the hub, which shows the Thermostats sidebar panel."""
        if user_input is not None:
            return await self._async_create_hub()
        return self.async_show_form(step_id="hub", data_schema=vol.Schema({}))

    async def async_step_import(self, import_data: dict[str, Any]) -> ConfigFlowResult:
        """Add the hub to an install that has only thermostats."""
        return await self._async_create_hub()

    async def _async_create_hub(self) -> ConfigFlowResult:
        await self.async_set_unique_id(HUB_UNIQUE_ID)
        self._abort_if_unique_id_configured(error="hub_already_configured")
        return self.async_create_entry(
            title=HUB_TITLE, data={CONF_ENTRY_TYPE: ENTRY_TYPE_HUB}
        )

    @classmethod
    @callback
    def async_supports_options_flow(cls, config_entry: ConfigEntry) -> bool:
        """The hub has no settings; only thermostats can be configured."""
        return not is_hub(config_entry)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        """Return the options flow."""
        return MagnoliaThermostatOptionsFlow()


class MagnoliaThermostatOptionsFlow(OptionsFlow):
    """Change the entities and parameters of an existing thermostat."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Show the settings form, prefilled with the current values.

        An optional sensor that is cleared is left out of user_input, so it is
        removed from the options. The schedule and room owner options are not
        on this form (they are set on the panel) and are kept as they are.
        """
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = device_errors(self.hass, user_input, self.config_entry.entry_id)
            if not errors:
                kept = {k: v for k, v in self.config_entry.options.items() if k in (*SCHEDULE_KEYS, *AWAY_KEYS)}
                return self.async_create_entry(data={**kept, **normalize_confirmation(user_input)})

        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(
                settings_schema(self.hass, self.config_entry.options),
                user_input or self.config_entry.options,
            ),
            errors=errors,
        )
