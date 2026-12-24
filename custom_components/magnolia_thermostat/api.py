"""HTTP REST API for the Thermostats sidebar panel (admin only)."""

from __future__ import annotations

from http import HTTPStatus
import json
from typing import Any

from aiohttp import web
import voluptuous as vol

from homeassistant.components.http import HomeAssistantView
from homeassistant.components.infrared import async_get_emitters
from homeassistant.config_entries import SOURCE_USER, ConfigEntry, ConfigEntryState
from homeassistant.const import CONF_NAME
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.util import dt as dt_util
from homeassistant.helpers import (
    area_registry as ar,
    device_registry as dr,
    entity_registry as er,
)

from .config_flow import OPTIONAL_SENSOR_CLASSES, device_errors, settings_schema
from .const import (
    CONF_AC,
    CONF_AC_LIGHT,
    CONF_AC_COOL_ABOVE,
    CONF_AC_HEAT_BELOW,
    CONF_AREA,
    CONF_AWAY_DELAY,
    CONF_AWAY_ON_LEAVE,
    CONF_AWAY_TEMPERATURE,
    CONF_CUSTOM_SCHEDULE,
    CONF_COOL_MASTER,
    CONF_DEFAULT_MASTER,
    CONF_SEASON,
    CONF_HEATER,
    CONF_HOME_ON_RETURN,
    CONF_IFEEL_CONFIRM,
    CONF_IFEEL_CONFIRM_MODE,
    CONF_IFEEL_EMITTER,
    CONF_IFEEL_REMOTE,
    CONF_OUTDOOR,
    CONF_OUTDOOR_AVERAGE,
    CONF_OUTDOOR_AVERAGE_DAYS,
    CONF_OUTDOOR_FALLBACK,
    CONF_ROOM_OWNERS,
    CONF_SCHEDULE,
    AWAY_KEYS,
    MAX_AWAY_DELAY,
    MAX_ROOM_OWNERS,
    SCHEDULE_KEYS,
    SIGNAL_SCHEDULE,
    CONF_MASTER,
    CONF_PRESENCE,
    CONF_SENSOR,
    CONF_THERMOSTAT_REQUEST,
    CONF_TRVS,
    CONF_WINDOW,
    MAX_TRVS,
    DEFAULT_AC_COOL_ABOVE,
    DEFAULT_SEASON,
    SEASONS,
    DEFAULT_AC_HEAT_BELOW,
    DOMAIN,
    DEFAULT_OUTDOOR_AVERAGE_DAYS,
    MAX_OUTDOOR_AVERAGE_DAYS,
    MAX_OUTDOOR_LIMIT,
    MIN_OUTDOOR_AVERAGE_DAYS,
    MIN_OUTDOOR_LIMIT,
    CONF_AC_COMMAND_DELAY,
    CONF_AC_STARTUP_DELAY,
    DEFAULT_AC_STARTUP_DELAY,
    MIN_AC_STARTUP_DELAY,
    MAX_AC_STARTUP_DELAY,
    CONF_SENSOR_STALE_ACTION,
    CONF_SENSOR_TIMEOUT,
    DEFAULT_SENSOR_STALE_ACTION,
    DEFAULT_SENSOR_TIMEOUT,
    CONF_OVERRIDE_REMINDER,
    CONF_OVERRIDE_REMINDER_ADMINS,
    DEFAULT_OVERRIDE_REMINDER,
    MAX_OVERRIDE_REMINDER,
    MIN_OVERRIDE_REMINDER,
    MAX_SENSOR_TIMEOUT,
    MIN_SENSOR_TIMEOUT,
    SENSOR_STALE_ACTIONS,
    DEFAULT_AC_COMMAND_DELAY,
    MIN_AC_COMMAND_DELAY,
    MAX_AC_COMMAND_DELAY,
    OPTIONAL_INPUT_KEYS,
    OPTIONAL_SENSOR_KEYS,
)
from .devices import confirmation_mode, normalize_confirmation
from .data import hub_entry, is_hub, thermostat_entries
from .ifeel_api import async_register_ifeel_api, ifeel_state
from .ifeel_remotes import usable_remotes
from .away import room_owners
from .schedule import (
    away_mode,
    copy_overrides,
    current_period,
    default_schedule,
    schedule_for,
    validate_schedule,
    global_modes,
    global_profiles,
    normalize_profiles,
    MODE_OFF,
    remap_segs,
)

