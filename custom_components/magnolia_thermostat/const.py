"""Constants for the Magnolia Thermostat integration."""

from __future__ import annotations

from datetime import timedelta
from typing import Final

DOMAIN: Final = "magnolia_thermostat"

# The hub entry has no settings. It exists so the integration (and with it the
# sidebar panel) loads even when there are no thermostats.
CONF_ENTRY_TYPE: Final = "entry_type"
ENTRY_TYPE_HUB: Final = "hub"
HUB_UNIQUE_ID: Final = f"{DOMAIN}_hub"
HUB_TITLE: Final = "Thermostats panel"

# Hub setting: the master heat switch (input_boolean) of every thermostat that
# has none of its own. While it is set and not on, they don't heat.
CONF_DEFAULT_MASTER: Final = "default_master_entity"
# Hub setting: one input_boolean for every thermostat. While it is set and not
# on, no A/C cools.
CONF_COOL_MASTER: Final = "cool_master_entity"
# Hub setting: whether heating and cooling may run when no master switch and no
# outdoor sensor decides: heating only, cooling only, or neither.
CONF_SEASON: Final = "season"
SEASON_HEAT: Final = "heat"
SEASON_COOL: Final = "cool"
SEASON_OFF: Final = "off"
SEASONS: Final = (SEASON_HEAT, SEASON_COOL, SEASON_OFF)
DEFAULT_SEASON: Final = SEASON_HEAT
# Without a master switch the outdoor temperature allows heating below the
# heating limit and cooling above the cooling limit. Once allowed, each stays so
# until the outdoor temperature is this far past its limit, so a reading that
# hovers at a limit can't switch the heating or cooling on and off.
OUTDOOR_HYSTERESIS: Final = 0.5
# Hub settings for the A/C: the outdoor temperature sensor, and the outdoor
# temperatures that decide, in Auto mode, whether an A/C may heat or cool.
CONF_OUTDOOR: Final = "outdoor_entity"
# A second outdoor sensor (for example from a weather service), used while the
# first has no reading.
CONF_OUTDOOR_FALLBACK: Final = "outdoor_fallback_entity"
# Hub settings: decide from the average outdoor temperature over the last
# days instead of the reading of the moment (see outdoor.py).
CONF_OUTDOOR_AVERAGE: Final = "outdoor_average"
CONF_OUTDOOR_AVERAGE_DAYS: Final = "outdoor_average_days"
DEFAULT_OUTDOOR_AVERAGE_DAYS: Final = 3
MIN_OUTDOOR_AVERAGE_DAYS: Final = 1
MAX_OUTDOOR_AVERAGE_DAYS: Final = 30
CONF_AC_HEAT_BELOW: Final = "ac_heat_below"
CONF_AC_COOL_ABOVE: Final = "ac_cool_above"
# Hub setting: seconds to wait between two commands sent to an A/C (0: none).
# Cloud integrations (Gree, TCL, ...) may drop commands sent back to back.
CONF_AC_COMMAND_DELAY: Final = "ac_command_delay"
# Hub setting: minutes after Home Assistant has started during which no command
# is sent to an A/C, while the A/C integrations settle (0: none).
CONF_AC_STARTUP_DELAY: Final = "ac_startup_delay"
# Hub settings: a room sensor that has reported nothing for this many hours
# (0: any age is fine) is stale, and what happens then: its reading isn't used
# any more, or it is and there is only a notification.
CONF_SENSOR_TIMEOUT: Final = "sensor_timeout"
CONF_SENSOR_STALE_ACTION: Final = "sensor_stale_action"
SENSOR_STALE_STOP: Final = "stop"
SENSOR_STALE_NOTIFY: Final = "notify"
SENSOR_STALE_ACTIONS: Final = (SENSOR_STALE_STOP, SENSOR_STALE_NOTIFY)
DEFAULT_SENSOR_STALE_ACTION: Final = SENSOR_STALE_STOP
# Hub settings: while a room's owners are all away and it is still on Override,
# they are reminded every so many minutes (0: never), and so are the Home
# Assistant administrators unless this is off (see reminder.py).
CONF_OVERRIDE_REMINDER: Final = "override_reminder"
CONF_OVERRIDE_REMINDER_ADMINS: Final = "override_reminder_admins"
# A room's Away switch (see away.py): who set it last. Today only by hand (the
# switch, the dashboard card, an automation). A presence follower (a person,
# zone or device tracker) would set it with its own source, so a manual change
# can be told apart from it.
AWAY_SOURCE_MANUAL: Final = "manual"
AWAY_SOURCE_PRESENCE: Final = "presence"
# The schedule temperature a thermostat uses while its room is away, unless
# CONF_AWAY_TEMPERATURE names another one.
AWAY_MODE: Final = "away"
# Room owners (see away.py): the person entities of the people who use the room.
# When all of them are away, the room can turn Away on by itself (after a
# delay), and off again when one of them is back. The away temperature is the
# schedule temperature the room uses while Away is on, however it was set.
CONF_ROOM_OWNERS: Final = "room_owners"
# Whether the room turns Away on by itself when they are all away (on by
# default), after CONF_AWAY_DELAY minutes (0 = at once) and, with a presence
# sensor, once the room has been empty for CONF_PRESENCE_DELAY minutes.
CONF_AWAY_ON_LEAVE: Final = "away_on_leave"
CONF_HOME_ON_RETURN: Final = "home_on_return"
CONF_AWAY_DELAY: Final = "away_delay"  # minutes
CONF_AWAY_TEMPERATURE: Final = "away_temperature"
AWAY_KEYS: Final = (
    CONF_ROOM_OWNERS,
    CONF_AWAY_ON_LEAVE,
    CONF_HOME_ON_RETURN,
    CONF_AWAY_DELAY,
    CONF_AWAY_TEMPERATURE,
)
DEFAULT_AWAY_DELAY: Final = 0
MAX_AWAY_DELAY: Final = 30
MAX_ROOM_OWNERS: Final = 20
# The global schedule (see schedule.py), edited in the panel's Settings screen.
# A thermostat's options use the same key for its own schedule, which it follows
# instead of the global one while CONF_CUSTOM_SCHEDULE is on.
CONF_SCHEDULE: Final = "schedule"
CONF_CUSTOM_SCHEDULE: Final = "custom_schedule"
# Thermostat options kept apart from the input entities and parameters.
SCHEDULE_KEYS: Final = (CONF_CUSTOM_SCHEDULE, CONF_SCHEDULE)

