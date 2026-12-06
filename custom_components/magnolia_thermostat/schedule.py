"""The global heating schedule: temperatures, day profiles, the week and dated overrides.

Each temperature also has an A/C fan level, used while an A/C runs in its periods
(None leaves the A/C's fan as it is), and a state for the A/C's panel light,
"on" or "off", set at the start of its periods (None leaves the light as it is).

The schedule is edited in the panel's Settings screen and kept in the hub entry's
options. Times are minutes after midnight in 15-minute steps; a day is a list of
switch points, each starting a period that runs until the next one.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
import json
import re
from typing import Any

# Temperatures that always exist. "off" has no target: heating is off.
FIXED_MODES = ("active", "sleep", "away", "off")
MODE_OFF = "off"
# A/C fan levels. They are mapped to each A/C's own fan modes (see ac.py).
FAN_LEVELS = ("auto", "quiet", "low", "medium", "high")
# States of the A/C's panel light (see climate.py).
LIGHT_STATES = ("on", "off")

STEP_MINUTES = 15
MIN_TEMP = 5.0
MAX_TEMP = 35.0
MAX_MODES = 20
MAX_PROFILES = 30
MAX_SWITCHES = 96  # one per 15 minutes
MAX_OVERRIDES = 400
MAX_NAME = 40
MAX_LABEL = 60

_MODE_ID = re.compile(r"^[a-z0-9_]{1,24}$")
_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")

_WORKDAY = [
    {"s": 0, "m": "sleep"},
    {"s": 390, "m": "active"},
    {"s": 510, "m": "away"},
    {"s": 1020, "m": "active"},
    {"s": 1350, "m": "sleep"},
]
_WEEKEND = [{"s": 0, "m": "sleep"}, {"s": 480, "m": "active"}, {"s": 1380, "m": "sleep"}]

DEFAULT_SCHEDULE: dict[str, Any] = {
    "modes": {
        "active": {"name": "Active", "temp": 22.0, "color": "#F0883E", "fan": "auto", "light": None},
        "sleep": {"name": "Sleep", "temp": 19.0, "color": "#6E7BDB", "fan": "low", "light": None},
        "away": {"name": "Away", "temp": 15.0, "color": "#2BA89A", "fan": "auto", "light": None},
        "off": {"name": "Off", "temp": None, "color": "#9AA0A6", "fan": None, "light": None},
    },
    "profiles": [
        {"name": "Workday", "segs": _WORKDAY},
        {"name": "Weekend", "segs": _WEEKEND},
        {"name": "Home all day", "segs": [{"s": 0, "m": "sleep"}, {"s": 420, "m": "active"}, {"s": 1350, "m": "sleep"}]},
        {"name": "Away all day", "segs": [{"s": 0, "m": "away"}]},
    ],
    "days": [_WORKDAY] * 5 + [_WEEKEND] * 2,
    "overrides": [],
}


def default_schedule() -> dict[str, Any]:
    """Return a fresh copy of the default schedule, with no lists shared between days."""
    return json.loads(json.dumps(DEFAULT_SCHEDULE))


def _name(value: Any, what: str, limit: int = MAX_NAME, required: bool = True) -> str:
    if value is None and not required:
        return ""
    if not isinstance(value, str):
        raise ValueError(f"{what} must be text")
    value = value.strip()
    if required and not value:
        raise ValueError(f"{what} must not be empty")
    if len(value) > limit:
        raise ValueError(f"{what} is longer than {limit} characters")
    return value


def _modes(raw: Any) -> dict[str, dict[str, Any]]:
    if not isinstance(raw, dict) or not raw:
        raise ValueError("Temperatures must be a non-empty mapping")
    if len(raw) > MAX_MODES:
        raise ValueError(f"At most {MAX_MODES} temperatures are allowed")
    out: dict[str, dict[str, Any]] = {}
    for mode_id, mode in raw.items():
        if not isinstance(mode_id, str) or not _MODE_ID.match(mode_id):
            raise ValueError(f"Invalid temperature id: {mode_id!r}")
        if not isinstance(mode, dict):
            raise ValueError(f"Temperature {mode_id} must be a mapping")
        name = _name(mode.get("name"), f"Name of temperature {mode_id}")
        color = mode.get("color")
        if not isinstance(color, str) or not _COLOR.match(color):
            raise ValueError(f"Color of {name} must look like #RRGGBB")
        temp = mode.get("temp")
        if mode_id == MODE_OFF:
            if temp is not None:
                raise ValueError("Off has no temperature")
        else:
            if isinstance(temp, bool) or not isinstance(temp, (int, float)):
                raise ValueError(f"{name} needs a temperature")
            if not MIN_TEMP <= temp <= MAX_TEMP:
                raise ValueError(f"{name} must be between {MIN_TEMP:g} and {MAX_TEMP:g} °C")
            temp = round(float(temp), 1)
        # Schedules saved before fan levels existed have none: the fan is left alone.
        fan = mode.get("fan")
        if fan is not None and fan not in FAN_LEVELS:
            raise ValueError(f"Fan of {name} must be one of {', '.join(FAN_LEVELS)}")
        if mode_id == MODE_OFF:
            fan = None
        # The panel light may be set in any period, Off included.
        light = mode.get("light")
        if light is not None and light not in LIGHT_STATES:
            raise ValueError(f"Light of {name} must be on or off")
        out[mode_id] = {"name": name, "temp": temp, "color": color.upper(), "fan": fan, "light": light}
    missing = [m for m in FIXED_MODES if m not in out]
    if missing:
        raise ValueError(f"Missing temperatures: {', '.join(missing)}")
    return out


def _segs(raw: Any, modes: dict[str, Any], what: str) -> list[dict[str, Any]]:
    if not isinstance(raw, list) or not raw:
        raise ValueError(f"{what} must have at least one period")
    if len(raw) > MAX_SWITCHES:
        raise ValueError(f"{what} has too many switch times")
    out: list[dict[str, Any]] = []
    for seg in raw:
        if not isinstance(seg, dict):
            raise ValueError(f"{what}: each period must be a mapping")
        start, mode = seg.get("s"), seg.get("m")
        if isinstance(start, bool) or not isinstance(start, int):
            raise ValueError(f"{what}: switch times must be whole minutes")
        if not 0 <= start < 1440 or start % STEP_MINUTES:
            raise ValueError(f"{what}: switch times must be in {STEP_MINUTES}-minute steps within the day")
        if mode not in modes:
            raise ValueError(f"{what}: unknown temperature {mode!r}")
        if out and start <= out[-1]["s"]:
            raise ValueError(f"{what}: switch times must be in order")
        out.append({"s": start, "m": mode})
    if out[0]["s"] != 0:
        raise ValueError(f"{what} must start at 00:00")
    return out


def _date(value: Any, what: str) -> date:
    if not isinstance(value, str):
        raise ValueError(f"{what} must be a date")
    try:
        return date.fromisoformat(value)
    except ValueError as err:
        raise ValueError(f"{what} is not a valid date: {value}") from err


def validate_schedule(raw: Any) -> dict[str, Any]:
    """Return a cleaned copy of a schedule, or raise ValueError saying what is wrong."""
    if not isinstance(raw, dict):
        raise ValueError("The schedule must be a mapping")
    modes = _modes(raw.get("modes"))

    profiles_raw = raw.get("profiles", [])
    if not isinstance(profiles_raw, list) or len(profiles_raw) > MAX_PROFILES:
        raise ValueError(f"Profiles must be a list of at most {MAX_PROFILES}")
    profiles = []
    for index, profile in enumerate(profiles_raw):
        if not isinstance(profile, dict):
            raise ValueError("Each profile must be a mapping")
        name = _name(profile.get("name"), f"Name of profile {index + 1}")
        profiles.append({"name": name, "segs": _segs(profile.get("segs"), modes, f"Profile {name}")})

    days_raw = raw.get("days")
    if not isinstance(days_raw, list) or len(days_raw) != 7:
        raise ValueError("The week must have 7 days")
    names = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
    days = [_segs(day, modes, names[i]) for i, day in enumerate(days_raw)]

    overrides_raw = raw.get("overrides", [])
    if not isinstance(overrides_raw, list) or len(overrides_raw) > MAX_OVERRIDES:
        raise ValueError(f"Overrides must be a list of at most {MAX_OVERRIDES}")
    overrides = []
    for item in overrides_raw:
        if not isinstance(item, dict):
            raise ValueError("Each override must be a mapping")
        start = _date(item.get("from"), "Override start")
        end = _date(item.get("to"), "Override end")
        if end < start:
            raise ValueError(f"Override {start} ends before it starts")
        profile = item.get("p")
        if isinstance(profile, bool) or not isinstance(profile, int) or not 0 <= profile < len(profiles):
            raise ValueError(f"Override {start} uses an unknown profile")
        label = _name(item.get("label"), "Override label", MAX_LABEL, required=False)
        overrides.append({"from": start.isoformat(), "to": end.isoformat(), "p": profile, "label": label})
    overrides.sort(key=lambda o: o["from"])
    for before, after in zip(overrides, overrides[1:]):
        if after["from"] <= before["to"]:
            raise ValueError(f"Overrides {before['from']} and {after['from']} overlap")

    return {"modes": modes, "profiles": profiles, "days": days, "overrides": overrides}


def _segs_for(schedule: dict[str, Any], day: date) -> list[dict[str, Any]]:
    """Return the periods of a day: an override's profile, or the weekday's plan."""
    key = day.isoformat()
    profiles = schedule.get("profiles", [])
    for override in schedule.get("overrides", []):
        if override["from"] <= key <= override["to"] and 0 <= override["p"] < len(profiles):
            return profiles[override["p"]]["segs"]
    return schedule["days"][day.weekday()]


def scheduled_mode(schedule: dict[str, Any], now: datetime) -> tuple[str, datetime | None]:
    """Return the temperature id in effect at `now` and when it next changes.

    The change time is None when nothing changes within the next 8 days.
    """
    today, minute = now.date(), now.hour * 60 + now.minute
    mode = schedule["days"][today.weekday()][0]["m"]
    for seg in _segs_for(schedule, today):
        if seg["s"] > minute:
            break
        mode = seg["m"]
    for offset in range(8):
        day = today + timedelta(days=offset)
        for seg in _segs_for(schedule, day):
            if offset == 0 and seg["s"] <= minute:
                continue
            if seg["m"] != mode:
                start = datetime.combine(day, time(seg["s"] // 60, seg["s"] % 60), now.tzinfo)
                return mode, start
    return mode, None