# Which entities may be chosen for each input: (domains, required device class).
INPUT_FILTERS: dict[str, tuple[tuple[str, ...], str | None]] = {
    CONF_MASTER: (("input_boolean",), None),
    CONF_THERMOSTAT_REQUEST: (("binary_sensor",), None),
    CONF_WINDOW: (("binary_sensor",), None),
    CONF_PRESENCE: (("binary_sensor",), None),
    CONF_SENSOR: (("sensor",), "temperature"),
    CONF_HEATER: (("switch", "light"), None),
    CONF_AC: (("climate",), None),
    CONF_AC_LIGHT: (("switch", "light"), None),
    CONF_IFEEL_CONFIRM: (("climate", "sensor"), "temperature"),
    **{
        key: (("sensor",), device_class.value)
        for key, device_class in OPTIONAL_SENSOR_CLASSES.items()
    },
}


# Units that identify a sensor with no device class, such as a "Combine the
# state of several sensors" helper or a template sensor: a sum of the room's
# power sensors is in W, but often declares no device class.
DEVICE_CLASS_UNITS: dict[str, frozenset[str]] = {
    "power": frozenset({"mW", "W", "kW", "MW", "GW", "TW", "BTU/h"}),
    "current": frozenset({"mA", "A"}),
    "voltage": frozenset({"µV", "mV", "V", "kV", "MV"}),
    "energy": frozenset(
        {"mWh", "Wh", "kWh", "MWh", "GWh", "TWh", "cal", "kcal", "Mcal", "Gcal", "J", "kJ", "MJ", "GJ"}
    ),
    "temperature": frozenset({"°C", "°F", "K"}),
}


def matches_device_class(state: Any, device_class: str | None) -> bool:
    """Whether a state fits an input that needs this device class.

    A sensor with the device class fits. So does one without any device class
    whose unit belongs to that class, and a climate entity shows a temperature.
    """
    if not device_class or (device_class == "temperature" and state.domain == "climate"):
        return True
    actual = state.attributes.get("device_class")
    if actual == device_class:
        return True
    unit = state.attributes.get("unit_of_measurement")
    return actual is None and unit in DEVICE_CLASS_UNITS.get(device_class, ())


# Entities offered for the global settings (not thermostat options).
SETTINGS_FILTERS: dict[str, tuple[tuple[str, ...], str | None]] = {
    CONF_OUTDOOR: (("sensor",), "temperature"),
    CONF_OUTDOOR_FALLBACK: (("sensor",), "temperature"),
    CONF_COOL_MASTER: (("input_boolean",), None),
}

# Entities offered as radiator valves (a list, validated on its own).
TRV_FILTERS: dict[str, tuple[tuple[str, ...], str | None]] = {
    CONF_TRVS: (("climate",), None),
}

# Entities offered as room owners (a list, validated on its own).
OWNER_FILTERS: dict[str, tuple[tuple[str, ...], str | None]] = {
    CONF_ROOM_OWNERS: (("person",), None),
}


def has_tracking_device(state: Any) -> bool:
    """Whether a person entity has at least one device tracker."""
    if state.domain != "person":
        return True
    trackers = state.attributes.get("device_trackers")
    return isinstance(trackers, list) and len(trackers) > 0

# Messages for the config flow's device errors.
DEVICE_ERRORS = {
    "no_device": "Choose a heating relay, an A/C, or both",
    "own_thermostat": "The A/C can't be one of these thermostats",
    "ac_already_configured": "This A/C is already controlled by another thermostat",
    "trv_own_thermostat": "A radiator valve can't be one of these thermostats",
    "trv_is_ac": "A radiator valve can't also be the room's A/C",
    "trv_already_configured": "A radiator valve is already controlled by another thermostat or used as its A/C",
    "ifeel_no_remote": "iFeel needs a remote: choose which one the A/C understands",
    "ifeel_bad_remote": "This remote can't tell an A/C the room temperature. Choose another one",
    "ifeel_no_confirmation": "Choose a confirmation entity, or use automatic or disabled confirmation",
    "ifeel_no_emitter": "iFeel needs an IR emitter that the A/C can receive",
    "ifeel_already_configured": "Another thermostat already sends this kind of report through this IR emitter. "
    "The A/Cs would receive each other's temperature",
}


def async_register_api(hass: HomeAssistant) -> None:
    """Register the REST views used by the sidebar panel."""
    hass.http.register_view(ThermostatStateView(hass))
    hass.http.register_view(ThermostatsView(hass))
    hass.http.register_view(ThermostatDetailView(hass))
    hass.http.register_view(SettingsView(hass))
    async_register_ifeel_api(hass)


def _renumber(
    overrides: list[dict[str, Any]],
    old: list[dict[str, Any]],
    new: list[dict[str, Any]],
    replacements: dict[str, str],
) -> list[dict[str, Any]]:
    """Return overrides that number the profiles in `old` with their numbers in `new`.

    Profiles are matched by id: an override of a deleted profile follows its
    replacement, or the locked "All day off" profile when none was given.
    """
    index = {p["id"]: i for i, p in enumerate(new)}
    fallback = next(i for i, p in enumerate(new) if p.get("locked"))

    def new_index(p: int) -> int:
        if not 0 <= p < len(old):
            return fallback
        pid = old[p].get("id")
        if pid in index:
            return index[pid]
        return index.get(replacements.get(pid, ""), fallback)

    return [{**o, "p": new_index(o["p"])} for o in overrides]


