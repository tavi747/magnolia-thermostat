"""A room's Away switch: nobody is in the room right now.

While it is on, the thermostat uses its schedule's Away temperature (its
target, A/C fan and panel light) instead of the period in effect, until it is
turned off. Override comes first: while it is on, Away can be turned on and off
(by hand or by the room owners) but changes nothing, and it takes effect once
Override is turned off. Turning Away off returns the thermostat to the period
in effect now, applied as if it had just started.

The temperature used while away is the room's away temperature: the
schedule's Away temperature unless another one is chosen on the panel.

async_set_away is the only way to change it. The Away switch, the dashboard
card and the Apply schedule button use it with the manual source. RoomOwners
uses it with AWAY_SOURCE_PRESENCE, so the state records who set it last.

Room owners are the person entities of the people who use the room. When all
of them have left home, RoomOwners turns Away on (if "away on leave" is on),
after the away delay; when one of them is home again, it turns Away off (if
"home on return" is on), however Away was turned on. It acts only when the
owners come and go: turning Away off by hand while they are all out lasts
until they are back and leave again. An owner whose state is unknown or
unavailable is neither home nor away, and nothing changes until it is known.

A person can look away while they are in the room: their phone is off, or
somebody else is there. So in a room with a presence sensor, RoomOwners also
waits until the room is empty: the sensor has seen nobody for the room's
"Room empty for" delay, so a sensor that drops out for a moment doesn't count.
A sensor that is unavailable or unknown counts as someone being there, as in
presence.py. Only turning Away on by itself waits, never the Away switch, and
someone detected later doesn't turn Away off.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

from homeassistant.const import STATE_HOME, STATE_OFF, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_point_in_utc_time, async_track_state_change_event
from homeassistant.util import dt as dt_util

from .const import (
    AWAY_SOURCE_MANUAL,
    AWAY_SOURCE_PRESENCE,
    CONF_AWAY_DELAY,
    CONF_AWAY_ON_LEAVE,
    CONF_HOME_ON_RETURN,
    CONF_PRESENCE,
    CONF_PRESENCE_DELAY,
    CONF_ROOM_OWNERS,
    DEFAULT_AWAY_DELAY,
    DEFAULT_PRESENCE_DELAY,
    MAX_AWAY_DELAY,
    signal_settings,
    signal_state,
)
from .data import MagnoliaThermostatConfigEntry


@callback
def async_set_away(
    hass: HomeAssistant,
    entry: MagnoliaThermostatConfigEntry,
    on: bool,
    source: str = AWAY_SOURCE_MANUAL,
) -> bool:
    """Turn a room's Away on or off. Return False when it already was.

    The thermostat applies the change at once, as if a schedule period had just
    started, so the A/C gets the new setpoint, fan and light. While Override is
    on it changes nothing yet: what was set by hand stays.
    """
    runtime = entry.runtime_data
    if runtime.away == on:
        return False
    runtime.away = on
    runtime.away_source = source
    runtime.away_since = dt_util.now().isoformat()
    if not runtime.override:
        runtime.apply_period = True
    # The Away switch follows; the thermostat re-evaluates at once.
    async_dispatcher_send(hass, signal_state(entry.entry_id))
    async_dispatcher_send(hass, signal_settings(entry.entry_id))
    return True


def room_owners(options: Any) -> tuple[str, ...]:
    """Return the room owners (person entity ids) from a thermostat's options."""
    owners = options.get(CONF_ROOM_OWNERS)
    return tuple(owners) if isinstance(owners, list) else ()