CONF_AREA: Final = "area"
CONF_MASTER: Final = "master_entity"
CONF_THERMOSTAT_REQUEST: Final = "thermostat_request_entity"
CONF_WINDOW: Final = "window_entity"
# Occupancy of the room (optional): a binary sensor, on while someone is in the room.
CONF_PRESENCE: Final = "presence_entity"
# With a presence sensor: once nobody has been detected for CONF_PRESENCE_DELAY
# minutes, the heating target is lowered (and the cooling target raised) by
# CONF_PRESENCE_SETBACK °C, in the periods whose temperature reacts to room
# presence (see schedule.py). 0 °C: never. Applied live.
CONF_PRESENCE_SETBACK: Final = "presence_setback"
CONF_PRESENCE_DELAY: Final = "presence_delay"  # minutes
DEFAULT_PRESENCE_SETBACK: Final = 2.0
MIN_PRESENCE_SETBACK: Final = 0.0
MAX_PRESENCE_SETBACK: Final = 10.0
DEFAULT_PRESENCE_DELAY: Final = 10
MIN_PRESENCE_DELAY: Final = 0
MAX_PRESENCE_DELAY: Final = 120
# Once someone is detected again, how long the target stays lowered: it goes
# back only after CONF_PRESENCE_RETURN_DELAY minutes of presence (0 = at once).
CONF_PRESENCE_RETURN_DELAY: Final = "presence_return_delay"  # minutes
DEFAULT_PRESENCE_RETURN_DELAY: Final = 0
MIN_PRESENCE_RETURN_DELAY: Final = 0
MAX_PRESENCE_RETURN_DELAY: Final = 120
CONF_SENSOR: Final = "temperature_entity"
CONF_HEATER: Final = "heater_entity"  # underfloor heating relay (optional)
CONF_AC: Final = "ac_entity"  # A/C climate entity, heats and cools (optional)
# The A/C's panel light: a switch or light, set by the schedule (optional).
CONF_AC_LIGHT: Final = "ac_light_entity"
# Radiator valves (TRVs): climate entities that heat the room's radiators
# (optional, several allowed). Each regulates itself: the thermostat sets its
# mode (heat or off) and its setpoint, the target plus CONF_TRV_OFFSET.
CONF_TRVS: Final = "trv_entities"
MAX_TRVS: Final = 10
# Added to the target for the valves' setpoint: a valve measures next to its
# radiator, often warmer than the room. Applied live.
CONF_TRV_OFFSET: Final = "trv_offset"
DEFAULT_TRV_OFFSET: Final = 0.0
MIN_TRV_OFFSET: Final = -5.0
MAX_TRV_OFFSET: Final = 5.0
CONF_DEVIATION: Final = "deviation"
CONF_WINDOW_GRACE: Final = "window_grace"
# Which devices the thermostat may use. Applied live, like the parameters.
CONF_FLOOR_ENABLED: Final = "floor_enabled"
CONF_AC_HEAT_ENABLED: Final = "ac_heat_enabled"
CONF_AC_COOL_ENABLED: Final = "ac_cool_enabled"
CONF_TRV_ENABLED: Final = "trv_enabled"
DEVICE_SWITCH_KEYS: Final = (CONF_FLOOR_ENABLED, CONF_AC_HEAT_ENABLED, CONF_AC_COOL_ENABLED, CONF_TRV_ENABLED)
# How the thermostat drives the A/C. "setpoint" (default): the A/C stays on
# and regulates itself; the thermostat only sets its mode, setpoint and fan,
# which suits inverter A/Cs. "on_off": the A/C is switched on and off by the
# room sensor's hysteresis, like the underfloor relay.
CONF_AC_CONTROL: Final = "ac_control"
AC_CONTROL_SETPOINT: Final = "setpoint"
AC_CONTROL_ON_OFF: Final = "on_off"
AC_CONTROLS: Final = (AC_CONTROL_SETPOINT, AC_CONTROL_ON_OFF)
# iFeel feedback (see ifeel.py), for an A/C that regulates itself: the thermostat
# sends the temperature the A/C should work with by infrared, like the A/C's own
# remote does. Which remote (the key of a built-in one, or the id of a learned
# one), through which emitter, how often (minutes), and optionally an entity that
# shows the temperature the A/C works with. Changing one of these reloads the entry.
CONF_IFEEL: Final = "ifeel_enabled"
CONF_IFEEL_REMOTE: Final = "ifeel_remote"
CONF_IFEEL_EMITTER: Final = "ifeel_emitter"
CONF_IFEEL_INTERVAL: Final = "ifeel_interval"
CONF_IFEEL_CONFIRM: Final = "ifeel_confirm"
CONF_IFEEL_CONFIRM_MODE: Final = "ifeel_confirm_mode"
IFEEL_CONFIRM_MODES: Final = ("auto", "custom", "disabled")
DEFAULT_IFEEL_INTERVAL: Final = 2
MIN_IFEEL_INTERVAL: Final = 1
# A Gree Fairy goes back to its own sensor 11 minutes after the last report.
MAX_IFEEL_INTERVAL: Final = 9
# Hub option: the learned remotes, as {id: profile data} (see ir/protocol/profile.py).
CONF_IFEEL_REMOTES: Final = "ifeel_remotes"
# Until 0.8.7 a number of the separate Magnolia iFeel integration sent the temperature.
# Its settings and remotes are taken over once (see ifeel_remotes.py). Hub option: the
# remotes were.
LEGACY_IFEEL_DOMAIN: Final = "magnolia_ifeel"
CONF_LEGACY_IFEEL_ENTITY: Final = "ifeel_entity"
CONF_IFEEL_IMPORTED: Final = "ifeel_imported"
# How it makes the A/C reach the target. Applied live.
CONF_IFEEL_HEAT: Final = "ifeel_heat_feedback"
CONF_IFEEL_COOL: Final = "ifeel_cool_feedback"
IFEEL_FEEDBACKS: Final = ("tight", "exact")
# The Gree Fairy's margins were measured for heating only, so cooling starts exact.
DEFAULT_IFEEL_HEAT: Final = "tight"
DEFAULT_IFEEL_COOL: Final = "exact"
CONF_IFEEL_START: Final = "ifeel_start"
CONF_IFEEL_REDUCE: Final = "ifeel_reduce"
CONF_IFEEL_STOP: Final = "ifeel_stop"
CONF_IFEEL_CORRECTION: Final = "ifeel_correction"
CONF_IFEEL_AC_START: Final = "ifeel_ac_start"
CONF_IFEEL_AC_STOP: Final = "ifeel_ac_stop"
# Each number's (default, min, max, step), in °C.
IFEEL_NUMBERS: Final[dict[str, tuple[float, float, float, float]]] = {
    CONF_IFEEL_START: (0.5, 0.1, 3.0, 0.05),
    CONF_IFEEL_REDUCE: (0.25, 0.0, 3.0, 0.05),
    CONF_IFEEL_STOP: (0.5, 0.1, 3.0, 0.05),
    CONF_IFEEL_CORRECTION: (0.0, -5.0, 5.0, 0.1),
    CONF_IFEEL_AC_START: (2.0, 1.0, 5.0, 1.0),
    CONF_IFEEL_AC_STOP: (1.0, 1.0, 5.0, 1.0),
}

