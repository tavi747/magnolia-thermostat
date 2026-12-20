"""The global heating schedule: temperatures, day profiles, the week and dated overrides.

Each temperature also has an A/C fan level, used while an A/C runs in its periods
(None leaves the A/C's fan as it is), and a state for the A/C's panel light,
"on" or "off", set at the start of its periods (None leaves the light as it is),
and whether it reacts to room presence: in its periods, a room with a presence
sensor lowers its target while it is empty (see presence.py).

The schedule is edited in the panel's Settings screen and kept in the hub entry's
options. Times are minutes after midnight in 15-minute steps; a day is a list of
switch points, each starting a period that runs until the next one.

Temperatures and day profiles are kept in the global schedule only; each
profile has a stable id. A thermostat's custom schedule holds only its week and
its overrides: its periods use the global temperatures and its overrides the
global profiles (see schedule_for). Overrides name their profile by its number
in that list. Changes to the global overrides are copied to the custom
schedules, which can then change their copy (see copy_overrides).

The global schedule has one locked profile, "All day off": Off all day long. It
can be renamed but not changed or removed, so there is always a profile to fall
back to.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
import json
import re
from typing import Any

from .const import AWAY_MODE, CONF_AWAY_TEMPERATURE, CONF_CUSTOM_SCHEDULE, CONF_SCHEDULE

# Temperatures that always exist. "off" has no target: heating is off.
FIXED_MODES = ("active", "sleep", "away", "off")
MODE_OFF = "off"
# A/C fan levels. They are mapped to each A/C's own fan modes (see ac.py).
FAN_LEVELS = ("auto", "quiet", "low", "medium", "high")
# States of the A/C's panel light (see climate.py).
LIGHT_STATES = ("on", "off")
# Schedules saved before "React to room presence" existed: these temperatures
# start with it off (a presence sensor may miss a sleeper; Away is low already),
# the others with it on.
_PRESENCE_OFF = ("sleep", "away", MODE_OFF)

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
_PROFILE_ID = _MODE_ID
OFF_PROFILE_ID = "off"

_WORKDAY = [
    {"s": 0, "m": "sleep"},
    {"s": 390, "m": "active"},
    {"s": 510, "m": "away"},
    {"s": 1020, "m": "active"},
    {"s": 1350, "m": "sleep"},
]
_WEEKEND = [{"s": 0, "m": "sleep"}, {"s": 480, "m": "active"}, {"s": 1380, "m": "sleep"}]
OFF_PROFILE_NAME = "All day off"


def off_profile() -> dict[str, Any]:
    """Return a new locked "All day off" profile."""
    return {"id": OFF_PROFILE_ID, "name": OFF_PROFILE_NAME, "segs": [{"s": 0, "m": MODE_OFF}], "locked": True}


DEFAULT_SCHEDULE: dict[str, Any] = {
    "modes": {
        "active": {"name": "Active", "temp": 22.0, "color": "#F0883E", "fan": "auto", "light": None, "presence": True},
        "sleep": {"name": "Sleep", "temp": 19.0, "color": "#6E7BDB", "fan": "low", "light": None, "presence": False},
        "away": {"name": "Away", "temp": 15.0, "color": "#2BA89A", "fan": "auto", "light": None, "presence": False},
        "off": {"name": "Off", "temp": None, "color": "#9AA0A6", "fan": None, "light": None, "presence": False},
    },
    "profiles": [
        {"id": "workday", "name": "Workday", "segs": _WORKDAY},
        {"id": "weekend", "name": "Weekend", "segs": _WEEKEND},
        {"id": "home", "name": "Home all day", "segs": [{"s": 0, "m": "sleep"}, {"s": 420, "m": "active"}, {"s": 1350, "m": "sleep"}]},
        {"id": "away", "name": "Away all day", "segs": [{"s": 0, "m": "away"}]},
        off_profile(),
    ],
    "days": [_WORKDAY] * 5 + [_WEEKEND] * 2,
    "overrides": [],
}


def default_schedule() -> dict[str, Any]:
    """Return a fresh copy of the default schedule, with no lists shared between days."""
    return json.loads(json.dumps(DEFAULT_SCHEDULE))


def _with_ids(profiles: list[Any]) -> list[Any]:
    """Give every profile that has none an id, unique in the list."""
    used = {p["id"] for p in profiles if isinstance(p, dict) and isinstance(p.get("id"), str)}
    out = []
    for index, profile in enumerate(profiles):
        if isinstance(profile, dict) and not isinstance(profile.get("id"), str):
            new_id, n = f"p{index}", index
            while new_id in used:
                n += 1
                new_id = f"p{n}"
            used.add(new_id)
            profile = {**profile, "id": new_id}
        out.append(profile)
    return out


def normalize_profiles(schedule: dict[str, Any]) -> dict[str, Any]:
    """Return the global schedule with profile ids and its locked "All day off" profile.

    A missing locked profile is appended, which keeps the overrides' profile
    numbers valid. Schedules saved before ids and the locked profile existed get
    them this way.
    """
    profiles = schedule.get("profiles")
    if not isinstance(profiles, list):
        return schedule
    if not any(isinstance(p, dict) and p.get("locked") for p in profiles):
        profiles = [*profiles, off_profile()]
    profiles = _with_ids(profiles)
    if profiles == schedule["profiles"]:
        return schedule
    return {**schedule, "profiles": profiles}


def global_profiles(hub_options: Any) -> list[dict[str, Any]]:
    """Return the global day profiles, which custom schedules share."""
    return normalize_profiles(hub_options.get("schedule") or default_schedule())["profiles"]


def global_modes(hub_options: Any) -> dict[str, dict[str, Any]]:
    """Return the global temperatures, which custom schedules share."""
    return (hub_options.get("schedule") or default_schedule())["modes"]


def _join(segs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Join periods next to each other that have the same temperature."""
    return [g for i, g in enumerate(segs) if i == 0 or g["m"] != segs[i - 1]["m"]]