def _remap_custom(
    options: Any,
    old: list[dict[str, Any]],
    new: list[dict[str, Any]],
    replacements: dict[str, str],
    modes: dict[str, Any],
) -> Any:
    """Bring a custom schedule in line with the global temperatures and profiles.

    Periods of a deleted temperature become Off, as they do in the global
    schedule. Its overrides follow the profiles (see _renumber).
    """
    custom = options.get(CONF_SCHEDULE)
    if not isinstance(custom, dict) or "profiles" in custom or "modes" in custom:
        return options
    gone = {g["m"]: MODE_OFF for day in custom.get("days", []) for g in day if g["m"] not in modes}
    days = [remap_segs(day, gone) for day in custom.get("days", [])] if gone else custom.get("days")
    overrides = _renumber(custom.get("overrides", []), old, new, replacements)
    if overrides == custom.get("overrides", []) and days == custom.get("days"):
        return options
    return {**options, CONF_SCHEDULE: {**custom, "days": days, "overrides": overrides}}


def _global_overrides(hub_options: Any) -> list[dict[str, Any]]:
    """Return the global overrides."""
    return (hub_options.get(CONF_SCHEDULE) or {}).get("overrides", [])


def _copy_overrides(
    entry: ConfigEntry,
    options: Any,
    before: list[dict[str, Any]],
    after: list[dict[str, Any]],
    everything: bool,
) -> Any:
    """Copy the changed global overrides, or every one, to a thermostat's own schedule.

    Also while Custom schedule is off: its schedule stays saved for when it is
    turned on again. `options` are its options after _remap_custom.
    """
    custom = options.get(CONF_SCHEDULE)
    if not isinstance(custom, dict) or "profiles" in custom or "modes" in custom:
        return options
    mine = custom.get("overrides", [])
    try:
        overrides = copy_overrides(mine, before, after, dt_util.now().date(), everything)
    except ValueError as err:
        raise _BadRequest(f"Could not copy the overrides to {entry.title}: {err}") from err
    if overrides == mine:
        return options
    return {**options, CONF_SCHEDULE: {**custom, "overrides": overrides}}


def _rebind(
    entry: ConfigEntry,
    old_options: Any,
    new_options: Any,
    old_hub: Any,
    new_hub: Any,
) -> None:
    """Re-apply the current period to a thermostat whose schedule settings changed.

    When the period in effect now gets another temperature, target, fan or
    light, the thermostat applies it as if it had just started, so the A/C gets
    the new setpoint, fan and light even if they were changed on it by hand.
    Override is left as it is. While the room is away, the same goes for its
    away temperature. Called before the options are saved; the
    thermostat picks this up at its next evaluation.
    """
    if entry.state is not ConfigEntryState.LOADED:
        return
    now = dt_util.now()
    away = entry.runtime_data.away_in_effect
    try:
        old_schedule, new_schedule = schedule_for(old_options, old_hub), schedule_for(new_options, new_hub)
        # While the room is away, its away temperature is in effect.
        before = current_period(old_schedule, now, away_mode(old_options, old_schedule) if away else None)
        after = current_period(new_schedule, now, away_mode(new_options, new_schedule) if away else None)
    except (KeyError, IndexError, TypeError):  # stored data is validated; be safe
        before, after = None, ()
    if before != after:
        entry.runtime_data.apply_period = True


class _BadRequest(Exception):
    """Raised when a request is invalid; the message is shown to the user."""


