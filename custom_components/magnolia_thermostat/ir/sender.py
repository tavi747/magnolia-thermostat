"""Keeps an A/C informed of one temperature.

A temperature given to the sender goes out at once, and again every interval,
because an A/C returns to its own sensor when the reports stop. The thermostat must
keep giving it, even unchanged: after EXPIRE_AFTER without that, the reports stop,
so a thermostat that stopped working can't leave the A/C with an old value.

Some remotes send the temperature only together with the mode, set temperature and fan
speed. Those are taken from the A/C's climate entity for each report. Nothing is sent
while the A/C is off, because that would turn it on.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import replace
from datetime import datetime
import logging

from homeassistant.const import (
    ATTR_ENTITY_ID,
    ATTR_UNIT_OF_MEASUREMENT,
    EVENT_CALL_SERVICE,
    STATE_UNAVAILABLE,
    UnitOfTemperature,
)
from homeassistant.core import CALLBACK_TYPE, Context, Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import TemperatureConverter

from .command import async_send_report, async_send_state
from .const import (
    CONFIRM_WITHIN,
    EXPIRE_AFTER,
    HOLD_AFTER_CHANGE,
    HOLD_AFTER_COMMAND,
    MIN_SPACING,
    RETRY_AFTER,
)
from .protocol.command import State
from .protocol.profile import Profile, ProfileError
from .settings import NotNow, read_settings

_LOGGER = logging.getLogger(__name__)


class IFeelSender:
    """Sends the temperature of one A/C, and checks that the A/C shows it."""

    def __init__(
        self,
        hass: HomeAssistant,
        name: str,
        profile: Profile,
        emitter: str,
        interval: float,
        confirm: str | None,
        climate: str | None = None,
    ) -> None:
        """Set up a sender; `interval` is in seconds."""
        self.hass = hass
        self.name = name
        self.profile = profile
        self.emitter = emitter
        self.interval = interval
        self.confirm_entity = confirm
        # The A/C's own settings go with each report, when the remote can't send it alone.
        self.climate_entity = climate
        self._settings: State | None = None
        self._hold_until = 0.0
        # The temperature being reported (None: no reports), and when one last went out.
        self.reported: float | None = None
        self.last_sent: datetime | None = None
        self._lock = asyncio.Lock()
        self._listeners: list[Callable[[], None]] = []
        self._unsubscribe: list[CALLBACK_TYPE] = []
        self._cancel_timer: CALLBACK_TYPE | None = None
        self._cancel_confirm: CALLBACK_TYPE | None = None
        # Loop times: when the temperature was last given, the last try, and the next try that is due.
        self._written = 0.0
        self._tried: float | None = None
        self._due = 0.0
        self._failing = False
        self._mismatch_since: float | None = None

    # -------------------------------------------------------------- lifetime

    @callback
    def start(self) -> None:
        """Follow the emitter and the confirming entity."""
        watched = [self.emitter, *([self.confirm_entity] if self.confirm_entity else [])]
        self._unsubscribe.append(async_track_state_change_event(self.hass, watched, self._input_changed))
        if self.climate_entity is not None:
            self._settings = self.settings()[0]
            self._unsubscribe.append(
                async_track_state_change_event(self.hass, [self.climate_entity], self._climate_changed)
            )
            self._unsubscribe.append(self.hass.bus.async_listen(EVENT_CALL_SERVICE, self._service_called))

    @callback
    def stop(self) -> None:
        """Stop for good."""
        while self._unsubscribe:
            self._unsubscribe.pop()()
        self._end()

    @callback
    def add_listener(self, listener: Callable[[], None]) -> CALLBACK_TYPE:
        """Call the listener after every change."""
        self._listeners.append(listener)
        return lambda: self._listeners.remove(listener)

    @callback
    def _notify(self) -> None:
        for listener in list(self._listeners):
            listener()

    @callback
    def _input_changed(self, _event: object) -> None:
        self._check_confirmed()
        self._notify()

    # ------------------------------------------------------ the A/C's settings

    def settings(self) -> tuple[State | None, str | None]:
        """Return the settings that go with a report, or why there can't be one now."""
        if self.climate_entity is None or self.profile.command is None:
            return None, None
        try:
            return read_settings(self.hass, self.climate_entity, self.profile.command), None
        except NotNow as err:
            return None, str(err)

    @property
    def waiting(self) -> bool:
        """A command to the A/C comes first: the next report goes out soon after it."""
        return self.reported is not None and self.hass.loop.time() < self._hold_until

    @callback
    def _climate_changed(self, _event: object) -> None:
        """Send other settings soon, so that the A/C doesn't keep older ones from a report."""
        settings = self.settings()[0]
        if settings != self._settings:
            self._settings = settings
            self._hold(HOLD_AFTER_CHANGE, soon=True)
        self._check_confirmed()
        self._notify()

    @callback
    def _service_called(self, event: Event) -> None:
        """The A/C gets a command: wait until its climate entity shows it."""
        if event.data.get("domain") != "climate":
            return
        data = event.data.get("service_data") or {}
        target = data.get(ATTR_ENTITY_ID) or ()
        entities = [target] if isinstance(target, str) else target
        # Which entities an area, device, floor or label means isn't looked up: it may be this one.
        wide = "all" in entities or any(data.get(f"{key}_id") for key in ("area", "device", "floor", "label"))
        if wide or self.climate_entity in entities:
            self._hold(HOLD_AFTER_COMMAND)

    @callback
    def _hold(self, seconds: float, *, soon: bool = False) -> None:
        now = self.hass.loop.time()
        self._hold_until = max(self._hold_until, now + seconds)
        if self.reported is not None:
            self._due = self._hold_until if soon else max(self._due, self._hold_until)
            self._schedule()

    # --------------------------------------------------------------- sending

    @property
    def available(self) -> bool:
        """The emitter can be used."""
        state = self.hass.states.get(self.emitter)
        return state is not None and state.state != STATE_UNAVAILABLE

    async def async_report(self, temperature: float, context: Context | None = None) -> None:
        """Report this temperature from now on. Raises ProfileError when it can't be sent."""
        value = self.profile.normalize(temperature)
        now = self.hass.loop.time()
        self._written = now
        if value != self.reported:
            self.reported = value
            self._mismatch_since = None
            self._check_confirmed()
            self._due = max(now, self._hold_until, now if self._tried is None else self._tried + MIN_SPACING)
            self._notify()
            if self._due <= now:
                await self._async_send(context)
                return
        self._schedule()

    @callback
    def clear(self) -> None:
        """Stop the reports now. The next temperature that is written starts them again."""
        self._end()
        self._notify()

    async def _async_send(self, context: Context | None = None) -> None:
        async with self._lock:
            value = self.reported
            if value is None:
                return
            now = self.hass.loop.time()
            if now < self._hold_until:  # a command came while the previous report went out
                self._due = self._hold_until
                self._schedule()
                return
            settings, _reason = self.settings()
            if self.climate_entity is not None and settings is None:
                self._due = now + self.interval  # or sooner, when the settings change
                self._schedule()
                self._notify()
                return
            self._tried = now
            try:
                if settings is None:
                    await async_send_report(self.hass, self.emitter, self.profile, value, context)
                else:
                    await async_send_state(
                        self.hass, self.emitter, self.profile, replace(settings, room=value), context
                    )
            except (HomeAssistantError, ProfileError) as err:
                if not self._failing:
                    _LOGGER.warning("%s: could not send the temperature through %s: %s", self.name, self.emitter, err)
                self._failing = True
                wait: float = RETRY_AFTER
            else:
                if self._failing:
                    _LOGGER.info("%s: sending the temperature works again", self.name)
                self._failing = False
                self.last_sent = dt_util.utcnow()
                wait = self.interval
            if self.reported is None:
                return  # stopped meanwhile
            # A value that changed while this one went out is sent next.
            self._due = max(self._hold_until, self._tried + (wait if value == self.reported else MIN_SPACING))
            self._schedule()
        self._notify()

    @callback
    def _schedule(self) -> None:
        """Wake up for the next report, or when the temperature gets too old."""
        if self._cancel_timer is not None:
            self._cancel_timer()
        wake = min(self._due, self._written + EXPIRE_AFTER)
        self._cancel_timer = async_call_later(
            self.hass, max(0.0, wake - self.hass.loop.time()), self._async_timer
        )

    async def _async_timer(self, _now: datetime) -> None:
        self._cancel_timer = None
        now = self.hass.loop.time()
        if now >= self._written + EXPIRE_AFTER:
            _LOGGER.info("%s: no new temperature for %d minutes; reports stopped", self.name, EXPIRE_AFTER // 60)
            self._end()
            self._notify()
        elif now >= self._due:
            await self._async_send()
        else:
            self._schedule()

    @callback
    def _end(self) -> None:
        for cancel in (self._cancel_timer, self._cancel_confirm):
            if cancel is not None:
                cancel()
        self._cancel_timer = self._cancel_confirm = None
        self.reported = None
        self._mismatch_since = None

    # ----------------------------------------------------------- confirmation

    def _shown(self) -> float | None:
        """The temperature (°C) the confirming entity shows, or None."""
        state = self.hass.states.get(self.confirm_entity) if self.confirm_entity else None
        if state is None:
            return None
        if state.domain == "climate":
            reading, unit = state.attributes.get("current_temperature"), self.hass.config.units.temperature_unit
        else:
            reading, unit = state.state, state.attributes.get(ATTR_UNIT_OF_MEASUREMENT) or UnitOfTemperature.CELSIUS
        try:
            return TemperatureConverter.convert(float(reading), unit, UnitOfTemperature.CELSIUS)
        except (TypeError, ValueError, HomeAssistantError):
            return None

    def _matches(self) -> bool | None:
        """Whether the A/C shows the reported temperature; None when there is nothing to compare."""
        if self.reported is None or (shown := self._shown()) is None:
            return None
        if self.climate_entity is not None and self.settings()[0] is None:
            return None  # nothing is sent now
        # An A/C may show whole degrees only.
        return abs(shown - self.reported) <= (0.3 if self.profile.step == 1 else 0.55)

    @property
    def confirmed(self) -> bool | None:
        """True or False, or None while the A/C may still be about to show it."""
        matches = self._matches()
        if matches is not False:
            return matches
        since = self._mismatch_since
        if since is None or self.hass.loop.time() - since < CONFIRM_WITHIN:
            return None
        return False

    @callback
    def _check_confirmed(self) -> None:
        """Start or stop the time the A/C gets to show the temperature."""
        if self._matches() is not False:
            self._mismatch_since = None
            if self._cancel_confirm is not None:
                self._cancel_confirm()
                self._cancel_confirm = None
            return
        if self._mismatch_since is not None:
            return
        self._mismatch_since = self.hass.loop.time()
        if self._cancel_confirm is not None:
            self._cancel_confirm()

        @callback
        def _late(_now: datetime) -> None:
            self._cancel_confirm = None
            self._notify()

        self._cancel_confirm = async_call_later(self.hass, CONFIRM_WITHIN + 0.1, _late)
