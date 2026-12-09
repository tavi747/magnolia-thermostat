"""A room's Away switch: nobody is in the room right now.

While it is on, the thermostat uses its schedule's Away temperature (its
target, A/C fan and panel light) instead of the period in effect, until it is
turned off. Turning it on also turns Override off, so a room on manual control
stops heating for nobody; Override can be turned on again meanwhile. Turning
it off returns the thermostat to the period in effect now, applied as if it had
just started.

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
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

from homeassistant.const import STATE_HOME, STATE_UNAVAILABLE, STATE_UNKNOWN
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
    CONF_ROOM_OWNERS,
    DEFAULT_AWAY_DELAY,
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
    started, so the A/C gets the new setpoint, fan and light.
    """
    runtime = entry.runtime_data
    if runtime.away == on:
        return False
    runtime.away = on
    runtime.away_source = source
    runtime.away_since = dt_util.now().isoformat()
    if on:
        runtime.override = False
    runtime.apply_period = True
    # The Away and Override switches follow; the thermostat re-evaluates at once.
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
    `on_change` called whenever an owner comes or goes.
    """

    def __init__(
        self,
        hass: HomeAssistant,
        entry: MagnoliaThermostatConfigEntry,
        on_change: Callable[[], None],
    ) -> None:
        self._hass = hass
        self._entry = entry
        self._on_change = on_change
        self._owners: tuple[str, ...] | None = None  # None: not started yet
        # Whether all owners were away at the last known count, and since when.
        self._all_away: bool | None = None
        self._left_at: datetime | None = None
        self._cancel_tracking: CALLBACK_TYPE | None = None
        self._cancel_timer: CALLBACK_TYPE | None = None
        self.away_at: datetime | None = None

    @property
    def owners(self) -> list[str]:
        """The room owners' entity ids."""
        return list(self._owners or ())

    def home(self) -> list[str]:
        """The room owners who are at home now."""
        return [o for o in self._owners or () if (s := self._hass.states.get(o)) and s.state == STATE_HOME]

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
        the climate entity, is left as it is. Owners chosen later count as
        just come or gone, so choosing them while all are out turns Away on.
        """
        owners = room_owners(self._entry.options)
        first = self._owners is None
        if owners != self._owners:
            self.stop()
            self._owners = owners
            if owners:
                self._cancel_tracking = async_track_state_change_event(self._hass, list(owners), self._changed)
            if first:
                self._all_away = self._count_all_away()
                return
            self._all_away = False
            self._evaluate()
            return
        # Same owners: the delay or the options may have changed.
        self._schedule_away()

    @callback
    def stop(self) -> None:
        """Stop following the owners."""
        if self._cancel_tracking is not None:
            self._cancel_tracking()
            self._cancel_tracking = None
        self._cancel_away()
        self._all_away = None
        self._left_at = None

    @callback
    def _changed(self, _event: Event[EventStateChangedData]) -> None:
        self._evaluate()

    @callback
    def _evaluate(self) -> None:
        """Act when the last owner leaves, or the first one is back."""
        now_all_away = self._count_all_away()
        if now_all_away is not None:
            before, self._all_away = self._all_away, now_all_away
            if now_all_away and not before:
                self._left_at = dt_util.utcnow()
                self._schedule_away()
            elif not now_all_away and before:
                self._left_at = None
                self._cancel_away()
                if self._option(CONF_HOME_ON_RETURN, True) and self._entry.runtime_data.away:
                    async_set_away(self._hass, self._entry, False, AWAY_SOURCE_PRESENCE)
        self._on_change()

    @callback
    def _schedule_away(self) -> None:
        """Turn Away on after the delay since the last owner left, if it should."""
        self._cancel_away()
        if not (self._all_away and self._left_at and self._option(CONF_AWAY_ON_LEAVE, True)):
            return
        if self._entry.runtime_data.away:
            self._left_at = None  # on already: turning it off by hand lasts until they are back
            return
        delay = min(self._option(CONF_AWAY_DELAY, DEFAULT_AWAY_DELAY), MAX_AWAY_DELAY)
        at = self._left_at + timedelta(minutes=delay)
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