class _ThermostatView(HomeAssistantView):
    """Base view: admin-only, with JSON helpers."""

    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    def _admin_error(self, request: web.Request) -> web.Response | None:
        """Return a 403 response if the requesting user is not an admin."""
        user = request.get("hass_user")
        if user is None or not user.is_admin:
            return self.json_message("Admin access required", HTTPStatus.FORBIDDEN)
        return None

    @staticmethod
    async def _read_body(request: web.Request) -> dict[str, Any]:
        """Parse the request body as a JSON object."""
        try:
            body = await request.json()
        except (ValueError, json.JSONDecodeError) as err:
            raise _BadRequest("Invalid JSON body") from err
        if not isinstance(body, dict):
            raise _BadRequest("JSON body must be an object")
        return body

    def _entry(self, entry_id: str) -> ConfigEntry:
        entry = self.hass.config_entries.async_get_entry(entry_id)
        if entry is None or entry.domain != DOMAIN or is_hub(entry):
            raise _BadRequest("Thermostat not found")
        return entry

    def _validate_name(self, value: Any) -> str:
        if not isinstance(value, str) or not value.strip():
            raise _BadRequest("A name is required")
        return value.strip()

    def _validate_area(self, value: Any) -> str | None:
        if value in (None, ""):
            return None
        if not isinstance(value, str) or ar.async_get(self.hass).async_get_area(value) is None:
            raise _BadRequest("Unknown area")
        return value

    def _validate_options(
        self, raw: dict[str, Any], exclude_entry_id: str | None = None
    ) -> dict[str, Any]:
        """Validate a full set of options, as the config flow would.

        An optional input given as "" or null (or no radiator valves) is removed.
        """
        # Older API clients may still send only the confirmation entity.
        if CONF_IFEEL_CONFIRM_MODE not in raw and CONF_IFEEL_CONFIRM in raw:
            raw = {**raw, CONF_IFEEL_CONFIRM_MODE: confirmation_mode(raw)}
        raw = {
            key: value
            for key, value in raw.items()
            if not (key in (*OPTIONAL_INPUT_KEYS, *OPTIONAL_SENSOR_KEYS) and value in ("", None, []))
        }
        if CONF_TRVS in raw:
            raw[CONF_TRVS] = self._validate_trvs(raw[CONF_TRVS])
        entry = self.hass.config_entries.async_get_entry(exclude_entry_id) if exclude_entry_id else None
        saved = entry.options if entry else {}
        emitter = raw.get(CONF_IFEEL_EMITTER)
        # A saved one may be missing for now.
        if emitter and emitter != saved.get(CONF_IFEEL_EMITTER) and emitter not in async_get_emitters(self.hass):
            raise _BadRequest(f"{emitter} is not an IR emitter")
        remote = raw.get(CONF_IFEEL_REMOTE)
        if remote and remote != saved.get(CONF_IFEEL_REMOTE) and remote not in usable_remotes(self.hass):
            raise _BadRequest(DEVICE_ERRORS["ifeel_bad_remote"])
        try:
            options = settings_schema(self.hass, saved)(raw)
        except vol.Invalid as err:
            raise _BadRequest(f"Invalid settings: {err}") from err

        options = normalize_confirmation(options)
        for key, (domains, device_class) in INPUT_FILTERS.items():
            if key not in options:
                continue  # an optional sensor that is not set
            entity_id: str = options[key]
            if entity_id.split(".", 1)[0] not in domains:
                raise _BadRequest(f"{entity_id} must be a {' or '.join(domains)} entity")
            state = self.hass.states.get(entity_id)
            if state is None:
                raise _BadRequest(f"{entity_id} does not exist")
            if not matches_device_class(state, device_class):
                raise _BadRequest(f"{entity_id} is not a {device_class} sensor")

        # One thermostat per relay and per A/C: two controllers would fight.
        for other in thermostat_entries(self.hass):
            if other.entry_id == exclude_entry_id:
                continue
            for key in (CONF_HEATER, CONF_AC):
                if options.get(key) and other.options.get(key) == options[key]:
                    raise _BadRequest(f"{options[key]} is already controlled by {other.title}")
        if errors := device_errors(self.hass, options, exclude_entry_id):
            raise _BadRequest(DEVICE_ERRORS.get(next(iter(errors.values())), "Invalid devices"))
        return options

    def _validate_trvs(self, value: Any) -> list[str]:
        """Radiator valves: a list of existing climate entities, each once."""
        if not isinstance(value, list) or not all(isinstance(e, str) for e in value):
            raise _BadRequest(f"'{CONF_TRVS}' must be a list of entity ids")
        trvs = list(dict.fromkeys(e.strip() for e in value if e.strip()))
        if len(trvs) > MAX_TRVS:
            raise _BadRequest(f"At most {MAX_TRVS} radiator valves are allowed")
        for entity_id in trvs:
            if entity_id.split(".", 1)[0] != "climate":
                raise _BadRequest(f"{entity_id} must be a climate entity")
            if self.hass.states.get(entity_id) is None:
                raise _BadRequest(f"{entity_id} does not exist")
        return trvs

    def _validate_schedule_options(self, raw: dict[str, Any]) -> dict[str, Any]:
        """Validate a thermostat's own schedule and whether it is used.

        Its periods use the global temperatures and its overrides the global
        day profiles; it keeps none of its own.
        """
        out: dict[str, Any] = {}
        if raw.get(CONF_SCHEDULE) is not None:
            hub = hub_entry(self.hass)
            hub_options = hub.options if hub else {}
            shared = {"modes": global_modes(hub_options), "profiles": global_profiles(hub_options)}
            try:
                out[CONF_SCHEDULE] = validate_schedule(raw[CONF_SCHEDULE], shared)
            except ValueError as err:
                raise _BadRequest(str(err)) from err
        custom = raw.get(CONF_CUSTOM_SCHEDULE, False)
        if not isinstance(custom, bool):
            raise _BadRequest("'custom_schedule' must be true or false")
        if custom and CONF_SCHEDULE not in out:
            raise _BadRequest("A custom schedule needs a schedule")
        out[CONF_CUSTOM_SCHEDULE] = custom
        return out

    def _validate_away_options(
        self, raw: dict[str, Any], saved: Any, schedule: dict[str, Any]
    ) -> dict[str, Any]:
        """Validate the room owners, what they do to Away, and the away temperature.

        An owner must be a person entity. One already saved is kept even when
        it no longer exists, so the others can still be changed. The away
        temperature must be one of the temperatures of `schedule`, the one the
        thermostat follows; "" or null means the schedule's Away temperature.
        """
        out: dict[str, Any] = {}
        owners = raw.get(CONF_ROOM_OWNERS) or []
        if not isinstance(owners, list) or not all(isinstance(o, str) for o in owners):
            raise _BadRequest("'room_owners' must be a list of person entities")
        if len(owners) > MAX_ROOM_OWNERS:
            raise _BadRequest(f"At most {MAX_ROOM_OWNERS} room owners are allowed")
        known = room_owners(saved)
        for owner in owners:
            if owner.split(".", 1)[0] != "person":
                raise _BadRequest(f"{owner} is not a person")
            if owner not in known:
                state = self.hass.states.get(owner)
                if state is None:
                    raise _BadRequest(f"{owner} does not exist")
                if not has_tracking_device(state):
                    raise _BadRequest(f"{owner} has no tracking device")
        if owners:
            out[CONF_ROOM_OWNERS] = list(dict.fromkeys(owners))
        for key in (CONF_AWAY_ON_LEAVE, CONF_HOME_ON_RETURN):
            value = raw.get(key, True)
            if not isinstance(value, bool):
                raise _BadRequest(f"'{key}' must be true or false")
            out[key] = value
        delay = raw.get(CONF_AWAY_DELAY, 0)
        if isinstance(delay, bool) or not isinstance(delay, (int, float)) or delay != int(delay):
            raise _BadRequest("The away delay must be a whole number of minutes")
        if not 0 <= delay <= MAX_AWAY_DELAY:
            raise _BadRequest(f"The away delay must be between 0 and {MAX_AWAY_DELAY} minutes")
        out[CONF_AWAY_DELAY] = int(delay)
        temperature = raw.get(CONF_AWAY_TEMPERATURE)
        # A saved one the schedule no longer has (it was removed) is dropped.
        if temperature not in (None, "") and not (
            temperature == saved.get(CONF_AWAY_TEMPERATURE) and temperature not in schedule.get("modes", {})
        ):
            if not isinstance(temperature, str) or temperature not in schedule.get("modes", {}):
                raise _BadRequest("The away temperature is not one of the schedule's temperatures")
            out[CONF_AWAY_TEMPERATURE] = temperature
        return out

    def _bad(self, err: _BadRequest) -> web.Response:
        return self.json_message(str(err), HTTPStatus.BAD_REQUEST)


