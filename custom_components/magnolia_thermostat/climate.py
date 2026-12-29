"""Climate entity for the Magnolia Thermostat integration.

The control logic mirrors the "Underfloor heating thermostat with window and
hysteresis" blueprint:

* Heat demand uses hysteresis: it turns on at or below (target - deviation),
  turns off at or above (target + deviation), and in between keeps its last
  value. The last value is remembered across restarts.
* The relay may only be on when the temperature is known, heating is allowed
  (see below), the thermostat is in Heat mode, the physical thermostat calls for
  heat (when its request input is set), and the window is closed (or was opened
  less than the grace time ago). The request input is optional: without it the
  thermostat drives the relay directly, on the room sensor's heat demand.
* The relay is switched only when its state is known and differs from the
  desired state, so a relay that is unavailable is left alone.
* While the Override switch is off, the schedule sets the target temperature
  and the mode (an "Off" period turns the thermostat off), and manual changes
  are refused. The thermostat's own schedule is used when "custom schedule" is
  on, the global one (hub settings) otherwise.
* While the room's Away switch is on (see away.py), the room's away
  temperature (the schedule's Away one unless another is chosen) stands in for
  the period in effect, until it is turned off. The room's owners, when it has
  some, turn Away on and off as they leave and come home.
* Override comes before both Away and room presence: while it is on, the target
  and mode set by hand are what the devices get, however empty the room is.
  While all room owners are away meanwhile, they are reminded (see reminder.py).

A room may also have an A/C (a climate entity), which can heat and cool, and
radiator valves (TRVs, climate entities). Each device (underfloor relay, A/C
heating, A/C cooling, radiator valves) can be turned off on its own.

* Radiator valves regulate themselves, with their own sensor: while the room
  may heat (heating allowed, Heat or Auto mode, window closed or within its
  grace time) each valve is set to heat, with the target plus the valve offset
  as its setpoint. Otherwise it is turned off (or set to its lowest setpoint
  when it has no Off mode). They don't wait for the physical thermostat's
  request, nor for the room sensor: a valve measures for itself.
* A valve gets a mode or setpoint only when it changes here, or at the start
  of a schedule period, so a change made on the valve lasts until then. Like
  for the A/C, a command the valve doesn't report is sent again, at most
  AC_VERIFY_RETRIES times; after a restart only what differs is sent. Commands
  to valves are not paced: they are local devices.

* By default the A/C regulates itself (it suits inverter A/Cs): while it may
  run, it stays on and the thermostat only sets its mode (heat or cool), its
  setpoint and its fan. With "on/off" control it is instead switched on and
  off on the room sensor's heat and cool demand, like the relay.
* The A/C heats only while heating is allowed (see below). It does not wait for the
  physical thermostat's request.
* An open window never starts the A/C, even within its grace time (the start
  would commit it to its minimum run time). An A/C already running keeps
  running through the grace time, like the other devices.
* Cooling has its own hysteresis around a cooling target: the target itself in
  Cool mode, the target plus the cooling offset in Auto mode, so heating and
  cooling never chase each other around one temperature.
* In Auto mode the outdoor temperature also decides: the A/C starts heating only
  while it is colder outside than the heating limit, and starts cooling only
  while it is warmer than the cooling limit. With no outdoor sensor, the room
  temperature alone decides.
* The A/C gets the mode, the setpoint and the fan level of the schedule period
  in effect. The setpoint and fan are sent again only when they change, so a
  change made on the A/C's remote lasts until the next period.
* The A/C's panel light (a switch or light, optional) is set to the period's
  "on" or "off" at the start of each period, and again when the A/C starts
  (many A/Cs reset it then). A change made by hand lasts until then.
* The thermostat switches the A/C off only if it switched it on itself, so an
  A/C started by hand is left alone, until the next period. While the room is
  away, though, an A/C started by hand is taken over at once (unless Override
  is on): it gets the away settings, or is switched off.
* Commands to the A/C (mode, setpoint, fan, light) are spaced by the hub's
  pause between commands, since cloud integrations may drop commands sent back
  to back. After a setpoint, fan or light command the thermostat checks that
  the A/C reports it, and sends it again (up to AC_VERIFY_RETRIES times) when
  it doesn't. Once confirmed, a change made on the A/C lasts until the next period.
* After Home Assistant restarts, no command goes to the A/C or its light for
  the hub's start-up wait (counted from when Home Assistant has started), while
  the A/C integrations settle. The underfloor relay isn't held. After the wait,
  the thermostat also waits until the A/C's (and its light's) integration has
  loaded and the A/C reports a state. Then it sends only what differs from the
  period: the A/C's mode, setpoint, fan and light are compared with it first.

* With iFeel on (for an A/C that regulates itself), the thermostat also tells the
  A/C which temperature to work with, by infrared (see ifeel.py for the
  temperature and ir/sender.py for sending it). It decides one at each evaluation
  while it runs the A/C. Nothing else about the A/C's control changes. With no
  room reading there is none: the reports then stop within a few minutes, and the
  A/C goes back to its own sensor.

Whether heating, and cooling, may run at all is decided by the first of these
that is set:

* a master switch: for heating the thermostat's own, else the global one; for
  cooling the global cooling master switch. Heating or cooling runs while it is on.
* the outdoor sensor (or its fallback, or the last reading): heating while it is
  colder outside than the heating limit, cooling while it is warmer than the
  cooling limit, each with OUTDOOR_HYSTERESIS so it doesn't flap at a limit.
  Before the first reading ever, heating is allowed and cooling isn't.
  With "Use average temperature" on (hub settings), the average outdoor
  temperature over the last days decides instead (see outdoor.py), while
  there is one; the reading of the moment until then.
* the global manual season: heating, cooling or off.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import logging
import math
from typing import Any

from homeassistant.components import persistent_notification
from homeassistant.components.climate import (
    ATTR_FAN_MODE,
    ATTR_FAN_MODES,
    ATTR_HVAC_MODE,
    ATTR_HVAC_MODES,
    DOMAIN as CLIMATE_DOMAIN,
    SERVICE_SET_FAN_MODE,
    SERVICE_SET_HVAC_MODE,
    SERVICE_SET_TEMPERATURE,
    ClimateEntityFeature,
    HVACAction,
    HVACMode,
    RestoreClimate,
)
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import (
    ATTR_ENTITY_ID,
    ATTR_TEMPERATURE,
    PRECISION_TENTHS,
    SERVICE_TURN_OFF,
    SERVICE_TURN_ON,
    STATE_OFF,
    STATE_ON,
    STATE_UNAVAILABLE,
    STATE_UNKNOWN,
    UnitOfTemperature,
)
from homeassistant.core import (
    CALLBACK_TYPE,
    Event,
    EventStateChangedData,
    HomeAssistant,
    State,
    callback,
)
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect,
    async_dispatcher_send,
)
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.event import (
    async_call_later,
    async_track_point_in_utc_time,
    async_track_state_change_event,
    async_track_time_change,
    async_track_time_interval,
)
from homeassistant.helpers.start import async_at_started
import homeassistant.util.dt as dt_util

from .ac import ac_setpoint, as_number, pick_fan_mode
from .ifeel import Feedback, report
from .ir.protocol.profile import ProfileError
from .presence import presence_setback
from .trv import TRV_FLOOR_TEMP, trv_command
from .units import from_system, is_celsius, sensor_celsius, to_system
from .const import (
    ATTR_AC_ENTITY,
    ATTR_AC_MODE,
    ATTR_AC_OWNED,
    ATTR_AC_RESUME_AT,
    ATTR_AC_STOP_AT,
    ATTR_COOL_DEMAND,
    ATTR_COOL_TARGET,
    ATTR_FAN_LEVEL,
    ATTR_IFEEL_ACTION,
    ATTR_IFEEL_TEMPERATURE,
    ATTR_LIGHT,
    ATTR_HEAT_DEMAND,
    ATTR_NEXT_SWITCH,
    ATTR_OVERRIDE,
    ATTR_OVERRIDE_ENTITY,
    ATTR_OVERRIDE_REMINDER_AT,
    ATTR_SCHEDULE_COLOR,
    ATTR_SCHEDULE_MODE,
    ATTR_OUTDOOR_AVERAGE,
    ATTR_OUTDOOR_AVERAGE_DAYS,
    ATTR_OUTDOOR_AVERAGE_SINCE,
    ATTR_OUTDOOR_TEMPERATURE,
    ATTR_PRESENCE_REACTS,
    ATTR_PRESENCE_RESUME_AT,
    ATTR_PRESENCE_SINCE,
    ATTR_PRESENCE_STATE,
    PRESENCE_STARTUP_HOLD,
    ATTR_PRESENCE_SETBACK,
    ATTR_PRESENCE_SETBACK_AT,
    ATTR_COOL_ALLOWED,
    ATTR_COOL_SOURCE,
    ATTR_HEAT_ALLOWED,
    ATTR_HEAT_SOURCE,
    ATTR_SCHEDULE_SOURCE,
    ATTR_SENSOR_STALE_SINCE,
    ATTR_TRV_ENTITIES,
    ATTR_TRV_HEAT,
    ATTR_TRV_SETPOINT,
    CONF_TRV_ENABLED,
    CONF_TRV_OFFSET,
    CONF_TRVS,
    DEFAULT_TRV_OFFSET,
    DEFAULT_PRESENCE_DELAY,
    DEFAULT_PRESENCE_RETURN_DELAY,
    DEFAULT_PRESENCE_SETBACK,
    AC_CONTROL_ON_OFF,
    CONF_AC,
    CONF_AC_CONTROL,
    CONF_AC_LIGHT,
    CONF_AC_COOL_ABOVE,
    CONF_AC_COOL_ENABLED,
    CONF_AC_HEAT_BELOW,
    CONF_AC_COMMAND_DELAY,
    CONF_AC_STARTUP_DELAY,
    DEFAULT_AC_STARTUP_DELAY,
    DEFAULT_AC_COMMAND_DELAY,
    AC_VERIFY_AFTER,
    AC_VERIFY_SLACK,
    AC_VERIFY_RETRIES,
    CONF_AC_HEAT_ENABLED,
    CONF_AC_MIN_RUN,
    CONF_AC_RESTART_DELAY,
    CONF_COOL_OFFSET,
    CONF_CUSTOM_SCHEDULE,
    CONF_DEVIATION,
    CONF_FLOOR_ENABLED,
    CONF_IFEEL,
    CONF_IFEEL_AC_START,
    CONF_IFEEL_AC_STOP,
    CONF_IFEEL_COOL,
    CONF_IFEEL_CORRECTION,
    CONF_IFEEL_HEAT,
    CONF_IFEEL_REDUCE,
    CONF_IFEEL_START,
    CONF_IFEEL_STOP,
    DEFAULT_IFEEL_COOL,
    DEFAULT_IFEEL_HEAT,
    IFEEL_NUMBERS,
    CONF_OUTDOOR,
    CONF_OUTDOOR_AVERAGE,
    CONF_OUTDOOR_FALLBACK,
    CONF_COOL_MASTER,
    CONF_DEFAULT_MASTER,
    CONF_SEASON,
    CONF_SCHEDULE,
    CONF_HEATER,
    CONF_MASTER,
    CONF_SENSOR,
    CONF_SENSOR_STALE_ACTION,
    CONF_SENSOR_TIMEOUT,
    DEFAULT_SENSOR_STALE_ACTION,
    DEFAULT_SENSOR_TIMEOUT,
    SENSOR_STALE_STOP,
    CONF_PRESENCE,
    CONF_PRESENCE_DELAY,
    CONF_PRESENCE_RETURN_DELAY,
    CONF_PRESENCE_SETBACK,
    CONF_THERMOSTAT_REQUEST,
    CONF_WINDOW,
    CONF_WINDOW_GRACE,
    CONTROL_INTERVAL,
    DEFAULT_AC_COOL_ABOVE,
    DEFAULT_SEASON,
    OUTDOOR_HYSTERESIS,
    SIGNAL_OUTDOOR_AVERAGE,
    SEASON_COOL,
    SEASON_HEAT,
    DEFAULT_AC_HEAT_BELOW,
    DEFAULT_AC_MIN_RUN,
    DEFAULT_AC_RESTART_DELAY,
    DEFAULT_COOL_OFFSET,
    DEFAULT_DEVIATION,
    DEFAULT_TARGET_TEMP,
    DEFAULT_WINDOW_GRACE,
    DOMAIN,
    MAX_TEMP,
    MIN_TEMP,
    SIGNAL_SCHEDULE,
    TEMP_STEP,
    ATTR_AWAY,
    ATTR_AWAY_AT,
    ATTR_AWAY_SINCE,
    ATTR_AWAY_SOURCE,
    ATTR_AWAY_WAITS,
    ATTR_OWNERS_HOME,
    ATTR_OWNERS_LEFT_AT,
    ATTR_ROOM_OWNERS,
    signal_settings,
    signal_state,
)
from .away import RoomOwners
from .reminder import OverrideReminder
from .data import MagnoliaThermostatConfigEntry, ac_hold_until, hub_entry, started_with_hass
from .outdoor import outdoor_average
from .schedule import away_mode, default_schedule, reacts_to_presence, schedule_for, scheduled_mode

_LOGGER = logging.getLogger(__name__)

HA_DOMAIN = "homeassistant"


async def async_setup_entry(
    hass: HomeAssistant,
    entry: MagnoliaThermostatConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the thermostat entity for a config entry."""
    async_add_entities([MagnoliaThermostat(entry)])