# In Auto mode the A/C cools to the target plus this offset, so heating and
# cooling never chase each other around one temperature.
CONF_COOL_OFFSET: Final = "cool_offset"
# Compressor protection: the A/C is started no sooner than this many minutes
# after it last went off (for example when a window closes again).
CONF_AC_RESTART_DELAY: Final = "ac_restart_delay"
# Compressor protection: once started, the A/C runs at least this many minutes
# before the thermostat switches it off.
CONF_AC_MIN_RUN: Final = "ac_min_run"

# Optional measurement inputs, shown as sensors on the thermostat's device.
# The unprefixed ones are the underfloor heating circuit's.
CONF_POWER: Final = "power_entity"
CONF_CURRENT: Final = "current_entity"
CONF_VOLTAGE: Final = "voltage_entity"
CONF_ENERGY_MONTH: Final = "energy_month_entity"
CONF_ENERGY_TODAY: Final = "energy_today_entity"
# The A/C's measurements.
CONF_AC_POWER: Final = "ac_power_entity"
CONF_AC_CURRENT: Final = "ac_current_entity"
CONF_AC_VOLTAGE: Final = "ac_voltage_entity"
CONF_AC_ENERGY_MONTH: Final = "ac_energy_month_entity"
CONF_AC_ENERGY_TODAY: Final = "ac_energy_today_entity"
# Totals of all the room's heating and cooling devices, from the user's own
# helpers (e.g. a sum of the relay's and the A/C's power). Used while
# CONF_TOTALS is on.
CONF_TOTALS: Final = "totals_enabled"
CONF_TOTAL_POWER: Final = "total_power_entity"
CONF_TOTAL_CURRENT: Final = "total_current_entity"
CONF_TOTAL_ENERGY_MONTH: Final = "total_energy_month_entity"
CONF_TOTAL_ENERGY_TODAY: Final = "total_energy_today_entity"
TOTAL_SENSOR_KEYS: Final = (
    CONF_TOTAL_POWER,
    CONF_TOTAL_CURRENT,
    CONF_TOTAL_ENERGY_MONTH,
    CONF_TOTAL_ENERGY_TODAY,
)