def remap_segs(segs: list[dict[str, Any]], mapping: dict[str, str]) -> list[dict[str, Any]]:
    """Return periods with their temperature ids changed by `mapping`."""
    return _join([{**g, "m": mapping.get(g["m"], g["m"])} for g in segs])


def _mode_key(mode: dict[str, Any]) -> tuple[Any, ...]:
    """What a temperature does: its target, fan, light and whether it reacts to presence."""
    return (mode.get("temp"), mode.get("fan"), mode.get("light"), reacts_to_presence(mode))


def merge_custom_modes(
    custom: dict[str, Any], hub_schedule: dict[str, Any], title: str
) -> tuple[dict[str, Any], dict[str, Any], dict[str, str]]:
    """Move a custom schedule's own temperatures into the global schedule.

    Returns the custom schedule without temperatures, its periods (and those of
    any profiles it still has) using global ids; the global schedule with the
    temperatures it lacked appended; and the map from the custom ids to the
    global ones. A temperature that does the same as the global one with its id,
    or as one with its name, becomes that one. Any other is added, named after
    the thermostat when its name is taken, so the room keeps doing what it did.
    """
    own = custom.get("modes")
    rest = {k: v for k, v in custom.items() if k != "modes"}
    if not isinstance(own, dict):
        return rest, hub_schedule, {}
    modes = dict(hub_schedule.get("modes") or default_schedule()["modes"])
    mapping: dict[str, str] = {}
    for mode_id, mine in own.items():
        if not isinstance(mine, dict):
            continue
        name = str(mine.get("name") or mode_id)
        if mode_id == MODE_OFF:  # Off has no target: always the global Off
            mapping[mode_id] = MODE_OFF
            continue
        if mode_id in modes and _mode_key(modes[mode_id]) == _mode_key(mine):
            mapping[mode_id] = mode_id
            continue
        same = next(
            (k for k, m in modes.items() if _mode_key(m) == _mode_key(mine) and m["name"].lower() == name.lower()),
            None,
        )
        if same is not None:
            mapping[mode_id] = same
            continue
        if len(modes) >= MAX_MODES:
            # No room for another: the one with its id, or the closest target.
            if mode_id in modes:
                mapping[mode_id] = mode_id
            else:
                temp = mine.get("temp") or 0
                mapping[mode_id] = min(
                    (k for k, m in modes.items() if m.get("temp") is not None),
                    key=lambda k: abs(modes[k]["temp"] - temp),
                )
            continue
        new_id, n = mode_id, 1
        while new_id in modes:
            n += 1
            new_id = f"{mode_id[:20]}_{n}"
        names = {m["name"].lower() for m in modes.values()}
        new_name, n = name, 1
        while new_name.lower() in names:
            room = title.strip()[:20] or "room"
            suffix = f" ({room})" if n == 1 else f" ({room} {n})"
            new_name = name[: MAX_NAME - len(suffix)] + suffix
            n += 1
        modes[new_id] = {
            "name": new_name,
            "temp": mine.get("temp"),
            "color": mine.get("color") or "#9AA0A6",
            "fan": mine.get("fan"),
            "light": mine.get("light"),
        }
        mapping[mode_id] = new_id
    if isinstance(rest.get("days"), list):
        rest["days"] = [remap_segs(day, mapping) for day in rest["days"]]
    if isinstance(rest.get("profiles"), list):
        rest["profiles"] = [
            {**p, "segs": remap_segs(p["segs"], mapping)} if isinstance(p, dict) and isinstance(p.get("segs"), list) else p
            for p in rest["profiles"]
        ]
    return rest, {**hub_schedule, "modes": modes}, mapping