class ThermostatStateView(_ThermostatView):
    """Return all thermostats, the entities each input may use, and the areas."""

    url = "/api/magnolia_thermostat/state"
    name = "api:magnolia_thermostat:state"

    async def get(self, request: web.Request) -> web.Response:
        if (err := self._admin_error(request)) is not None:
            return err
        ent_reg = er.async_get(self.hass)
        dev_reg = dr.async_get(self.hass)

        thermostats: list[dict[str, Any]] = []
        for entry in thermostat_entries(self.hass):
            device = dev_reg.async_get_device_by_identifier((DOMAIN, entry.entry_id), entry.entry_id)
            entities: dict[str, str] = {}
            for reg in er.async_entries_for_config_entry(ent_reg, entry.entry_id):
                key = reg.unique_id.removeprefix(f"{entry.entry_id}_")
                entities["climate" if reg.domain == "climate" else key] = reg.entity_id
            thermostats.append(
                {
                    "entry_id": entry.entry_id,
                    "title": entry.title,
                    "loaded": entry.state is ConfigEntryState.LOADED,
                    "device_id": device.id if device else None,
                    "area_id": device.area_id if device else None,
                    "entities": entities,
                    "options": dict(entry.options),
                }
            )
        thermostats.sort(key=lambda t: t["title"].lower())

        filters = {**INPUT_FILTERS, **TRV_FILTERS, **SETTINGS_FILTERS, **OWNER_FILTERS}
        candidates: dict[str, list[dict[str, str]]] = {key: [] for key in filters}
        for state in self.hass.states.async_all():
            reg = ent_reg.async_get(state.entity_id)
            if reg is not None and reg.platform == DOMAIN:
                continue  # never offer this integration's own entities
            for key, (domains, device_class) in filters.items():
                if state.domain not in domains:
                    continue
                if not has_tracking_device(state):
                    continue  # a person with no device tracker can't be followed
                if not matches_device_class(state, device_class):
                    continue
                candidates[key].append(
                    {
                        "entity_id": state.entity_id,
                        "name": state.attributes.get("friendly_name", state.entity_id),
                    }
                )
        for items in candidates.values():
            items.sort(key=lambda c: c["entity_id"])

        areas = sorted(
            (
                {"area_id": area.id, "name": area.name}
                for area in ar.async_get(self.hass).async_list_areas()
            ),
            key=lambda a: a["name"].lower(),
        )
        hub = hub_entry(self.hass)
        options = hub.options if hub else {}
        settings = {
            CONF_DEFAULT_MASTER: options.get(CONF_DEFAULT_MASTER),
            CONF_COOL_MASTER: options.get(CONF_COOL_MASTER),
            CONF_SEASON: options.get(CONF_SEASON, DEFAULT_SEASON),
            CONF_SCHEDULE: normalize_profiles(options.get(CONF_SCHEDULE) or default_schedule()),
            CONF_OUTDOOR: options.get(CONF_OUTDOOR),
            CONF_OUTDOOR_FALLBACK: options.get(CONF_OUTDOOR_FALLBACK),
            CONF_OUTDOOR_AVERAGE: bool(options.get(CONF_OUTDOOR_AVERAGE, False)),
            CONF_OUTDOOR_AVERAGE_DAYS: options.get(CONF_OUTDOOR_AVERAGE_DAYS, DEFAULT_OUTDOOR_AVERAGE_DAYS),
            CONF_AC_HEAT_BELOW: options.get(CONF_AC_HEAT_BELOW, DEFAULT_AC_HEAT_BELOW),
            CONF_AC_COOL_ABOVE: options.get(CONF_AC_COOL_ABOVE, DEFAULT_AC_COOL_ABOVE),
            CONF_AC_COMMAND_DELAY: options.get(CONF_AC_COMMAND_DELAY, DEFAULT_AC_COMMAND_DELAY),
            CONF_AC_STARTUP_DELAY: options.get(CONF_AC_STARTUP_DELAY, DEFAULT_AC_STARTUP_DELAY),
            CONF_SENSOR_TIMEOUT: options.get(CONF_SENSOR_TIMEOUT, DEFAULT_SENSOR_TIMEOUT),
            CONF_SENSOR_STALE_ACTION: options.get(CONF_SENSOR_STALE_ACTION, DEFAULT_SENSOR_STALE_ACTION),
            CONF_OVERRIDE_REMINDER: options.get(CONF_OVERRIDE_REMINDER, DEFAULT_OVERRIDE_REMINDER),
            CONF_OVERRIDE_REMINDER_ADMINS: options.get(CONF_OVERRIDE_REMINDER_ADMINS, True),
        }
        return self.json(
            {
                "thermostats": thermostats,
                "candidates": candidates,
                "areas": areas,
                "settings": settings,
                "ifeel": ifeel_state(self.hass),
            }
        )