OPTIONAL_SENSOR_KEYS: Final = (
    CONF_POWER,
    CONF_CURRENT,
    CONF_VOLTAGE,
    CONF_ENERGY_MONTH,
    CONF_ENERGY_TODAY,
    CONF_AC_POWER,
    CONF_AC_CURRENT,
    CONF_AC_VOLTAGE,
    CONF_AC_ENERGY_MONTH,
    CONF_AC_ENERGY_TODAY,
    *TOTAL_SENSOR_KEYS,
)

# Inputs that may be left out. A thermostat needs a heating relay, an A/C or a
# radiator valve.
OPTIONAL_INPUT_KEYS: Final = (CONF_MASTER, CONF_THERMOSTAT_REQUEST, CONF_PRESENCE, CONF_HEATER, CONF_AC, CONF_AC_LIGHT, CONF_TRVS, CONF_IFEEL_REMOTE, CONF_IFEEL_EMITTER, CONF_IFEEL_CONFIRM)

# Options that name input entities. Changing one of them reloads the entry;
# changing only a parameter (deviation, window grace) is applied live.
ENTITY_KEYS: Final = (
    CONF_MASTER,
    CONF_THERMOSTAT_REQUEST,
    CONF_WINDOW,
    CONF_PRESENCE,
    CONF_SENSOR,
    CONF_HEATER,
    CONF_AC,
    CONF_AC_LIGHT,
    CONF_TRVS,
    *OPTIONAL_SENSOR_KEYS,
    # Turning the totals on or off adds or removes their sensors.
    CONF_TOTALS,
)