class RoomOwners:
    """Follow a room's owners and turn its Away on and off as they come and go.

    Owned by the climate entity: it calls start() when it is added and again
    when the thermostat's settings change, stop() when it is removed, and gets
    `on_change` called whenever an owner comes or goes. `left_at` is when the
    last owner left, from before a restart, if Away was still to be turned on.
    `empty_since`, if given, says since when the thermostat has seen the room
    empty (kept across restarts), or None.
    """

    def __init__(
        self,
        hass: HomeAssistant,
        entry: MagnoliaThermostatConfigEntry,
        on_change: Callable[[], None],
        left_at: datetime | None = None,
        empty_since: Callable[[], datetime | None] | None = None,
    ) -> None:
        self._hass = hass
        self._empty_since = empty_since
        self._entry = entry
        self._on_change = on_change
        self._owners: tuple[str, ...] | None = None  # None: not started yet
        # Whether all owners were away at the last known count, and since when
        # (kept only until Away is turned on).
        self._all_away: bool | None = None
        self._left_at = left_at
        self._cancel_tracking: list[CALLBACK_TYPE] = []
        self._cancel_timer: CALLBACK_TYPE | None = None
        self.away_at: datetime | None = None
        # Away would be on by now, or soon, but the room isn't empty.
        self.waits_for_room = False

    @property
    def left_at(self) -> datetime | None:
        """When the last owner left, while Away is still to be turned on."""
        return self._left_at

    @property
    def owners(self) -> list[str]:
        """The room owners' entity ids."""
        return list(self._owners or ())

    def home(self) -> list[str]:
        """The room owners who are at home now."""
        return [o for o in self._owners or () if (s := self._hass.states.get(o)) and s.state == STATE_HOME]

    def all_away(self) -> bool | None:
        """Whether the room has owners and all are away; None when nobody can tell."""
        return self._count_all_away()

    def _count_all_away(self) -> bool | None:
        """Whether every owner is away; None when there is an owner nobody can tell."""
        if not self._owners:
            return False
        states = [self._hass.states.get(o) for o in self._owners]
        if any(s is None or s.state in (STATE_UNKNOWN, STATE_UNAVAILABLE) for s in states):
            return None
        return all(s.state != STATE_HOME for s in states)

    def _option(self, key: str, default: Any) -> Any:
        value = self._entry.options.get(key)
        return default if value is None else value

    @callback
    def start(self) -> None:
        """Follow the owners in the options; apply changed settings.

        At the first start the owners' state is only noted: Away, restored by
        the climate entity, is left as it is, and if it was still to be turned
        on, it still is. Owners chosen later count as just come or gone, so
        choosing them while all are out turns Away on.
        """
        owners = room_owners(self._entry.options)
        first = self._owners is None
        if owners != self._owners:
            left_at = self._left_at
            self.stop()
            self._owners = owners
            if owners:
                self._cancel_tracking.append(
                    async_track_state_change_event(self._hass, list(owners), self._changed)
                )
                # Another presence sensor reloads the thermostat: no need to follow a change.
                if presence := self._entry.options.get(CONF_PRESENCE):
                    self._cancel_tracking.append(
                        async_track_state_change_event(self._hass, [presence], self._presence_changed)
                    )
            if first:
                self._all_away = self._count_all_away()
                if owners and self._all_away is not False:
                    self._left_at = left_at
                    self._schedule_away()
                return
            self._all_away = False
            self._evaluate()
            return
        # Same owners: the delay or the options may have changed.
        self._schedule_away()

    @callback
    def stop(self) -> None:
        """Stop following the owners."""
        for cancel in self._cancel_tracking:
            cancel()
        self._cancel_tracking = []
        self._cancel_away()
        self._all_away = None
        self._left_at = None

    @callback
    def _changed(self, _event: Event[EventStateChangedData]) -> None:
        self._evaluate()

    @callback
    def _presence_changed(self, _event: Event[EventStateChangedData]) -> None:
        """Someone is in the room, or nobody is: Away waits, or can go on."""
        if self._left_at is None:
            return
        if self._count_all_away():
            self._schedule_away()
        self._on_change()

    def _room_empty_at(self) -> datetime | None:
        """When the room counts, or will count, as empty; None while someone may be in it.

        Only for a room with a presence sensor.
        """
        state = self._hass.states.get(self._entry.options[CONF_PRESENCE])
        if state is None or state.state != STATE_OFF:
            return None
        delay = max(float(self._option(CONF_PRESENCE_DELAY, DEFAULT_PRESENCE_DELAY)), 0)
        since = state.last_changed
        # After a restart the sensor looks newly changed: the thermostat knows better.
        if self._empty_since is not None and (earlier := self._empty_since()) is not None:
            since = min(since, earlier)
        return since + timedelta(minutes=delay)

    @callback
    def _evaluate(self) -> None:
        """Act when the last owner leaves, or the first one is back."""
        now_all_away = self._count_all_away()
        if now_all_away is not None:
            before, self._all_away = self._all_away, now_all_away
            if now_all_away:
                # Not known before: at a start, where Away may still be to come.
                if not before and (before is False or self._left_at is None):
                    self._left_at = dt_util.utcnow()
                self._schedule_away()
            elif not now_all_away and before is not False:
                self._left_at = None
                self._cancel_away()
            if not now_all_away and before:
                if self._option(CONF_HOME_ON_RETURN, True) and self._entry.runtime_data.away:
                    async_set_away(self._hass, self._entry, False, AWAY_SOURCE_PRESENCE)
        self._on_change()

    @callback
    def _schedule_away(self) -> None:
        """Turn Away on after the delay since the last owner left, once the room is empty, if it should."""
        self._cancel_away()
        if not (self._all_away and self._left_at and self._option(CONF_AWAY_ON_LEAVE, True)):
            return
        if self._entry.runtime_data.away:
            self._left_at = None  # on already: turning it off by hand lasts until they are back
            return
        delay = min(self._option(CONF_AWAY_DELAY, DEFAULT_AWAY_DELAY), MAX_AWAY_DELAY)
        at = self._left_at + timedelta(minutes=delay)
        if self._entry.options.get(CONF_PRESENCE):
            empty_at = self._room_empty_at()
            if empty_at is None:
                self.waits_for_room = True  # until the presence sensor changes
                return
            at = max(at, empty_at)
        if at <= dt_util.utcnow():
            self._left_at = None  # done: a manual Away off now lasts until they are back
            async_set_away(self._hass, self._entry, True, AWAY_SOURCE_PRESENCE)
            return
        self.away_at = at
        self._cancel_timer = async_track_point_in_utc_time(self._hass, self._delay_ended, at)

    @callback
    def _delay_ended(self, _now: datetime) -> None:
        self._cancel_timer = None
        self.away_at = None
        if self._count_all_away():
            self._schedule_away()
        self._on_change()

    @callback
    def _cancel_away(self) -> None:
        if self._cancel_timer is not None:
            self._cancel_timer()
            self._cancel_timer = None
        self.away_at = None
        self.waits_for_room = False