def _as_float(value: str | None) -> float | None:
    """Return the state as a finite float, or None when it is not a number."""
    if value is None:
        return None
    try:
        number = float(value)
    except ValueError:
        return None
    return number if math.isfinite(number) else None


_INACTIVE = (STATE_UNAVAILABLE, STATE_UNKNOWN)
_HEATING_MODES = (HVACMode.HEAT, HVACMode.AUTO)
_COOLING_MODES = (HVACMode.COOL, HVACMode.AUTO)
# A cloud A/C can take a while to report a new mode: don't send the same mode again sooner.
AC_COMMAND_RETRY = timedelta(seconds=90)
# How far from the setpoint it was sent a device that works in the other unit may
# report, in the system's unit: on a Fahrenheit system (°F), and on a Celsius one (°C).
FAHRENHEIT_ROUNDING = 1.0
CELSIUS_ROUNDING = 0.35


class MagnoliaThermostat(RestoreClimate):
    """A virtual thermostat that drives a heating relay and/or an A/C."""

    _attr_has_entity_name = True
    _attr_name = None
    _attr_should_poll = False
    _attr_supported_features = (
        ClimateEntityFeature.TARGET_TEMPERATURE
        | ClimateEntityFeature.TURN_ON
        | ClimateEntityFeature.TURN_OFF
    )
    _attr_native_temperature_unit = UnitOfTemperature.CELSIUS
    _attr_precision = PRECISION_TENTHS
    _attr_target_temperature_step = TEMP_STEP
    _attr_min_temp = MIN_TEMP
    _attr_max_temp = MAX_TEMP

    def __init__(self, entry: MagnoliaThermostatConfigEntry) -> None:
        """Initialise the thermostat from the entry's options."""
        self._entry = entry
        options = entry.options
        # Input entities are fixed for the lifetime of the entity: changing one
        # reloads the entry. Parameters are read live from the options.
        # The thermostat's own master heat switch; without it the global settings decide.
        self._master: str | None = options.get(CONF_MASTER) or None
        self._thermostat_request: str | None = options.get(CONF_THERMOSTAT_REQUEST) or None
        self._window: str = options[CONF_WINDOW]
        self._presence: str | None = options.get(CONF_PRESENCE) or None
        self._sensor: str = options[CONF_SENSOR]
        self._heater: str | None = options.get(CONF_HEATER) or None
        self._ac: str | None = options.get(CONF_AC) or None
        self._ac_light: str | None = options.get(CONF_AC_LIGHT) or None
        self._trvs: list[str] = [e for e in (options.get(CONF_TRVS) or []) if e]

        self._attr_unique_id = entry.entry_id
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})

        self._attr_hvac_mode = HVACMode.OFF
        self._attr_native_target_temperature = DEFAULT_TARGET_TEMP
        self._attr_native_current_temperature: float | None = None
        # When the room sensor last reported, while that is too long ago.
        self._sensor_stale_since: datetime | None = None
        self._stale_notice: tuple[datetime, bool] | None = None

        self._control_lock = asyncio.Lock()
        self._cancel_window_timer: CALLBACK_TYPE | None = None
        self._cancel_outdoor_tracking: CALLBACK_TYPE | None = None
        # What the schedule says now; empty while Override is on.
        self._schedule_state: dict[str, Any] = {}
        # Fan level of the schedule period in effect, also while Override is on.
        self._fan_level: str | None = None
        # The A/C panel light of the period in effect ("on", "off" or None to
        # leave it), and the state last set (None: set it at the next evaluation).
        self._light: str | None = None
        self._light_sent: str | None = None
        self._override_entity: str | None = None
        # The A/C: whether the thermostat runs it (restored), what it wants it to
        # do, and the setpoint (in the system's unit) and fan mode last sent to it.
        self._ac_owned = False
        self._ac_mode: str | None = None
        self._ac_sent: dict[str, Any] = {}
        self._ac_command: tuple[str, datetime] | None = None
        # Compressor protection: while the A/C waits out its restart delay
        # ("start") or its minimum run time ("stop"), what it waits for, until
        # when, and the timer that re-evaluates then.
        self._ac_wait: tuple[str, datetime] | None = None
        self._cancel_ac_wait: CALLBACK_TYPE | None = None
        # When the current schedule period ends, and whether one just started.
        self._period_until: datetime | None = None
        # Commands awaiting confirmation from the A/C: key -> (value, sent at, retries used).
        self._ac_verify: dict[str, tuple[Any, datetime, int]] = {}
        # Commands sent to the A/C during the current evaluation (for the pause).
        self._ac_commands_now = 0
        # Re-evaluation when the A/C start-up wait after a restart ends.
        self._cancel_startup_hold: CALLBACK_TYPE | None = None
        # Set when Home Assistant (re)started with this thermostat: until the A/C
        # has been driven once, wait for its integration and send only what differs.
        self._after_restart = False
        self._period_started = False
        self._outdoor_temperature: float | None = None
        # Heating and cooling allowed by the outdoor temperature (None: not decided
        # yet), kept between evaluations for the outdoor hysteresis.
        self._outdoor_heat: bool | None = None
        self._outdoor_cool: bool | None = None
        # Follows the room owners; set up once the entity is added.
        self._room_owners: RoomOwners | None = None
        # Reminds them, while they are all away, that Override is still on.
        self._reminder: OverrideReminder | None = None
        # iFeel: the temperature the A/C is told, and what that makes it do (or
        # why it isn't told one).
        self._ifeel_value: float | None = None
        self._ifeel_action: str | None = None
        # Radiator valves: whether they may heat now (None before the first
        # evaluation), and per valve the mode and setpoint last sent and the
        # commands awaiting confirmation.
        self._trv_heat: bool | None = None
        self._trv_sent: dict[str, dict[str, Any]] = {}
        self._trv_verify: dict[str, dict[str, tuple[Any, datetime, int]]] = {}
        # Room presence: whether the period in effect reacts to it, how many °C
        # the target is lowered by now, while the empty room's delay runs, when
        # that starts, and while someone is back and the return delay runs,
        # when it ends.
        self._presence_reacts = False
        self._setback = 0.0
        self._setback_at: datetime | None = None
        self._resume_at: datetime | None = None
        # The presence sensor's state and since when, as this thermostat saw it,
        # and whether the empty room lowered the target. Restored after a
        # restart, and kept while the sensor is unavailable or unknown.
        self._presence_state: str | None = None
        self._presence_since: datetime | None = None
        self._presence_lowered = False
        # Until the sensor first reports after a start: when the room stops
        # going on as before the restart.
        self._presence_hold_until: datetime | None = None
        self._cancel_setback_timer: CALLBACK_TYPE | None = None

    # ------------------------------------------------------------ parameters

    def _option(self, key: str, default: Any) -> Any:
        value = self._entry.options.get(key)
        return default if value is None else value

    @property
    def _deviation(self) -> float:
        return float(self._option(CONF_DEVIATION, DEFAULT_DEVIATION))

    @property
    def _window_grace(self) -> float:
        return float(self._option(CONF_WINDOW_GRACE, DEFAULT_WINDOW_GRACE))

    @property
    def _cool_offset(self) -> float:
        return float(self._option(CONF_COOL_OFFSET, DEFAULT_COOL_OFFSET))

    @property
    def _ac_restart_delay(self) -> timedelta:
        """Least time between the A/C going off and the thermostat starting it."""
        minutes = self._option(CONF_AC_RESTART_DELAY, DEFAULT_AC_RESTART_DELAY)
        return timedelta(minutes=float(minutes))

    @property
    def _ac_min_run(self) -> timedelta:
        """Least time the A/C runs before the thermostat switches it off."""
        minutes = self._option(CONF_AC_MIN_RUN, DEFAULT_AC_MIN_RUN)
        return timedelta(minutes=float(minutes))

    @property
    def _floor_available(self) -> bool:
        """The underfloor relay is set and may be used."""
        return self._heater is not None and bool(self._option(CONF_FLOOR_ENABLED, True))

    @property
    def _trv_available(self) -> bool:
        """Radiator valves are set and may be used."""
        return bool(self._trvs) and bool(self._option(CONF_TRV_ENABLED, True))

    @property
    def _trv_offset(self) -> float:
        try:
            return float(self._option(CONF_TRV_OFFSET, DEFAULT_TRV_OFFSET))
        except (TypeError, ValueError):
            return DEFAULT_TRV_OFFSET

    @property
    def _presence_setback_option(self) -> float:
        try:
            return float(self._option(CONF_PRESENCE_SETBACK, DEFAULT_PRESENCE_SETBACK))
        except (TypeError, ValueError):
            return DEFAULT_PRESENCE_SETBACK

    @property
    def _presence_delay(self) -> float:
        try:
            return float(self._option(CONF_PRESENCE_DELAY, DEFAULT_PRESENCE_DELAY))
        except (TypeError, ValueError):
            return DEFAULT_PRESENCE_DELAY

    @property
    def _presence_return_delay(self) -> float:
        try:
            return float(self._option(CONF_PRESENCE_RETURN_DELAY, DEFAULT_PRESENCE_RETURN_DELAY))
        except (TypeError, ValueError):
            return DEFAULT_PRESENCE_RETURN_DELAY

    def _trv_setpoint(self) -> float:
        """The setpoint the valves get while they heat: the target plus the valve offset."""
        return round(self._target() + self._trv_offset, 2)

    @property
    def _ac_heat_available(self) -> bool:
        return self._ac is not None and bool(self._option(CONF_AC_HEAT_ENABLED, True))

    @property
    def _ac_cool_available(self) -> bool:
        return self._ac is not None and bool(self._option(CONF_AC_COOL_ENABLED, True))

    @property
    def _ac_in_use(self) -> bool:
        """A/C heating or A/C cooling is checked under Devices; unchecked, the A/C is the user's."""
        return self._ac_heat_available or self._ac_cool_available

    def _hub_option(self, key: str, default: Any = None) -> Any:
        hub = hub_entry(self.hass)
        value = hub.options.get(key) if hub else None
        return default if value is None else value

    @property
    def _heat_demand(self) -> bool:
        """Hysteresis memory, shared with the heat demand binary sensor."""
        return self._entry.runtime_data.heat_demand

    @_heat_demand.setter
    def _heat_demand(self, value: bool) -> None:
        self._entry.runtime_data.heat_demand = value

    @property
    def _cool_demand(self) -> bool:
        """Cooling hysteresis memory, shared with the cool demand binary sensor."""
        return self._entry.runtime_data.cool_demand

    @_cool_demand.setter
    def _cool_demand(self, value: bool) -> None:
        self._entry.runtime_data.cool_demand = value

    # ----------------------------------------------------------------- modes

    @property
    def hvac_modes(self) -> list[HVACMode]:
        """Heat with a heating device, Cool with A/C cooling, Auto with both."""
        heat = self._floor_available or self._ac_heat_available or self._trv_available
        cool = self._ac_cool_available
        modes: list[HVACMode] = []
        if heat and cool:
            modes.append(HVACMode.AUTO)
        if heat or not cool:
            modes.append(HVACMode.HEAT)
        if cool:
            modes.append(HVACMode.COOL)
        modes.append(HVACMode.OFF)
        return modes

    def _on_mode(self) -> HVACMode:
        """The mode the thermostat runs in when it is on: Auto when it can, else Heat or Cool."""
        return self.hvac_modes[0]

    @callback
    def _check_mode(self) -> None:
        """Leave a mode that a device switch has made unavailable."""
        if self._attr_hvac_mode not in self.hvac_modes:
            self._attr_hvac_mode = (
                self._on_mode() if self._attr_hvac_mode == HVACMode.AUTO else HVACMode.OFF
            )

    # ------------------------------------------------------------------ setup

    async def async_added_to_hass(self) -> None:
        """Restore the last state and start listening to the inputs."""
        await super().async_added_to_hass()
        self._after_restart = started_with_hass(self.hass)

        owners_left_at: datetime | None = None
        reminder_at: datetime | None = None
        if (last_state := await self.async_get_last_state()) is not None:
            if last_state.state in tuple(HVACMode):
                self._attr_hvac_mode = HVACMode(last_state.state)
            # In °C, whatever the state shows. One out of range is a mix-up of units: don't use it.
            climate = await self.async_get_last_climate_data(validate_range=True)
            if climate is not None and climate.native_target_temperature is not None:
                self._attr_native_target_temperature = climate.native_target_temperature
            self._heat_demand = bool(last_state.attributes.get(ATTR_HEAT_DEMAND, False))
            # The last outdoor reading, until the sensor reports again after a restart.
            self._outdoor_temperature = _as_float(last_state.attributes.get(ATTR_OUTDOOR_TEMPERATURE))
            self._cool_demand = bool(last_state.attributes.get(ATTR_COOL_DEMAND, False))
            # Only for the same A/C: after the A/C input changes, the new one isn't ours.
            self._ac_owned = bool(
                last_state.attributes.get(ATTR_AC_OWNED, False)
                and last_state.attributes.get(ATTR_AC_ENTITY) == self._ac
            )
            self._entry.runtime_data.override = bool(last_state.attributes.get(ATTR_OVERRIDE, False))
            runtime = self._entry.runtime_data
            runtime.away = last_state.attributes.get(ATTR_AWAY) is True
            runtime.away_source = last_state.attributes.get(ATTR_AWAY_SOURCE)
            runtime.away_since = last_state.attributes.get(ATTR_AWAY_SINCE)
            owners_left_at = dt_util.parse_datetime(str(last_state.attributes.get(ATTR_OWNERS_LEFT_AT)))
            reminder_at = dt_util.parse_datetime(str(last_state.attributes.get(ATTR_OVERRIDE_REMINDER_AT)))
            # Room presence: whether the target was lowered, and since when the
            # sensor showed what it showed. Only for the same sensor.
            if self._presence and last_state.attributes.get(ATTR_PRESENCE_SINCE):
                self._presence_state = last_state.attributes.get(ATTR_PRESENCE_STATE)
                self._presence_since = dt_util.parse_datetime(str(last_state.attributes.get(ATTR_PRESENCE_SINCE)))
                self._presence_lowered = (_as_float(last_state.attributes.get(ATTR_PRESENCE_SETBACK)) or 0) > 0
                self._presence_hold_until = dt_util.utcnow() + PRESENCE_STARTUP_HOLD
        self._check_mode()

        self._update_current_temperature()
        self.async_on_remove(self._dismiss_stale_notice)

        inputs = [self._window, self._sensor]
        inputs += [e for e in (self._master, self._thermostat_request, self._presence, self._heater, self._ac) if e]
        inputs += self._trvs
        self.async_on_remove(
            async_track_state_change_event(self.hass, inputs, self._async_input_changed)
        )
        self.async_on_remove(
            async_track_time_interval(
                self.hass, self._async_periodic_control, CONTROL_INTERVAL
            )
        )
        # Schedule switch times are on whole minutes: check right after each one.
        self.async_on_remove(
            async_track_time_change(self.hass, self._async_periodic_control, second=1)
        )
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass,
                signal_settings(self._entry.entry_id),
                self._async_settings_changed,
            )
        )
        self.async_on_remove(
            async_dispatcher_connect(self.hass, SIGNAL_SCHEDULE, self._async_global_changed)
        )
        self.async_on_remove(
            async_dispatcher_connect(self.hass, SIGNAL_OUTDOOR_AVERAGE, self._async_average_changed)
        )
        self.async_on_remove(self._cancel_window_grace_timer)
        self.async_on_remove(self._stop_ac_wait)
        self.async_on_remove(self._stop_setback_timer)
        self.async_on_remove(self._stop_outdoor_tracking)
        self._track_outdoor()
        self._room_owners = RoomOwners(
            self.hass, self._entry, self._owners_changed, owners_left_at, self._presence_empty_since
        )
        self._reminder = OverrideReminder(
            self.hass,
            self._entry,
            self._room_owners,
            lambda: (self._attr_hvac_mode, self._attr_native_target_temperature),
            self.async_write_ha_state,
            reminder_at,
        )
        self._room_owners.start()
        self.async_on_remove(self._room_owners.stop)
        self.async_on_remove(self._reminder.stop)
        # Evaluate once Home Assistant has started (immediately when it already
        # runs, for example after the entry is reloaded).
        self.async_on_remove(async_at_started(self.hass, self._async_started))

    async def _async_started(self, _hass: HomeAssistant) -> None:
        """Run the first evaluation after start."""
        self._update_reminder()
        await self._async_control()

    @callback
    def _owners_changed(self) -> None:
        """A room owner came or went."""
        self._update_reminder()
        self.async_write_ha_state()

    @callback
    def _update_reminder(self) -> None:
        if self._reminder is not None:
            self._reminder.update()

    @callback
    def _track_outdoor(self) -> None:
        """Follow the outdoor sensors and the master switches from the global settings."""
        self._stop_outdoor_tracking()
        tracked = [self._hub_option(key) for key in (CONF_OUTDOOR, CONF_OUTDOOR_FALLBACK, CONF_COOL_MASTER, CONF_DEFAULT_MASTER)]
        if tracked := [entity_id for entity_id in tracked if entity_id]:
            self._cancel_outdoor_tracking = async_track_state_change_event(
                self.hass, tracked, self._async_input_changed
            )

    @callback
    def _stop_outdoor_tracking(self) -> None:
        if self._cancel_outdoor_tracking is not None:
            self._cancel_outdoor_tracking()
            self._cancel_outdoor_tracking = None

    # --------------------------------------------------------------- triggers

    async def _async_input_changed(self, event: Event[EventStateChangedData]) -> None:
        """Re-evaluate when any input entity changes."""
        if event.data["entity_id"] == self._window:
            self._handle_window_change(event)
        if event.data["entity_id"] == self._sensor:
            self._update_current_temperature()
        await self._async_control()

    async def _async_periodic_control(self, _now: datetime) -> None:
        """Safety net: periodic re-evaluation."""
        await self._async_control()

    async def _async_settings_changed(self) -> None:
        """Apply new parameters (deviation, window grace, devices, room owners) without a reload."""
        self._schedule_window_grace_timer()
        if self._room_owners is not None:
            self._room_owners.start()
        self._update_reminder()
        # Show a new Override at once, before the devices are switched.
        self.async_write_ha_state()
        await self._async_control()

    async def _async_global_changed(self) -> None:
        """Apply new global settings: the schedule, the outdoor sensors and limits, the master switches and the season."""
        self._track_outdoor()
        self._update_reminder()
        await self._async_control()

    async def _async_average_changed(self) -> None:
        """The average outdoor temperature changed: decide again with it."""
        await self._async_control()

    @callback
    def _handle_window_change(self, event: Event[EventStateChangedData]) -> None:
        """When the window opens, re-evaluate as soon as the grace time ends."""
        self._schedule_window_grace_timer()

    @callback
    def _schedule_window_grace_timer(self) -> None:
        """Wake up when an open window's grace time runs out."""
        self._cancel_window_grace_timer()
        state = self.hass.states.get(self._window)
        if state is None or state.state != STATE_ON:
            return
        open_for = (dt_util.utcnow() - state.last_changed).total_seconds()
        remaining = self._window_grace - open_for
        if remaining > 0:
            self._cancel_window_timer = async_call_later(
                self.hass, remaining, self._async_window_grace_ended
            )

    async def _async_window_grace_ended(self, _now: datetime) -> None:
        """Re-evaluate when the window has been open for the grace time."""
        self._cancel_window_timer = None
        await self._async_control()

    @callback
    def _cancel_window_grace_timer(self) -> None:
        """Cancel a pending window grace timer."""
        if self._cancel_window_timer is not None:
            self._cancel_window_timer()
            self._cancel_window_timer = None

    # ---------------------------------------------------------- user actions

    def _require_override(self) -> None:
        """Manual changes are only allowed while Override is on."""
        if not self._entry.runtime_data.override:
            raise ServiceValidationError(
                f"{self._entry.title} follows its schedule. Turn on Override to change it by hand."
            )

    async def async_set_hvac_mode(self, hvac_mode: HVACMode) -> None:
        """Set the mode: Auto, Heat, Cool (the ones the devices allow) or Off."""
        if hvac_mode not in self.hvac_modes:
            raise HomeAssistantError(f"Unsupported HVAC mode: {hvac_mode}")
        self._require_override()
        self._attr_hvac_mode = hvac_mode
        # Show the new mode at once: the devices are switched after, and the
        # A/C may take a while (its commands are paced).
        self.async_write_ha_state()
        await self._async_control()

    async def async_set_temperature(self, **kwargs: Any) -> None:
        """Set a new target temperature."""
        if (temperature := kwargs.get(ATTR_TEMPERATURE)) is None:
            return
        self._require_override()
        if (mode := kwargs.get(ATTR_HVAC_MODE)) is not None and mode in self.hvac_modes:
            self._attr_hvac_mode = HVACMode(mode)
        self._attr_native_target_temperature = float(temperature)
        self.async_write_ha_state()
        await self._async_control()

    async def async_turn_on(self) -> None:
        """Turn the thermostat on, in Auto when it can heat and cool."""
        await self.async_set_hvac_mode(self._on_mode())

    async def async_turn_off(self) -> None:
        """Turn the thermostat off."""
        await self.async_set_hvac_mode(HVACMode.OFF)

    # ----------------------------------------------------------------- state

    @property
    def hvac_action(self) -> HVACAction:
        """Report whether the relay or the A/C is heating or cooling."""
        if self._attr_hvac_mode == HVACMode.OFF:
            return HVACAction.OFF
        if self._heater and self._is_on(self._heater):
            return HVACAction.HEATING
        if self._trv_heat and any(self._trv_heating(trv) for trv in self._trvs):
            return HVACAction.HEATING
        if self._ac_owned and self._ac:
            ac_state = self.hass.states.get(self._ac)
            # An A/C that regulates itself reports whether it is heating or idle.
            reported = ac_state.attributes.get("hvac_action") if ac_state else None
            if reported in (HVACAction.HEATING, HVACAction.COOLING, HVACAction.IDLE):
                return HVACAction(reported)
            if ac_state is not None and ac_state.state == HVACMode.HEAT:
                return HVACAction.HEATING
            if ac_state is not None and ac_state.state == HVACMode.COOL:
                return HVACAction.COOLING
        return HVACAction.IDLE

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Expose the hysteresis memories and Override (restored), the schedule and the A/C."""
        if self._override_entity is None:
            self._override_entity = er.async_get(self.hass).async_get_entity_id(
                "switch", DOMAIN, f"{self._entry.entry_id}_override"
            )
        attributes: dict[str, Any] = {
            ATTR_HEAT_DEMAND: self._heat_demand,
            ATTR_OVERRIDE: self._entry.runtime_data.override,
            ATTR_OVERRIDE_ENTITY: self._override_entity,
            ATTR_SCHEDULE_SOURCE: self._schedule_source()[0],
            ATTR_SCHEDULE_MODE: self._schedule_state.get("name"),
            ATTR_SCHEDULE_COLOR: self._schedule_state.get("color"),
            ATTR_NEXT_SWITCH: self._schedule_state.get("next"),
            # The room's Away switch (restored), who set it last and when.
            ATTR_AWAY: self._entry.runtime_data.away,
            ATTR_AWAY_SOURCE: self._entry.runtime_data.away_source,
            ATTR_AWAY_SINCE: self._entry.runtime_data.away_since,
            ATTR_HEAT_ALLOWED: self._heat_allowed()[0],
            ATTR_HEAT_SOURCE: self._heat_allowed()[1],
            ATTR_SENSOR_STALE_SINCE: self._sensor_stale_since.isoformat() if self._sensor_stale_since else None,
        }
        if self._room_owners is not None and self._room_owners.owners:
            away_at, left_at = self._room_owners.away_at, self._room_owners.left_at
            attributes.update(
                {
                    ATTR_ROOM_OWNERS: self._room_owners.owners,
                    ATTR_OWNERS_HOME: self._room_owners.home(),
                    # While all owners are out and Away waits out its delay.
                    ATTR_AWAY_AT: None if away_at is None or self._entry.runtime_data.away else away_at.isoformat(),
                    ATTR_AWAY_WAITS: self._room_owners.waits_for_room and not self._entry.runtime_data.away,
                    ATTR_OWNERS_LEFT_AT: None if left_at is None or self._entry.runtime_data.away else left_at.isoformat(),
                    ATTR_OVERRIDE_REMINDER_AT: self._reminder.next_at.isoformat()
                    if self._reminder is not None and self._reminder.next_at
                    else None,
                }
            )
        if self._presence:
            attributes.update(
                {
                    ATTR_PRESENCE_SETBACK: self._setback,
                    ATTR_PRESENCE_REACTS: self._presence_reacts,
                    ATTR_PRESENCE_SETBACK_AT: self._setback_at.isoformat() if self._setback_at else None,
                    ATTR_PRESENCE_RESUME_AT: self._resume_at.isoformat() if self._resume_at else None,
                    ATTR_PRESENCE_STATE: self._presence_state,
                    ATTR_PRESENCE_SINCE: self._presence_since.isoformat() if self._presence_since else None,
                }
            )
        if self._trvs:
            attributes.update(
                {
                    ATTR_TRV_ENTITIES: list(self._trvs),
                    ATTR_TRV_HEAT: bool(self._trv_heat),
                    ATTR_TRV_SETPOINT: self._trv_setpoint() if self._trv_heat else None,
                }
            )
        if self._ifeel_used:
            attributes[ATTR_IFEEL_TEMPERATURE] = self._ifeel_value
            attributes[ATTR_IFEEL_ACTION] = self._ifeel_action
        # The A/C's state only while A/C heating or cooling is checked under Devices:
        # unchecked, the dashboard card treats the room as having no A/C.
        if self._ac and (self._ac_heat_available or self._ac_cool_available):
            attributes.update(
                {
                    ATTR_COOL_DEMAND: self._cool_demand,
                    ATTR_COOL_TARGET: self._cool_target(),
                    ATTR_AC_ENTITY: self._ac,
                    ATTR_AC_OWNED: self._ac_owned,
                    ATTR_AC_MODE: self._ac_mode,
                    ATTR_AC_RESUME_AT: self._ac_wait_until("start"),
                    ATTR_AC_STOP_AT: self._ac_wait_until("stop"),
                    ATTR_FAN_LEVEL: self._fan_level,
                    ATTR_LIGHT: self._light,
                    ATTR_OUTDOOR_TEMPERATURE: self._outdoor_temperature,
                    **self._average_attributes(),
                    ATTR_COOL_ALLOWED: self._cool_allowed()[0],
                    ATTR_COOL_SOURCE: self._cool_allowed()[1],
                }
            )
        return attributes

    def _schedule_source(self) -> tuple[str, dict[str, Any]]:
        """Return ("custom", own schedule) or ("global", the hub's schedule)."""
        options = self._entry.options
        hub = hub_entry(self.hass)
        source = "custom" if options.get(CONF_CUSTOM_SCHEDULE) and options.get(CONF_SCHEDULE) else "global"
        return source, schedule_for(options, hub.options if hub else {})

    @callback
    def _apply_schedule(self) -> None:
        """Unless Override is on, take the target and mode from the schedule.

        The period's fan level is used for the A/C also while Override is on.
        While the room is away, its away temperature stands in for the period
        in effect, until Away is turned off; not while Override is on.
        """
        _source, schedule = self._schedule_source()
        try:
            now = dt_util.now()
            if self._entry.runtime_data.away_in_effect:
                mode_id, until = away_mode(self._entry.options, schedule), None
                if mode_id not in schedule["modes"]:  # Away can't be removed; be safe
                    schedule = {**schedule, "modes": default_schedule()["modes"]}
            else:
                mode_id, until = scheduled_mode(schedule, now)
        except (KeyError, IndexError, TypeError) as err:  # stored data is validated; be safe
            _LOGGER.error("Could not read the schedule for %s: %s", self._entry.title, err)
            self._schedule_state = {}
            self._fan_level = None
            self._light = None
            self._presence_reacts = False
            return
        mode = schedule["modes"].get(mode_id) or {"name": mode_id, "temp": None, "color": None}
        self._fan_level = mode.get("fan")
        self._light = mode.get("light")
        # A target set by hand is never lowered for an empty room.
        self._presence_reacts = (
            not self._entry.runtime_data.override
            and mode.get("temp") is not None
            and reacts_to_presence(mode, mode_id)
        )
        # A period starts when the time passes the end of the previous one (not
        # at start-up). Saving a schedule that changes the current period's
        # settings starts it again too (see api.py).
        self._period_started = (
            self._period_until is not None and now >= self._period_until
        ) or self._entry.runtime_data.apply_period
        self._entry.runtime_data.apply_period = False
        self._period_until = until
        if self._entry.runtime_data.override:
            self._schedule_state = {}
            return
        if mode["temp"] is None:
            self._attr_hvac_mode = HVACMode.OFF
        else:
            self._attr_hvac_mode = self._on_mode()
            self._attr_native_target_temperature = float(mode["temp"])
        self._schedule_state = {
            "name": mode["name"],
            "color": mode["color"],
            "next": until.isoformat() if until else None,
        }

    @callback
    def _update_current_temperature(self) -> None:
        """Copy the room temperature from the sensor.

        A sensor that has reported nothing for the hub's time limit may have
        stopped working with its last value still showing. There is a
        notification then, and unless the hub setting says otherwise the value
        isn't used: the room has no temperature, as with an unavailable sensor.
        """
        state = self.hass.states.get(self._sensor)
        reading = sensor_celsius(state)
        self._sensor_stale_since = None
        # last_reported also moves when the sensor reports the same value again.
        if (
            state is not None
            and reading is not None
            and (limit := self._sensor_timeout)
            and dt_util.utcnow() - state.last_reported > limit
        ):
            self._sensor_stale_since = state.last_reported
            if self._stops_on_stale:
                reading = None
        self._attr_native_current_temperature = reading
        self._update_stale_notice()

    @property
    def _sensor_timeout(self) -> timedelta:
        """How long the room sensor may be quiet (hub setting; 0: as long as it likes)."""
        try:
            hours = float(self._hub_option(CONF_SENSOR_TIMEOUT, DEFAULT_SENSOR_TIMEOUT))
        except (TypeError, ValueError):
            hours = float(DEFAULT_SENSOR_TIMEOUT)
        return timedelta(hours=max(0.0, hours))

    @property
    def _stops_on_stale(self) -> bool:
        return self._hub_option(CONF_SENSOR_STALE_ACTION, DEFAULT_SENSOR_STALE_ACTION) == SENSOR_STALE_STOP

    @property
    def _stale_notice_id(self) -> str:
        return f"{DOMAIN}_stale_sensor_{self._entry.entry_id}"

    @callback
    def _update_stale_notice(self) -> None:
        """Show one notification while the room sensor is stale, and remove it once it reports."""
        since, stops = self._sensor_stale_since, self._stops_on_stale
        if since is None:
            self._dismiss_stale_notice()
            return
        if self._stale_notice == (since, stops):
            return  # shown already; it may have been dismissed by hand
        self._stale_notice = (since, stops)
        result = (
            "The underfloor heating and the A/C stay off until it reports again."
            if stops
            else "Its last reading is still used."
        )
        persistent_notification.async_create(
            self.hass,
            f"{self._entry.title}: the room sensor {self._sensor} last reported on "
            f"{dt_util.as_local(since):%Y-%m-%d at %H:%M}. {result}",
            title="Room sensor has stopped reporting",
            notification_id=self._stale_notice_id,
        )

    @callback
    def _dismiss_stale_notice(self) -> None:
        if self._stale_notice is not None:
            self._stale_notice = None
            persistent_notification.async_dismiss(self.hass, self._stale_notice_id)

    def _trv_heating(self, entity_id: str) -> bool:
        """The valve reports it is heating (open), or, when it reports no action, that it is in a heating mode."""
        state = self.hass.states.get(entity_id)
        if state is None or state.state in (*_INACTIVE, HVACMode.OFF):
            return False
        action = state.attributes.get("hvac_action")
        if action is not None:
            return action == HVACAction.HEATING
        return state.state in (HVACMode.HEAT, HVACMode.HEAT_COOL, HVACMode.AUTO)

    def _is_on(self, entity_id: str) -> bool:
        state = self.hass.states.get(entity_id)
        return state is not None and state.state == STATE_ON

    def _window_allows_heating(self) -> bool:
        """Closed window, or opened less than the grace time ago."""
        state = self.hass.states.get(self._window)
        if state is None:
            return False
        if state.state == STATE_OFF:
            return True
        if state.state == STATE_ON:
            open_for = (dt_util.utcnow() - state.last_changed).total_seconds()
            return open_for < self._window_grace
        return False

    def _window_open(self) -> bool:
        """The window is open (or its state is unknown), grace time or not."""
        state = self.hass.states.get(self._window)
        return state is None or state.state != STATE_OFF

    def _update_presence(self) -> None:
        """Lower the target while the room has been empty for the presence delay.

        Once someone is back, it stays lowered for the return delay.
        """
        state = self.hass.states.get(self._presence) if self._presence else None
        known = state is not None and state.state not in _INACTIVE
        now = dt_util.utcnow()
        # Just started and the sensor hasn't reported yet: go on as it last
        # showed before the restart, for a while.
        holding = (
            not known
            and self._presence_hold_until is not None
            and now < self._presence_hold_until
            and self._presence_state is not None
            and self._presence_since is not None
        )
        if known:
            self._presence_hold_until = None
            # A restart, or the sensor being unavailable for a while, makes it
            # look newly changed: while it shows what it showed before, count
            # from when it first did.
            if (
                state.state != self._presence_state
                or self._presence_since is None
                or state.last_changed < self._presence_since
            ):
                self._presence_since = state.last_changed
            self._presence_state = state.state
        reacts = self._presence_reacts and self._attr_hvac_mode != HVACMode.OFF
        self._setback, self._setback_at, self._resume_at = presence_setback(
            self._presence_state if holding else state.state if state else None,
            self._presence_since if known or holding else None,
            now,
            self._presence_setback_option,
            self._presence_delay,
            reacts,
            self._presence_return_delay,
            self._presence_lowered,
        )
        # Unavailable or unknown: not lowered for now, but whether it was is
        # kept (the sensor may be starting up). Anything else decides it.
        if known or holding or not reacts or self._presence_setback_option <= 0:
            self._presence_lowered = self._setback > 0
        # Lower it, or raise it back, right when the delay ends (the card counts
        # down to it), not at the next periodic evaluation.
        self._stop_setback_timer()
        due = self._setback_at or self._resume_at
        if due is not None:
            self._cancel_setback_timer = async_track_point_in_utc_time(
                self.hass, self._async_setback_due, due
            )

    def _presence_empty_since(self) -> datetime | None:
        """Since when this thermostat has seen the room empty, kept across restarts; None if it hasn't."""
        return self._presence_since if self._presence_state == STATE_OFF else None

    async def _async_setback_due(self, _now: datetime) -> None:
        """The room has been empty for the presence delay, or someone back for the return delay."""
        self._cancel_setback_timer = None
        await self._async_control()

    @callback
    def _stop_setback_timer(self) -> None:
        if self._cancel_setback_timer is not None:
            self._cancel_setback_timer()
            self._cancel_setback_timer = None

    def _set_target(self) -> float:
        """The target set by the schedule or by hand, before the empty room lowers it."""
        return float(self._attr_native_target_temperature or DEFAULT_TARGET_TEMP)

    def _target(self) -> float:
        """The heating target: the set target, lowered while the room is empty."""
        return max(round(self._set_target() - self._setback, 2), MIN_TEMP)

    def _cool_target(self) -> float:
        """The temperature the A/C cools to: the target in Cool mode, target + offset otherwise.

        Raised while the room is empty, by as much as the heating target is lowered.
        """
        base = self._set_target() if self._attr_hvac_mode == HVACMode.COOL else self._set_target() + self._cool_offset
        return min(round(base + self._setback, 2), MAX_TEMP)

    def _outdoor_allows(self, ac_mode: str, ac_state: State | None) -> bool:
        """In Auto, may the A/C start heating or cooling, given the outdoor temperature?

        With no outdoor sensor the room temperature alone decides. With a sensor
        that has no reading yet (after a restart, or while it is unavailable)
        and none remembered, the A/C may heat but never cool: it could be
        winter. An A/C that
        already runs in this mode for the thermostat keeps running until the
        room is comfortable, so a reading near the limit can't flap it.

        One rule holds in every mode and also stops an A/C that already cools:
        below the heating limit it is heating weather, so the A/C never cools.
        """
        outdoor = self._outdoor_decides
        if outdoor is None:
            return ac_mode != HVACMode.COOL or not self._outdoor_sensors()
        if ac_mode == HVACMode.COOL and outdoor < self._heat_below:
            return False
        if self._attr_hvac_mode != HVACMode.AUTO:
            return True
        if self._ac_owned and ac_state is not None and ac_state.state == ac_mode:
            return True
        if ac_mode == HVACMode.HEAT:
            return outdoor < self._heat_below
        limit = float(self._hub_option(CONF_AC_COOL_ABOVE, DEFAULT_AC_COOL_ABOVE))
        return outdoor > limit

    def _cooling_forbidden(self) -> bool:
        """Cooling is never right now: heating weather outside (or no reading
        from the outdoor sensor yet), or cooling isn't allowed."""
        if not self._cool_allowed()[0]:
            return True
        outdoor = self._outdoor_decides
        if outdoor is None:
            return bool(self._outdoor_sensors())
        return outdoor < self._heat_below

    def _season(self) -> str:
        return self._hub_option(CONF_SEASON, DEFAULT_SEASON)

    def _heat_allowed(self) -> tuple[bool, str]:
        """May heating run, and what decides: "switch", "outdoor" or "season"."""
        if master := self._master or self._hub_option(CONF_DEFAULT_MASTER):
            return self._is_on(master), "switch"
        if self._outdoor_sensors():
            # Before the first reading ever it could be winter: heating may run.
            return self._outdoor_heat is not False, "outdoor"
        return self._season() == SEASON_HEAT, "season"

    def _cool_allowed(self) -> tuple[bool, str]:
        """May cooling run, and what decides: "switch", "outdoor" or "season"."""
        if master := self._hub_option(CONF_COOL_MASTER):
            return self._is_on(master), "switch"
        if self._outdoor_sensors():
            return self._outdoor_cool is True, "outdoor"
        return self._season() == SEASON_COOL, "season"

    def _update_outdoor_allowed(self) -> None:
        """Heating below the heating limit and cooling above the cooling limit,
        each kept until the outdoor temperature is OUTDOOR_HYSTERESIS past it."""
        outdoor = self._outdoor_decides
        if outdoor is None:
            self._outdoor_heat = self._outdoor_cool = None
            return
        heat_below = self._heat_below
        cool_above = float(self._hub_option(CONF_AC_COOL_ABOVE, DEFAULT_AC_COOL_ABOVE))
        self._outdoor_heat = outdoor < heat_below or (
            bool(self._outdoor_heat) and outdoor < heat_below + OUTDOOR_HYSTERESIS
        )
        self._outdoor_cool = outdoor > cool_above or (
            bool(self._outdoor_cool) and outdoor > cool_above - OUTDOOR_HYSTERESIS
        )

    @property
    def _outdoor_average(self) -> float | None:
        """The average outdoor temperature, while "Use average temperature" is on and there is one."""
        if not self._hub_option(CONF_OUTDOOR_AVERAGE, False):
            return None
        tracker = outdoor_average(self.hass)
        return tracker.value if tracker is not None else None

    @property
    def _outdoor_decides(self) -> float | None:
        """The outdoor temperature that decides: the average while it is used, else the reading."""
        average = self._outdoor_average
        return average if average is not None else self._outdoor_temperature

    def _average_attributes(self) -> dict[str, Any]:
        """The average outdoor temperature, its days and since when, while it is used."""
        tracker = outdoor_average(self.hass) if self._hub_option(CONF_OUTDOOR_AVERAGE, False) else None
        if tracker is None or not tracker.days:
            return {ATTR_OUTDOOR_AVERAGE: None, ATTR_OUTDOOR_AVERAGE_DAYS: None, ATTR_OUTDOOR_AVERAGE_SINCE: None}
        return {
            ATTR_OUTDOOR_AVERAGE: tracker.value,
            ATTR_OUTDOOR_AVERAGE_DAYS: tracker.days,
            ATTR_OUTDOOR_AVERAGE_SINCE: tracker.since.isoformat() if tracker.since else None,
        }

    @property
    def _heat_below(self) -> float:
        return float(self._hub_option(CONF_AC_HEAT_BELOW, DEFAULT_AC_HEAT_BELOW))

    def _update_outdoor_temperature(self) -> None:
        """Read the outdoor sensor, or the fallback one while it has no reading.

        While neither has a reading, the last one is kept (it is also restored
        after a restart).
        """
        sensors = self._outdoor_sensors()
        if not sensors:
            self._outdoor_temperature = None
            return
        for sensor in sensors:
            if (reading := sensor_celsius(self.hass.states.get(sensor))) is not None:
                self._outdoor_temperature = reading
                return

    def _outdoor_sensors(self) -> list[str]:
        """The outdoor sensors set in the global settings: the main one first, then the fallback."""
        return [s for s in (self._hub_option(CONF_OUTDOOR), self._hub_option(CONF_OUTDOOR_FALLBACK)) if s]

    # --------------------------------------------------------------- control

    async def _async_control(self) -> None:
        """Evaluate the inputs and switch the relay and the A/C when needed."""
        async with self._control_lock:
            self._ac_commands_now = 0
            self._check_mode()
            self._apply_schedule()
            self._update_current_temperature()
            self._update_outdoor_temperature()
            self._update_outdoor_allowed()
            self._update_presence()
            temperature = self._attr_native_current_temperature
            target = self._target()
            deviation = self._deviation
            mode = self._attr_hvac_mode

            ac_state = self.hass.states.get(self._ac) if self._ac else None
            # Cooling is requested only when the A/C may cool now: in Cool or
            # Auto mode, with A/C cooling on, cooling allowed (master switch,
            # outdoor temperature or season), and the outdoor temperature allowing it.
            may_cool = (
                self._ac_cool_available
                and self._cool_allowed()[0]
                and mode in _COOLING_MODES
                and self._outdoor_allows(HVACMode.COOL, ac_state)
            )

            # Hysteresis memories; only updated while the temperature is known.
            if temperature is not None:
                lower = round(target - deviation, 2)
                upper = round(target + deviation, 2)
                self._heat_demand = temperature <= lower or (
                    temperature < upper and self._heat_demand
                )
                cool_target = self._cool_target()
                self._cool_demand = may_cool and (
                    temperature >= round(cool_target + deviation, 2)
                    or (temperature > round(cool_target - deviation, 2) and self._cool_demand)
                )
            elif not may_cool:
                self._cool_demand = False

            master_on = self._heat_allowed()[0]
            window_ok = self._window_allows_heating()
            can_heat = temperature is not None and master_on and mode in _HEATING_MODES and window_ok

            if self._heater:
                request = self._thermostat_request is None or self._is_on(self._thermostat_request)
                relay_on = self._floor_available and can_heat and request and self._heat_demand
                await self._async_switch_relay(relay_on)

            if self._trvs:
                if self._period_started:
                    # A new period: its setpoint goes to every valve again,
                    # even one changed by hand.
                    self._trv_sent = {}
                    self._trv_verify = {}
                # A valve measures for itself: it doesn't need the room sensor.
                self._trv_heat = (
                    self._trv_available and master_on and mode in _HEATING_MODES and window_ok
                )
                await self._async_drive_trvs(self._trv_heat)

            if self._ac and self._period_started:
                self._take_over_ac(ac_state)
            elif (
                self._ac
                and self._entry.runtime_data.away_in_effect
                and not self._ac_owned
                and self._ac_may_be_taken_over(ac_state)
            ):
                # An A/C started by hand (its remote or its app) while the room
                # is away is taken over at once, as at the start of a period:
                # it gets the away settings, or is switched off.
                self._take_over_ac(ac_state)

            held = self._ac_startup_hold() if self._ac else None
            if self._ac and held is None and self._after_restart and not self._ac_ready():
                held = dt_util.utcnow()  # its integration is still loading; the next evaluation checks again
            if self._ac and held is None:
                heat_ok = (
                    self._ac_heat_available
                    and can_heat
                    and self._outdoor_allows(HVACMode.HEAT, ac_state)
                )
                cool_ok = bool(may_cool and temperature is not None and window_ok)
                ac_mode: str | None = None
                if self._ac_self_regulates:
                    ac_mode = self._pick_ac_mode(heat_ok, cool_ok, temperature)
                elif heat_ok and self._heat_demand:
                    ac_mode = HVACMode.HEAT
                elif cool_ok and self._cool_demand:
                    ac_mode = HVACMode.COOL
                self._ac_mode = ac_mode
                await self._async_drive_ac(ac_state, ac_mode)
            await self._async_drive_ifeel(held is None)

            if held is None and self._ac_light and (self._ac_heat_available or self._ac_cool_available):
                await self._async_drive_light()
            if self._ac and held is None:
                self._after_restart = False

            self.async_write_ha_state()
            async_dispatcher_send(self.hass, signal_state(self._entry.entry_id))

    @property
    def _ac_self_regulates(self) -> bool:
        """The A/C stays on and regulates itself (default), or is switched on and off."""
        return self._option(CONF_AC_CONTROL, None) != AC_CONTROL_ON_OFF

    def _pick_ac_mode(self, heat_ok: bool, cool_ok: bool, temperature: float | None) -> str | None:
        """Choose heat or cool for an A/C that regulates itself.

        A new demand decides (the room dropped below the heating threshold or
        rose above the cooling one). Otherwise the A/C keeps its mode while it
        may, so it doesn't flip in the comfortable band. Starting fresh without
        a demand it heats if it may; it cools only on a cool demand.
        """
        if heat_ok and self._heat_demand:
            return HVACMode.HEAT
        if cool_ok and self._cool_demand:
            return HVACMode.COOL
        if self._ac_mode == HVACMode.HEAT and heat_ok:
            return HVACMode.HEAT
        if self._ac_mode == HVACMode.COOL and cool_ok:
            return HVACMode.COOL
        # No demand: the A/C never starts cooling without a cool demand. Above
        # the target it would have nothing to do, so it heats (idles) if it may.
        if heat_ok:
            return HVACMode.HEAT
        return None

    @callback
    def _take_over_ac(self, ac_state: State | None) -> None:
        """At the start of a schedule period, or when the A/C is started by hand
        while the room is away, apply the period's settings to the A/C.

        The setpoint and fan are sent again, even if they were changed on the
        A/C. Unless Override is on, an A/C started by hand is taken over too:
        it gets the period's mode, setpoint and fan, or is switched off when the
        room needs nothing. An A/C that isn't in use is never taken over.
        """
        self._ac_sent = {}
        self._ac_command = None
        self._light_sent = None
        self._ac_verify = {}
        if self._ac_may_be_taken_over(ac_state):
            self._ac_owned = True

    def _ac_may_be_taken_over(self, ac_state: State | None) -> bool:
        """Whether the A/C runs and the thermostat may take it over: in use, Override off."""
        return (
            self._ac_in_use
            and not self._entry.runtime_data.override
            and ac_state is not None
            and ac_state.state not in (*_INACTIVE, HVACMode.OFF)
        )

    async def _async_call(self, domain: str, service: str, data: dict[str, Any]) -> bool:
        try:
            await self.hass.services.async_call(
                domain, service, data, blocking=True, context=self._context
            )
        except HomeAssistantError as err:
            _LOGGER.error("Could not call %s.%s with %s: %s", domain, service, data, err)
            return False
        return True

    @property
    def _ac_command_delay(self) -> float:
        """Seconds to wait between two commands to the A/C (hub setting; 0: none)."""
        try:
            return max(0.0, float(self._hub_option(CONF_AC_COMMAND_DELAY, DEFAULT_AC_COMMAND_DELAY)))
        except (TypeError, ValueError):
            return float(DEFAULT_AC_COMMAND_DELAY)

    def _ac_startup_hold(self) -> datetime | None:
        """Until when A/C commands wait after a restart (None: they may go out); re-evaluate then."""
        try:
            minutes = float(self._hub_option(CONF_AC_STARTUP_DELAY, DEFAULT_AC_STARTUP_DELAY))
        except (TypeError, ValueError):
            minutes = float(DEFAULT_AC_STARTUP_DELAY)
        until = ac_hold_until(self.hass, timedelta(minutes=max(0.0, minutes)))
        if until is not None and self._cancel_startup_hold is None:

            async def _ended(_now: datetime) -> None:
                self._cancel_startup_hold = None
                await self._async_control()

            self._cancel_startup_hold = async_track_point_in_utc_time(
                self.hass, _ended, until + timedelta(seconds=1)
            )
            self.async_on_remove(self._stop_startup_hold)
        return until

    def _entity_loaded(self, entity_id: str) -> bool:
        """The entity reports a state and its integration's config entry has loaded."""
        state = self.hass.states.get(entity_id)
        if state is None or state.state in _INACTIVE:
            return False
        entry = er.async_get(self.hass).async_get(entity_id)
        if entry is None or entry.config_entry_id is None:
            return True  # not from a config entry (YAML, template): its state is all there is
        config_entry = self.hass.config_entries.async_get_entry(entry.config_entry_id)
        return config_entry is None or config_entry.state is ConfigEntryState.LOADED

    def _ac_ready(self) -> bool:
        """After a restart: the A/C is loaded. Its light doesn't hold it (see _async_drive_light)."""
        assert self._ac is not None
        return self._entity_loaded(self._ac)

    @callback
    def _stop_startup_hold(self) -> None:
        if self._cancel_startup_hold is not None:
            self._cancel_startup_hold()
            self._cancel_startup_hold = None

    async def _async_ac_call(self, domain: str, service: str, data: dict[str, Any]) -> bool:
        """Call a service on the A/C or its light, pausing after an earlier command of this evaluation."""
        if self._ac_commands_now and (delay := self._ac_command_delay):
            await asyncio.sleep(delay)
        self._ac_commands_now += 1
        return await self._async_call(domain, service, data)

    async def _async_send_checked(
        self, key: str, value: Any, sent: Any, reported: Any, fresh: bool,
        domain: str, service: str, data: dict[str, Any], watch: bool = False,
        *, device: str | None = None, verify: dict[str, tuple[Any, datetime, int]] | None = None,
        paced: bool = True,
    ) -> bool:
        """Send a setting to the A/C when needed and check that it took. Return True when it counts as sent.

        A new value is sent unless the A/C already reports it (and didn't just
        change mode). With `watch`, a value the A/C already reports is not sent
        but checked later like a sent one. A value sent before is sent again while the A/C doesn't
        report it, after AC_VERIFY_AFTER and at most AC_VERIFY_RETRIES times.

        By default for the A/C, with its pause between commands; a radiator
        valve passes its own `device` name and `verify` memory, unpaced.
        """
        now = dt_util.utcnow()
        device = device or self._ac
        verify = self._ac_verify if verify is None else verify
        pending = verify.get(key)
        if sent == value:
            if pending is None or pending[0] != value:
                return True
            if self._took(device, key, reported, value):
                del verify[key]
                return True
            if now - pending[1] < AC_VERIFY_AFTER - AC_VERIFY_SLACK:
                return True
            if pending[2] >= AC_VERIFY_RETRIES:
                _LOGGER.warning(
                    "%s still reports %s %s instead of %s after %d retries; giving up until the next period",
                    device, key, reported, value, AC_VERIFY_RETRIES,
                )
                del verify[key]
                return True
            tries = pending[2] + 1
            _LOGGER.info("%s reports %s %s instead of %s; sending it again (%d/%d)",
                         device, key, reported, value, tries, AC_VERIFY_RETRIES)
        else:
            if not fresh and reported == value:
                if watch:
                    verify[key] = (value, now, 0)
                else:
                    verify.pop(key, None)
                return True
            tries = 0
        call = self._async_ac_call if paced else self._async_call
        if not await call(domain, service, data):
            return False
        verify[key] = (value, dt_util.utcnow(), tries)
        return True

    @property
    def _default_step(self) -> float:
        """The setpoint step, in the system's unit, of a device that doesn't tell its own."""
        return 0.5 if is_celsius(self.hass) else 1.0

    def _took(self, device: str | None, key: str, reported: Any, value: Any) -> bool:
        """Whether a device reports what it was sent.

        A device that works in the other unit rounds the setpoint to its own step,
        and Home Assistant rounds what it shows: up to 1 °F off on a Fahrenheit
        system. On a Celsius one, half a °F: less than a step of 0.5 °C. A device
        with finer steps than that has to report the exact value there.
        """
        if reported == value:
            return True
        if key != ATTR_TEMPERATURE or reported is None:
            return False
        if not is_celsius(self.hass):
            return abs(reported - value) <= FAHRENHEIT_ROUNDING
        state = self.hass.states.get(device) if device else None
        step = as_number(state.attributes.get("target_temp_step")) if state else None
        return (step is None or step >= 0.5) and abs(reported - value) <= CELSIUS_ROUNDING

    def _ac_reported(self) -> dict[str, Any]:
        """The A/C's attributes as it reports them now."""
        state = self.hass.states.get(self._ac) if self._ac else None
        return dict(state.attributes) if state else {}

    async def _async_switch_relay(self, on: bool) -> None:
        """Switch the relay when its state is known and differs.

        Master not on: the relay is switched off as soon as the master turns off,
        and again whenever it is turned back on.
        """
        assert self._heater is not None
        desired = STATE_ON if on else STATE_OFF
        heater_state = self.hass.states.get(self._heater)
        if (
            heater_state is not None
            and heater_state.state in (STATE_ON, STATE_OFF)
            and heater_state.state != desired
        ):
            service = SERVICE_TURN_ON if on else SERVICE_TURN_OFF
            await self._async_call(HA_DOMAIN, service, {ATTR_ENTITY_ID: self._heater})

    async def _async_drive_trvs(self, heat: bool) -> None:
        """Set each radiator valve to heat to the setpoint, or off.

        A valve that is unavailable is left alone and retried at the next evaluation.
        """
        for trv in self._trvs:
            state = self.hass.states.get(trv)
            if state is None or state.state in _INACTIVE:
                continue
            mode, setpoint = trv_command(
                heat, to_system(self.hass, self._trv_setpoint()), dict(state.attributes),
                to_system(self.hass, TRV_FLOOR_TEMP), self._default_step,
            )
            sent = self._trv_sent.setdefault(trv, {})
            verify = self._trv_verify.setdefault(trv, {})
            entity = {ATTR_ENTITY_ID: trv}
            # The mode first: some valves restore their own setpoint for it.
            fresh = state.state != mode and sent.get("mode") != mode
            if not await self._async_send_checked(
                "mode", mode, sent.get("mode"), state.state, False,
                CLIMATE_DOMAIN, SERVICE_SET_HVAC_MODE, {**entity, ATTR_HVAC_MODE: mode},
                device=trv, verify=verify, paced=False,
            ):
                continue
            sent["mode"] = mode
            if fresh:
                sent.pop(ATTR_TEMPERATURE, None)
            if setpoint is None:
                verify.pop(ATTR_TEMPERATURE, None)
                continue
            current = self.hass.states.get(trv)
            reported = as_number(current.attributes.get(ATTR_TEMPERATURE)) if current else None
            if await self._async_send_checked(
                ATTR_TEMPERATURE, setpoint, sent.get(ATTR_TEMPERATURE), reported, False,
                CLIMATE_DOMAIN, SERVICE_SET_TEMPERATURE, {**entity, ATTR_TEMPERATURE: setpoint},
                fresh, device=trv, verify=verify, paced=False,
            ):
                sent[ATTR_TEMPERATURE] = setpoint

    @property
    def _ifeel_used(self) -> bool:
        """iFeel is on, for an A/C that is in use and regulates itself."""
        return (
            bool(self._option(CONF_IFEEL, False))
            and (self._ac_heat_available or self._ac_cool_available)
            and self._ac_self_regulates
        )

    def _ifeel_feedback(self, cooling: bool) -> Feedback:
        def number(key: str) -> float:
            return float(self._option(key, IFEEL_NUMBERS[key][0]))

        return Feedback(
            mode=self._option(CONF_IFEEL_COOL, DEFAULT_IFEEL_COOL)
            if cooling
            else self._option(CONF_IFEEL_HEAT, DEFAULT_IFEEL_HEAT),
            start=number(CONF_IFEEL_START),
            reduce=number(CONF_IFEEL_REDUCE),
            stop=number(CONF_IFEEL_STOP),
            ac_start=number(CONF_IFEEL_AC_START),
            ac_stop=number(CONF_IFEEL_AC_STOP),
        )

    async def _async_drive_ifeel(self, may_command: bool) -> None:
        """Tell the A/C which temperature to work with, while the thermostat runs it.

        Otherwise the sender isn't given one, and stops by itself.
        """
        if self._ifeel_used:
            self._ifeel_value, self._ifeel_action = await self._async_report_ifeel(may_command)
        else:
            self._ifeel_value = self._ifeel_action = None

    async def _async_report_ifeel(self, may_command: bool) -> tuple[float | None, str]:
        """Return the temperature the A/C is told, and what that makes it do (or why there is none)."""
        sender = self._entry.runtime_data.ifeel
        if sender is None:
            return None, "no_remote"
        room = self._attr_native_current_temperature
        if room is None:
            return None, "no_room"
        ac_state = self.hass.states.get(self._ac) if self._ac else None
        # The setpoint the A/C got from here: one changed on its remote is not
        # followed, or the feedback would cancel that change.
        setpoint = from_system(self.hass, self._ac_sent.get(ATTR_TEMPERATURE))
        if setpoint is not None and not is_celsius(self.hass):
            setpoint = round(setpoint * 2) / 2  # an A/C with iFeel works in °C, in whole or half degrees
        if (
            not may_command
            or self._ac_mode not in (HVACMode.HEAT, HVACMode.COOL)
            or not self._ac_owned
            or setpoint is None
            or ac_state is None
            or ac_state.state == HVACMode.OFF
        ):
            return None, "idle"
        if not sender.available:
            return None, "no_sender"

        cooling = self._ac_mode == HVACMode.COOL
        correction = float(self._option(CONF_IFEEL_CORRECTION, IFEEL_NUMBERS[CONF_IFEEL_CORRECTION][0]))
        profile = sender.profile
        value, action = report(
            room + correction,
            self._cool_target() if cooling else self._target(),
            setpoint,
            cooling,
            self._ifeel_feedback(cooling),
            profile.step,
        )
        try:
            await sender.async_report(max(profile.minimum, min(profile.maximum, value)), self._context)
        except ProfileError:  # a remote that was learned with a few temperatures only
            return None, "cannot_send"
        return sender.reported, action

    async def _async_drive_light(self) -> None:
        """Set the A/C's panel light to the period's state, once.

        Sent at the start of a period and when the A/C starts; a light that is
        unavailable, or still loading, is retried at the next evaluation.
        """
        assert self._ac_light is not None
        desired = self._light
        if desired is None or (self._light_sent == desired and "light" not in self._ac_verify):
            return
        state = self.hass.states.get(self._ac_light)
        if state is None or state.state not in (STATE_ON, STATE_OFF) or not self._entity_loaded(self._ac_light):
            return
        if await self._async_send_checked(
            "light", desired, self._light_sent, state.state, False,
            HA_DOMAIN,
            SERVICE_TURN_ON if desired == STATE_ON else SERVICE_TURN_OFF,
            {ATTR_ENTITY_ID: self._ac_light},
        ):
            self._light_sent = desired

    @callback
    def _wait_for_ac(self, kind: str, until: datetime) -> None:
        """Hold the A/C's start ("start") or stop ("stop") until then; re-evaluate then."""
        if self._ac_wait == (kind, until) and self._cancel_ac_wait is not None:
            return
        self._stop_ac_wait()
        self._ac_wait = (kind, until)
        self._cancel_ac_wait = async_track_point_in_utc_time(
            self.hass, self._async_ac_wait_ended, until + timedelta(seconds=1)
        )

    async def _async_ac_wait_ended(self, _now: datetime) -> None:
        self._cancel_ac_wait = None
        await self._async_control()

    @callback
    def _stop_ac_wait(self) -> None:
        """Forget a held start or stop: it happened, or isn't wanted any more."""
        if self._cancel_ac_wait is not None:
            self._cancel_ac_wait()
            self._cancel_ac_wait = None
        self._ac_wait = None

    def _ac_wait_until(self, kind: str) -> str | None:
        """ISO time a held start or stop of this kind happens, for the attributes."""
        if self._ac_wait is None or self._ac_wait[0] != kind:
            return None
        return self._ac_wait[1].isoformat()

    async def _async_set_ac_mode(self, ac_mode: str, ac_state: State | None = None) -> bool:
        """Set the A/C's mode, unless that was just asked for. Return False on failure.

        A mode asked for less than AC_COMMAND_RETRY ago is not sent again (the
        A/C may not have reported it yet), unless the A/C has changed its mode
        since: then it moved away from it (by itself or by hand), and it is sent now.
        """
        now = dt_util.utcnow()
        if (
            self._ac_command is not None
            and self._ac_command[0] == ac_mode
            and now - self._ac_command[1] < AC_COMMAND_RETRY
            and (ac_state is None or ac_state.last_changed <= self._ac_command[1])
        ):
            return True  # sent recently; the A/C hasn't reported it yet
        if not await self._async_ac_call(
            CLIMATE_DOMAIN, SERVICE_SET_HVAC_MODE, {ATTR_ENTITY_ID: self._ac, ATTR_HVAC_MODE: ac_mode}
        ):
            return False
        self._ac_command = (ac_mode, now)
        return True

    async def _async_drive_ac(self, ac_state: State | None, ac_mode: str | None) -> None:
        """Run the A/C in ac_mode with the right setpoint and fan, or stop it.

        An A/C that is unavailable is left alone. The A/C is switched off only
        when the thermostat switched it on (ac_owned).
        """
        assert self._ac is not None
        if ac_state is None or ac_state.state in _INACTIVE:
            return
        entity = {ATTR_ENTITY_ID: self._ac}

        if ac_mode is None:
            if self._ac_wait is not None and self._ac_wait[0] == "start":
                self._stop_ac_wait()  # no start wanted any more
            if self._ac_in_use and ac_state.state == HVACMode.COOL and self._cooling_forbidden():
                # Cooling now is never right, whoever started it (some A/Cs
                # switch themselves to cool, for example after a restart).
                # An A/C that isn't in use is left to the user.
                if not self._ac_owned:
                    _LOGGER.warning("%s is cooling while cooling isn't allowed; switching it off", self._ac)
                self._ac_owned = True
            if self._ac_owned:
                if ac_state.state != HVACMode.OFF:
                    # Compressor protection: the A/C runs at least its minimum
                    # run time, counted from when it last changed mode.
                    stop_at = ac_state.last_changed + self._ac_min_run
                    if dt_util.utcnow() < stop_at:
                        self._wait_for_ac("stop", stop_at)
                        return
                    self._stop_ac_wait()
                    # Ownership ends once the A/C reports off; a failed call is
                    # retried at the next evaluation.
                    await self._async_set_ac_mode(HVACMode.OFF, ac_state)
                    return
                self._stop_ac_wait()
                self._ac_owned = False
                self._ac_sent = {}
                self._ac_verify = {}
                self._ac_command = None
            return

        attributes = ac_state.attributes
        if (modes := attributes.get(ATTR_HVAC_MODES)) and ac_mode not in modes:
            _LOGGER.warning("%s can't %s; it supports %s", self._ac, ac_mode, ", ".join(modes))
            return
        if ac_state.state == HVACMode.OFF:
            # An open window starts nothing, even within its grace time: the
            # start would commit the A/C to its minimum run with the window
            # open. An A/C that is already running keeps going through the
            # grace time. Closing the window re-evaluates.
            if self._window_open():
                self._stop_ac_wait()
                return
            # Compressor protection: an A/C that is off starts no sooner than the
            # restart delay after it went off (by the thermostat, the window or by hand).
            resume_at = ac_state.last_changed + self._ac_restart_delay
            if dt_util.utcnow() < resume_at:
                self._wait_for_ac("start", resume_at)
                return
        self._stop_ac_wait()
        # Right after a mode change the A/C may restore its own setpoint and fan
        # for that mode, so both are sent again.
        fresh = ac_state.state != ac_mode
        if fresh:
            if not await self._async_set_ac_mode(ac_mode, ac_state):
                return
            self._light_sent = None  # many A/Cs reset their panel light when they start
            if self._ac_sent.get("mode") != ac_mode:
                self._ac_sent = {"mode": ac_mode}
        else:
            self._ac_sent["mode"] = ac_mode
        self._ac_owned = True

        # Setpoint and fan: sent when the mode changes or when they change, so
        # a change made on the A/C itself lasts until the next change here.
        setpoint = ac_setpoint(
            to_system(self.hass, self._target() if ac_mode == HVACMode.HEAT else self._cool_target()),
            attributes, self._default_step,
        )
        # The A/C's state is read again for each check: a pause may have passed.
        # After a restart, nothing is sent that the A/C already reports, even
        # with a mode change; if the A/C then restores another value for the
        # new mode, the check sends the right one.
        force = fresh and not self._after_restart
        watch = fresh and self._after_restart
        if await self._async_send_checked(
            ATTR_TEMPERATURE, setpoint, self._ac_sent.get(ATTR_TEMPERATURE),
            as_number(self._ac_reported().get(ATTR_TEMPERATURE)), force,
            CLIMATE_DOMAIN, SERVICE_SET_TEMPERATURE, {**entity, ATTR_TEMPERATURE: setpoint}, watch,
        ):
            self._ac_sent[ATTR_TEMPERATURE] = setpoint

        fan = pick_fan_mode(self._fan_level, attributes.get(ATTR_FAN_MODES))
        if fan is not None and await self._async_send_checked(
            ATTR_FAN_MODE, fan, self._ac_sent.get(ATTR_FAN_MODE),
            self._ac_reported().get(ATTR_FAN_MODE), force,
            CLIMATE_DOMAIN, SERVICE_SET_FAN_MODE, {**entity, ATTR_FAN_MODE: fan}, watch,
        ):
            self._ac_sent[ATTR_FAN_MODE] = fan