class ThermostatsView(_ThermostatView):
    """Create a thermostat."""

    url = "/api/magnolia_thermostat/thermostats"
    name = "api:magnolia_thermostat:thermostats"

    async def post(self, request: web.Request) -> web.Response:
        if (err := self._admin_error(request)) is not None:
            return err
        try:
            body = await self._read_body(request)
            name = self._validate_name(body.get("name"))
            area_id = self._validate_area(body.get("area_id"))
            raw = body.get("options")
            if not isinstance(raw, dict):
                raise _BadRequest("'options' must be an object")
            options = self._validate_options(raw)
        except _BadRequest as bad:
            return self._bad(bad)

        user_input: dict[str, Any] = {CONF_NAME: name, **options}
        if area_id:
            user_input[CONF_AREA] = area_id
        result = await self.hass.config_entries.flow.async_init(
            DOMAIN, context={"source": SOURCE_USER}, data=user_input
        )
        if result["type"] is not FlowResultType.CREATE_ENTRY:
            return self.json_message(
                f"Could not create the thermostat ({result.get('reason', 'unknown')})",
                HTTPStatus.BAD_REQUEST,
            )
        return self.json({"entry_id": result["result"].entry_id})


class ThermostatDetailView(_ThermostatView):
    """Change or delete a thermostat."""

    url = "/api/magnolia_thermostat/thermostats/{entry_id}"
    name = "api:magnolia_thermostat:thermostat_detail"

    async def patch(self, request: web.Request, entry_id: str) -> web.Response:
        if (err := self._admin_error(request)) is not None:
            return err
        try:
            entry = self._entry(entry_id)
            body = await self._read_body(request)
            name = self._validate_name(body["name"]) if "name" in body else None
            area_change = "area_id" in body
            area_id = self._validate_area(body.get("area_id")) if area_change else None
            options = None
            if "options" in body:
                raw = body["options"]
                if not isinstance(raw, dict):
                    raise _BadRequest("'options' must be an object")
                merged = {**entry.options, **raw}
                if CONF_IFEEL_CONFIRM in raw and CONF_IFEEL_CONFIRM_MODE not in raw:
                    # An explicit legacy override (including clearing it).
                    merged.pop(CONF_IFEEL_CONFIRM_MODE, None)
                    merged[CONF_IFEEL_CONFIRM_MODE] = confirmation_mode(merged)
                # The schedule and room owner options are not part of the settings schema.
                schedule_options = {k: merged.pop(k) for k in SCHEDULE_KEYS if k in merged}
                away_options = {k: merged.pop(k) for k in AWAY_KEYS if k in merged}
                options = self._validate_options(merged, exclude_entry_id=entry.entry_id)
                options.update(self._validate_schedule_options(schedule_options))
                hub = hub_entry(self.hass)
                schedule = schedule_for(options, hub.options if hub else {})
                options.update(self._validate_away_options(away_options, entry.options, schedule))
        except _BadRequest as bad:
            return self._bad(bad)

        dev_reg = dr.async_get(self.hass)
        device = dev_reg.async_get_device_by_identifier((DOMAIN, entry.entry_id), entry.entry_id)
        if device is not None and (name is not None or area_change):
            changes: dict[str, Any] = {}
            if name is not None:
                changes["name"] = name
            if area_change:
                changes["area_id"] = area_id
            dev_reg.async_update_device(device.id, **changes)

        # One update, so the entry reloads at most once. The update listener
        # reloads only when an input entity changed.
        entry_changes: dict[str, Any] = {}
        if name is not None and name != entry.title:
            entry_changes["title"] = name
        if options is not None and options != dict(entry.options):
            entry_changes["options"] = options
        if entry_changes:
            if "options" in entry_changes:
                hub = hub_entry(self.hass)
                hub_options = hub.options if hub else {}
                _rebind(entry, entry.options, options, hub_options, hub_options)
            self.hass.config_entries.async_update_entry(entry, **entry_changes)
        return self.json({"ok": True})

    async def delete(self, request: web.Request, entry_id: str) -> web.Response:
        if (err := self._admin_error(request)) is not None:
            return err
        try:
            entry = self._entry(entry_id)
        except _BadRequest as bad:
            return self._bad(bad)
        await self.hass.config_entries.async_remove(entry.entry_id)
        return self.json({"ok": True})