def merge_custom_profiles(
    custom: dict[str, Any], hub_schedule: dict[str, Any], owner: str
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Move a custom schedule's own profiles into the global schedule.

    Returns the custom schedule without profiles, its overrides renumbered, and
    the global schedule with the profiles it lacked appended (the global
    overrides keep their numbers). A profile its overrides use is matched to a
    global one with the same name and periods; otherwise it is added, named
    after `owner` when its name is already taken.
    """
    own = custom.get("profiles")
    if not isinstance(own, list):
        return custom, hub_schedule
    hub_schedule = normalize_profiles(hub_schedule)
    profiles = list(hub_schedule["profiles"])
    names = {p["name"].lower() for p in profiles}
    mapped: dict[int, int] = {}
    overrides = []
    for override in custom.get("overrides", []):
        index = override.get("p")
        if not isinstance(index, int) or not 0 <= index < len(own):
            continue  # validation would refuse it: drop it
        if index not in mapped:
            mine = own[index]
            match = next(
                (
                    i
                    for i, p in enumerate(profiles)
                    if p["name"].lower() == str(mine.get("name", "")).lower() and p["segs"] == mine.get("segs")
                ),
                None,
            )
            if match is None:
                name = str(mine.get("name") or "Profile")
                if name.lower() in names:
                    name = f"{name} ({owner})"[:MAX_NAME]
                names.add(name.lower())
                profiles = _with_ids([*profiles, {"name": name, "segs": mine.get("segs")}])
                match = len(profiles) - 1
            mapped[index] = match
        overrides.append({**override, "p": mapped[index]})
    rest = {k: v for k, v in custom.items() if k != "profiles"}
    return {**rest, "overrides": overrides}, {**hub_schedule, "profiles": profiles}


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
        presence = mode.get("presence", mode_id not in _PRESENCE_OFF)
        if not isinstance(presence, bool):
            raise ValueError(f"React to room presence of {name} must be true or false")
        if mode_id == MODE_OFF:
            presence = False
        out[mode_id] = {
            "name": name,
            "temp": temp,
            "color": color.upper(),
            "fan": fan,
            "light": light,
            "presence": presence,
        }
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


def validate_schedule(raw: Any, shared: dict[str, Any] | None = None) -> dict[str, Any]:
    """Return a cleaned copy of a schedule, or raise ValueError saying what is wrong.

    The global schedule has its own temperatures and profiles. A custom schedule
    is validated with `shared`, the global schedule: it is returned without
    temperatures or profiles, its periods must use the global temperatures and
    its overrides the global profiles.
    """
    if not isinstance(raw, dict):
        raise ValueError("The schedule must be a mapping")
    if shared is not None:
        return _validate_rest(raw, shared["modes"], shared["profiles"], with_profiles=False)
    modes = _modes(raw.get("modes"))

    profiles_raw = raw.get("profiles", [])
    if not isinstance(profiles_raw, list):
        raise ValueError("Profiles must be a list")
    profiles_raw = normalize_profiles({"profiles": profiles_raw})["profiles"]
    # The locked profile doesn't count towards the limit.
    if len(profiles_raw) > MAX_PROFILES + 1:
        raise ValueError(f"At most {MAX_PROFILES} profiles are allowed")
    profiles = []
    for index, profile in enumerate(profiles_raw):
        if not isinstance(profile, dict):
            raise ValueError("Each profile must be a mapping")
        name = _name(profile.get("name"), f"Name of profile {index + 1}")
        profile_id = profile.get("id")
        if not isinstance(profile_id, str) or not _PROFILE_ID.match(profile_id):
            raise ValueError(f"Invalid profile id: {profile_id!r}")
        if any(p["id"] == profile_id for p in profiles):
            raise ValueError(f"Two profiles have the id {profile_id}")
        locked = profile.get("locked", False)
        if not isinstance(locked, bool):
            raise ValueError(f"Profile {name}: 'locked' must be true or false")
        if locked:
            if any(p.get("locked") for p in profiles):
                raise ValueError("Only one profile can be locked")
            # Always Off all day, whatever was sent.
            profiles.append({"id": profile_id, "name": name, "segs": [{"s": 0, "m": MODE_OFF}], "locked": True})
            continue
        profiles.append({"id": profile_id, "name": name, "segs": _segs(profile.get("segs"), modes, f"Profile {name}")})
    return _validate_rest(raw, modes, profiles, with_profiles=True)


def _validate_rest(
    raw: dict[str, Any], modes: dict[str, Any], profiles: list[dict[str, Any]], with_profiles: bool
) -> dict[str, Any]:
    """Validate the week and the overrides, which use `profiles`."""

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

    out: dict[str, Any] = {"days": days, "overrides": overrides}
    if with_profiles:
        out = {"modes": modes, **out, "profiles": profiles}
    return out


def _spans(overrides: list[dict[str, Any]], start: int = 0) -> list[tuple[int, int, tuple[int, str]]]:
    """Return overrides as (first day, last day, (profile, label)), without the days before `start`.

    Days are ordinals (see date.toordinal).
    """
    out = []
    for override in overrides:
        first = date.fromisoformat(override["from"]).toordinal()
        last = date.fromisoformat(override["to"]).toordinal()
        if last >= start:
            out.append((max(first, start), last, (override["p"], override.get("label", ""))))
    return out


def copy_overrides(
    room: list[dict[str, Any]],
    before: list[dict[str, Any]],
    after: list[dict[str, Any]],
    today: date,
    everything: bool = False,
) -> list[dict[str, Any]]:
    """Return a room's overrides after the global ones changed from `before` to `after`.

    Only dates from `today` on change, and only those whose global override
    changed. A date that gets a global override takes it. One whose global
    override is changed or removed follows while the room still has its copy; a
    room that changed or removed its copy keeps what it has.

    With `everything`, every global override is copied, changed or not, over
    what the room has on its dates. The room's overrides on other dates stay.

    All three lists number their profiles the same way. Raises ValueError when
    the room would have too many overrides.
    """
    start = today.toordinal()
    mine, old, new = _spans(room), _spans(before, start), _spans(after, start)

    def on(spans: list[tuple[int, int, tuple[int, str]]], day: int) -> tuple[int, str] | None:
        return next((value for first, last, value in spans if first <= day <= last), None)

    # Between two cuts nothing starts or ends, so the first day decides for all of them.
    cuts = sorted({cut for first, last, _ in (*mine, *old, *new) for cut in (first, last + 1)})
    out: list[tuple[int, int, tuple[int, str]]] = []
    changed = False
    for first, end in zip(cuts, cuts[1:]):
        have, was, now = on(mine, first), on(old, first), on(new, first)
        want = have
        if everything:
            want = now or have
        elif now != was and (was is None or have == was):
            want = now
        changed = changed or want != have
        if want is None:
            continue
        if out and out[-1][1] == first - 1 and out[-1][2] == want:
            out[-1] = (out[-1][0], end - 1, want)
        else:
            out.append((first, end - 1, want))
    if not changed:
        return room
    if len(out) > MAX_OVERRIDES:
        out = [span for span in out if span[1] >= start]
    if len(out) > MAX_OVERRIDES:
        raise ValueError(f"at most {MAX_OVERRIDES} overrides are allowed")
    return [
        {
            "from": date.fromordinal(first).isoformat(),
            "to": date.fromordinal(last).isoformat(),
            "p": profile,
            "label": label,
        }
        for first, last, (profile, label) in out
    ]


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


def schedule_for(options: Any, hub_options: Any) -> dict[str, Any]:
    """Return the schedule a thermostat follows: its own when Custom schedule is on, else the global one."""
    if options.get(CONF_CUSTOM_SCHEDULE) and options.get(CONF_SCHEDULE):
        custom = options[CONF_SCHEDULE]
        if "profiles" in custom or "modes" in custom:  # not yet merged into the global schedule
            return {"modes": global_modes(hub_options), "profiles": global_profiles(hub_options), **custom}
        return {**custom, "modes": global_modes(hub_options), "profiles": global_profiles(hub_options)}
    return hub_options.get(CONF_SCHEDULE) or default_schedule()


def away_mode(options: Any, schedule: dict[str, Any]) -> str:
    """Return the temperature id a room uses while it is away.

    The one chosen in its options, while the schedule it follows has it; the
    fixed Away temperature otherwise (for example after it was removed).
    """
    chosen = options.get(CONF_AWAY_TEMPERATURE)
    if isinstance(chosen, str) and chosen in schedule.get("modes", {}):
        return chosen
    return AWAY_MODE


def reacts_to_presence(mode: dict[str, Any], mode_id: str | None = None) -> bool:
    """Whether a temperature lowers its target while the room is empty.

    Saved before the setting existed, it reacts unless it is Sleep, Away or Off
    (`mode_id`, when known, decides that).
    """
    value = mode.get("presence")
    if isinstance(value, bool):
        return value
    return mode_id not in _PRESENCE_OFF if mode_id is not None else True


def current_period(schedule: dict[str, Any], now: datetime, away: str | None = None) -> tuple[Any, ...]:
    """Return what the period in effect at `now` sets: its temperature id, target, fan and light.

    With `away` (a temperature id), the room is away: that temperature is in effect.
    """
    mode_id = away if away is not None else scheduled_mode(schedule, now)[0]
    mode = schedule["modes"].get(mode_id) or {}
    return mode_id, mode.get("temp"), mode.get("fan"), mode.get("light")