DEFAULT_DEVIATION: Final = 0.3
DEFAULT_WINDOW_GRACE: Final = 60  # seconds
DEFAULT_TARGET_TEMP: Final = 22.0
DEFAULT_COOL_OFFSET: Final = 2.0
DEFAULT_AC_HEAT_BELOW: Final = 20.0
DEFAULT_AC_COOL_ABOVE: Final = 18.0
DEFAULT_AC_COMMAND_DELAY: Final = 10  # seconds
MIN_AC_COMMAND_DELAY: Final = 0
MAX_AC_COMMAND_DELAY: Final = 20
DEFAULT_AC_STARTUP_DELAY: Final = 2  # minutes
MIN_AC_STARTUP_DELAY: Final = 0
MAX_AC_STARTUP_DELAY: Final = 5
DEFAULT_SENSOR_TIMEOUT: Final = 6  # hours
MIN_SENSOR_TIMEOUT: Final = 0
MAX_SENSOR_TIMEOUT: Final = 48
DEFAULT_OVERRIDE_REMINDER: Final = 60  # minutes
MIN_OVERRIDE_REMINDER: Final = 0
MAX_OVERRIDE_REMINDER: Final = 1440
# After a setpoint, fan or light command, the thermostat checks that the A/C
# reports it and sends it again, at most this many times, waiting at least
# AC_VERIFY_AFTER between checks. Once confirmed, a change made on the A/C
# itself is left alone until the next period. The thermostat is evaluated on
# whole minutes and a command may go out some seconds after one (pauses), so a
# check is due AC_VERIFY_SLACK early: every 2 minutes, not every 3.
AC_VERIFY_RETRIES: Final = 5
AC_VERIFY_AFTER: Final = timedelta(minutes=2)
AC_VERIFY_SLACK: Final = timedelta(seconds=45)
DEFAULT_AC_RESTART_DELAY: Final = 5  # minutes
MIN_AC_RESTART_DELAY: Final = 2
MAX_AC_RESTART_DELAY: Final = 60
DEFAULT_AC_MIN_RUN: Final = 2  # minutes
MIN_AC_MIN_RUN: Final = 1
MAX_AC_MIN_RUN: Final = 5