class SettingsView(_ThermostatView):
    """Change the integration-wide settings, kept in the hub entry's options."""

    url = "/api/magnolia_thermostat/settings"
    name = "api:magnolia_thermostat:settings"

    async def patch(self, request: web.Request) -> web.Response:
        if (err := self._admin_error(request)) is not None:
            return err
        try:
            hub = hub_entry(self.hass)
            if hub is None:
                raise _BadRequest("The Thermostats panel hub is not set up")
            body = await self._read_body(request)
            options = dict(hub.options)
            for key in (CONF_DEFAULT_MASTER, CONF_COOL_MASTER):
                if key not in body:
                    continue
                value = body[key]
                if value in (None, ""):
                    options.pop(key, None)
                else:
                    if not isinstance(value, str) or value.split(".", 1)[0] != "input_boolean":
                        raise _BadRequest(f"{value} must be an input_boolean entity")
                    if self.hass.states.get(value) is None:
                        raise _BadRequest(f"{value} does not exist")
                    options[key] = value
            # Deleted profile id -> the id of the profile that replaces it.
            replacements = body.get("profile_replacements") or {}
            if not isinstance(replacements, dict) or not all(
                isinstance(k, str) and isinstance(v, str) for k, v in replacements.items()
            ):
                raise _BadRequest("'profile_replacements' must map profile ids to profile ids")
            if CONF_SCHEDULE in body:
                try:
                    options[CONF_SCHEDULE] = validate_schedule(body[CONF_SCHEDULE])
                except ValueError as err:
                    raise _BadRequest(str(err)) from err
            # Copy every coming global override to the custom schedules, not only the changed ones.
            copy_all = body.get("copy_overrides", False)
            if not isinstance(copy_all, bool):
                raise _BadRequest("'copy_overrides' must be true or false")
            if CONF_SEASON in body:
                if body[CONF_SEASON] not in SEASONS:
                    raise _BadRequest(f"'{CONF_SEASON}' must be one of {', '.join(SEASONS)}")
                options[CONF_SEASON] = body[CONF_SEASON]
            if CONF_SENSOR_STALE_ACTION in body:
                if body[CONF_SENSOR_STALE_ACTION] not in SENSOR_STALE_ACTIONS:
                    raise _BadRequest(
                        f"'{CONF_SENSOR_STALE_ACTION}' must be one of {', '.join(SENSOR_STALE_ACTIONS)}"
                    )
                options[CONF_SENSOR_STALE_ACTION] = body[CONF_SENSOR_STALE_ACTION]
            for key in (CONF_OUTDOOR, CONF_OUTDOOR_FALLBACK):
                if key not in body:
                    continue
                value = body[key]
                if value in (None, ""):
                    options.pop(key, None)
                else:
                    state = self.hass.states.get(value) if isinstance(value, str) else None
                    if state is None or state.domain != "sensor":
                        raise _BadRequest(f"{value} is not a sensor")
                    if not matches_device_class(state, "temperature"):
                        raise _BadRequest(f"{value} is not a temperature sensor")
                    options[key] = value
            for key in (CONF_OUTDOOR_AVERAGE, CONF_OVERRIDE_REMINDER_ADMINS):
                if key in body:
                    if not isinstance(body[key], bool):
                        raise _BadRequest(f"'{key}' must be true or false")
                    options[key] = body[key]
            if CONF_OUTDOOR_AVERAGE_DAYS in body:
                value = body[CONF_OUTDOOR_AVERAGE_DAYS]
                if isinstance(value, bool) or not isinstance(value, (int, float)) or value != int(value):
                    raise _BadRequest(f"'{CONF_OUTDOOR_AVERAGE_DAYS}' must be a whole number of days")
                if not MIN_OUTDOOR_AVERAGE_DAYS <= value <= MAX_OUTDOOR_AVERAGE_DAYS:
                    raise _BadRequest(
                        f"'{CONF_OUTDOOR_AVERAGE_DAYS}' must be between {MIN_OUTDOOR_AVERAGE_DAYS} and {MAX_OUTDOOR_AVERAGE_DAYS} days"
                    )
                options[CONF_OUTDOOR_AVERAGE_DAYS] = int(value)
            for key in (CONF_AC_HEAT_BELOW, CONF_AC_COOL_ABOVE):
                if key in body:
                    value = body[key]
                    if isinstance(value, bool) or not isinstance(value, (int, float)):
                        raise _BadRequest(f"'{key}' must be a number")
                    if not MIN_OUTDOOR_LIMIT <= value <= MAX_OUTDOOR_LIMIT:
                        raise _BadRequest(
                            f"'{key}' must be between {MIN_OUTDOOR_LIMIT:g} and {MAX_OUTDOOR_LIMIT:g} °C"
                        )
                    options[key] = round(float(value), 1)
            for key, low, high, unit in (
                (CONF_AC_COMMAND_DELAY, MIN_AC_COMMAND_DELAY, MAX_AC_COMMAND_DELAY, "seconds"),
                (CONF_AC_STARTUP_DELAY, MIN_AC_STARTUP_DELAY, MAX_AC_STARTUP_DELAY, "minutes"),
                (CONF_SENSOR_TIMEOUT, MIN_SENSOR_TIMEOUT, MAX_SENSOR_TIMEOUT, "hours"),
                (CONF_OVERRIDE_REMINDER, MIN_OVERRIDE_REMINDER, MAX_OVERRIDE_REMINDER, "minutes"),
            ):
                if key in body:
                    value = body[key]
                    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != int(value):
                        raise _BadRequest(f"'{key}' must be a whole number of {unit}")
                    if not low <= value <= high:
                        raise _BadRequest(f"'{key}' must be between {low} and {high} {unit}")
                    options[key] = int(value)

            # Custom schedules share the global temperatures and profiles: their
            # periods and overrides follow them. The global overrides are copied
            # to them too.
            rooms = []
            if copy_all or options != dict(hub.options):
                old_profiles, new_profiles = global_profiles(hub.options), global_profiles(options)
                new_modes = global_modes(options)
                before = _renumber(_global_overrides(hub.options), old_profiles, new_profiles, replacements)
                after = _global_overrides(options)
                for entry in thermostat_entries(self.hass):
                    new_options = _remap_custom(entry.options, old_profiles, new_profiles, replacements, new_modes)
                    rooms.append((entry, _copy_overrides(entry, new_options, before, after, copy_all)))
        except _BadRequest as bad:
            return self._bad(bad)

        # The hub has no update listener, so this never reloads anything.
        if rooms or options != dict(hub.options):
            # Each thermostat re-applies its period when its settings changed.
            for entry, new_options in rooms:
                _rebind(entry, entry.options, new_options, hub.options, options)
            self.hass.config_entries.async_update_entry(hub, options=options)
            for entry, new_options in rooms:
                if new_options is not entry.options:
                    self.hass.config_entries.async_update_entry(entry, options=new_options)
            # Thermostats apply the schedule and outdoor settings at once.
            async_dispatcher_send(self.hass, SIGNAL_SCHEDULE)
        return self.json({"ok": True})