MIN_DEVIATION: Final = 0.1
MAX_DEVIATION: Final = 5.0
MIN_WINDOW_GRACE: Final = 0
MAX_WINDOW_GRACE: Final = 3600

MIN_COOL_OFFSET: Final = 0.5
MAX_COOL_OFFSET: Final = 10.0
MIN_OUTDOOR_LIMIT: Final = -30.0
MAX_OUTDOOR_LIMIT: Final = 45.0

MIN_TEMP: Final = 5.0
MAX_TEMP: Final = 35.0
TEMP_STEP: Final = 0.1

# Safety net: periodic re-evaluation, like the blueprint's time_pattern trigger.
CONTROL_INTERVAL: Final = timedelta(minutes=1)

ATTR_HEAT_DEMAND: Final = "heat_demand"
ATTR_COOL_DEMAND: Final = "cool_demand"
# A/C state on the climate entity. ac_owned (restored) is on while the thermostat
# runs the A/C: only then does it switch the A/C off again, so an A/C started by
# hand is left alone.
ATTR_AC_OWNED: Final = "ac_owned"
ATTR_AC_MODE: Final = "ac_mode"  # "heat", "cool" or None: what the thermostat wants
ATTR_AC_ENTITY: Final = "ac_entity"
# ISO time the A/C may start again after its restart delay, while it waits.
ATTR_AC_RESUME_AT: Final = "ac_resume_at"
# ISO time the A/C may be switched off after its minimum run time, while it waits.
ATTR_AC_STOP_AT: Final = "ac_stop_at"
# While iFeel is used: the temperature the A/C was told (None: none is sent), and
# what it makes the A/C do ("start", "more", "hold", "stop" or "exact"), or why
# none is sent ("idle": the thermostat doesn't run the A/C, "no_room": the room
# sensor has no reading, "no_remote": no remote that can send one is chosen,
# "no_sender": the IR emitter is missing or unavailable, "cannot_send": the remote
# wasn't taught this temperature).
ATTR_IFEEL_TEMPERATURE: Final = "ifeel_temperature"
ATTR_IFEEL_ACTION: Final = "ifeel_action"
ATTR_FAN_LEVEL: Final = "fan_level"  # the fan level of the period in effect
ATTR_LIGHT: Final = "ac_light"  # "on", "off" or None: the period's A/C panel light
ATTR_COOL_TARGET: Final = "cool_target"
# The radiator valves, whether the thermostat lets them heat now, and the
# setpoint they get then.
ATTR_TRV_ENTITIES: Final = "trv_entities"
ATTR_TRV_HEAT: Final = "trv_heat"
ATTR_TRV_SETPOINT: Final = "trv_setpoint"
ATTR_OUTDOOR_TEMPERATURE: Final = "outdoor_temperature"
# With a presence sensor: how many °C the target is lowered by now because the
# room is empty (0: not lowered), whether the period in effect reacts to room
# presence, and while the room is empty but the delay runs, when it starts (ISO).
ATTR_PRESENCE_SETBACK: Final = "presence_setback"
ATTR_PRESENCE_REACTS: Final = "presence_reacts"
ATTR_PRESENCE_SETBACK_AT: Final = "presence_setback_at"
# While the target is lowered but someone is back and the return delay runs,
# when the target goes back (ISO).
ATTR_PRESENCE_RESUME_AT: Final = "presence_resume_at"
# Kept across restarts: the presence sensor's state as the thermostat last saw
# it, and since when (ISO). A restart makes the sensor look newly changed, so
# without them the empty room's and the return delay would start over.
ATTR_PRESENCE_STATE: Final = "presence_state"
ATTR_PRESENCE_SINCE: Final = "presence_since"
# After a start, while the presence sensor is still unavailable or unknown, the
# room goes on as the sensor last showed before the restart, for at most this
# long (a sensor that never comes back then counts as someone being there).
PRESENCE_STARTUP_HOLD: Final = timedelta(minutes=30)
# While "Use average temperature" is on: the average outdoor temperature that
# decides, over how many days, and since when there is history (ISO time; later
# than the days ask while the recorder doesn't keep that much).
ATTR_OUTDOOR_AVERAGE: Final = "outdoor_average"
ATTR_OUTDOOR_AVERAGE_DAYS: Final = "outdoor_average_days"
ATTR_OUTDOOR_AVERAGE_SINCE: Final = "outdoor_average_since"
# False while heating, or cooling, may not run: the master switch is off, the
# outdoor temperature doesn't call for it, or the manual season excludes it.
ATTR_HEAT_ALLOWED: Final = "heat_allowed"
ATTR_COOL_ALLOWED: Final = "cool_allowed"
# What decides: "switch", "outdoor" or "season".
ATTR_HEAT_SOURCE: Final = "heat_source"
# When the room sensor last reported, while that is too long ago (else None).
ATTR_SENSOR_STALE_SINCE: Final = "sensor_stale_since"
ATTR_COOL_SOURCE: Final = "cool_source"
# Schedule state on the climate entity. While Override is off the schedule sets
# the target and mode, and manual changes are refused.
ATTR_OVERRIDE: Final = "override"
ATTR_OVERRIDE_ENTITY: Final = "override_entity"
ATTR_SCHEDULE_SOURCE: Final = "schedule_source"  # "global" or "custom"
ATTR_SCHEDULE_MODE: Final = "schedule_mode"  # name of the temperature in effect
ATTR_SCHEDULE_COLOR: Final = "schedule_color"
ATTR_NEXT_SWITCH: Final = "next_switch"  # ISO time of the next change, or None
ATTR_SOURCE_ENTITY: Final = "source_entity"
# The room's Away state on the climate entity (restored after a restart): on,
# who set it last and when.
ATTR_AWAY: Final = "away"
ATTR_AWAY_SOURCE: Final = "away_source"
ATTR_AWAY_SINCE: Final = "away_since"
# The room owners (person entities), those of them at home, and while all of
# them are away and Away waits out its delay, the ISO time it turns on.
ATTR_ROOM_OWNERS: Final = "room_owners"
ATTR_OWNERS_HOME: Final = "owners_home"
ATTR_AWAY_AT: Final = "away_at"
# With a presence sensor: whether Away waits for the room to be empty. And when
# the last owner left (ISO), while Away is still to be turned on, for a restart.
ATTR_AWAY_WAITS: Final = "away_waits_for_room"
ATTR_OWNERS_LEFT_AT: Final = "owners_left_at"
# While all owners are away and Override is on: when they are reminded next.
ATTR_OVERRIDE_REMINDER_AT: Final = "override_reminder_at"

# Sidebar panel
PANEL_URL_PATH: Final = "magnolia-thermostat"
PANEL_TITLE: Final = "Thermostats"
PANEL_ICON: Final = "mdi:thermostat"
PANEL_ELEMENT: Final = "magnolia-thermostat-panel"
STATIC_BASE_URL: Final = "/magnolia_thermostat_static"

# Dashboard card
CARD_ELEMENT: Final = "magnolia-thermostat-card"


# The global settings changed: the schedule, the outdoor sensor or its limits.
SIGNAL_SCHEDULE: Final = f"{DOMAIN}_schedule"


# The average outdoor temperature changed (see outdoor.py).
SIGNAL_OUTDOOR_AVERAGE: Final = f"{DOMAIN}_outdoor_average"


def signal_settings(entry_id: str) -> str:
    """Dispatcher signal sent when a thermostat's parameters change."""
    return f"{DOMAIN}_settings_{entry_id}"


def signal_state(entry_id: str) -> str:
    """Dispatcher signal sent after a thermostat re-evaluates."""
    return f"{DOMAIN}_state_{entry_id}"
