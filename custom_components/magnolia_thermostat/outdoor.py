"""The average outdoor temperature over the last days, for the whole hub.

When "Use average temperature" is on in the hub settings, the outdoor sensors
are averaged over the last CONF_OUTDOOR_AVERAGE_DAYS days (see average.py): the
own outdoor sensor, and the weather service while it has no reading. The
recorder's history fills the average in when Home Assistant starts or the
setting is turned on, so it is right at once; after that every change of a
sensor is added as it comes. Each reading is converted to °C from the unit it
was recorded with. Thermostats then decide heating and cooling from
the average instead of the reading of the moment, so a warm afternoon in
winter doesn't switch the A/C to cooling.

Each change of the average (to 0.1 °C) is sent with SIGNAL_OUTDOOR_AVERAGE.
"""

from __future__ import annotations

from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.core import CALLBACK_TYPE, Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.util import dt as dt_util

from .average import OutdoorAverage
from .const import (
    CONF_OUTDOOR,
    CONF_OUTDOOR_AVERAGE,
    CONF_OUTDOOR_AVERAGE_DAYS,
    CONF_OUTDOOR_FALLBACK,
    DEFAULT_OUTDOOR_AVERAGE_DAYS,
    DOMAIN,
    SIGNAL_OUTDOOR_AVERAGE,
    SIGNAL_SCHEDULE,
)
from .data import hub_entry
from .units import sensor_celsius

_LOGGER = logging.getLogger(__name__)
_KEY = f"{DOMAIN}_outdoor_average"
# How often the average is worked out again as time passes.
_REFRESH = timedelta(minutes=5)


def outdoor_average(hass: HomeAssistant) -> OutdoorAverageTracker | None:
    """The hub's tracker, while the hub is loaded."""
    return hass.data.get(_KEY)


class OutdoorAverageTracker:
    """Keeps the average outdoor temperature while the hub setting is on."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        # What the average was last worked out for: (main, fallback, days).
        self._config: tuple[str | None, str | None, int] | None = None
        self._average = OutdoorAverage()
        self._unsubs: list[CALLBACK_TYPE] = []
        self._cancel_settings: CALLBACK_TYPE | None = None
        self._generation = 0
        self.value: float | None = None
        self.since: datetime | None = None

    # ---------------------------------------------------------------- setup

    @callback
    def start(self) -> None:
        self.hass.data[_KEY] = self
        self._cancel_settings = async_dispatcher_connect(self.hass, SIGNAL_SCHEDULE, self._settings_changed)
        self._settings_changed()

    @callback
    def stop(self) -> None:
        self._stop_tracking()
        if self._cancel_settings is not None:
            self._cancel_settings()
            self._cancel_settings = None
        if self.hass.data.get(_KEY) is self:
            del self.hass.data[_KEY]

    @property
    def days(self) -> int:
        return self._config[2] if self._config else 0

    @callback
    def _wanted(self) -> tuple[str | None, str | None, int] | None:
        hub = hub_entry(self.hass)
        options = hub.options if hub else {}
        main, fallback = options.get(CONF_OUTDOOR) or None, options.get(CONF_OUTDOOR_FALLBACK) or None
        if not options.get(CONF_OUTDOOR_AVERAGE) or not (main or fallback):
            return None
        days = options.get(CONF_OUTDOOR_AVERAGE_DAYS, DEFAULT_OUTDOOR_AVERAGE_DAYS)
        return main, fallback, int(days)

    @callback
    def _settings_changed(self) -> None:
        wanted = self._wanted()
        if wanted == self._config:
            return
        self._stop_tracking()
        self._config = wanted
        self._average = OutdoorAverage()
        self.value = self.since = None
        if wanted is None:
            async_dispatcher_send(self.hass, SIGNAL_OUTDOOR_AVERAGE)
            return
        self._generation += 1
        self.hass.async_create_task(self._async_seed(self._generation))

    @callback
    def _stop_tracking(self) -> None:
        while self._unsubs:
            self._unsubs.pop()()

    # -------------------------------------------------------------- history

    async def _async_seed(self, generation: int) -> None:
        """Fill the average in from the recorder, then follow the sensors."""
        main, fallback, days = self._config  # type: ignore[misc]
        now = dt_util.utcnow()
        # An hour early: the average counts whole hours, and a state that
        # changed exactly at the start would otherwise be missed.
        start = now - timedelta(days=days, hours=1)
        history = await self._async_history([e for e in (main, fallback) if e], start, now)
        if generation != self._generation:
            return  # the settings changed meanwhile
        average = OutdoorAverage()
        average.seed(history.get(main, []) if main else [], history.get(fallback, []) if fallback else [])
        # Whatever the sensors report now, in case it is newer than the history.
        for entity_id, key in ((main, "main"), (fallback, "fallback")):
            if entity_id and (state := self.hass.states.get(entity_id)) is not None:
                average.feed(max(now, state.last_changed), **{key: sensor_celsius(state)})
        self._average = average
        ids = [e for e in (main, fallback) if e]
        self._unsubs.append(async_track_state_change_event(self.hass, ids, self._sensor_changed))
        self._unsubs.append(async_track_time_interval(self.hass, self._refresh, _REFRESH))
        self._refresh()

    async def _async_history(
        self, entity_ids: list[str], start: datetime, end: datetime
    ) -> dict[str, list[tuple[datetime, Any]]]:
        """The sensors' temperatures (°C) between start and end, from the recorder (empty without it)."""
        if "recorder" not in self.hass.config.components:
            return {}
        try:
            from homeassistant.components.recorder import get_instance, history  # noqa: PLC0415
        except ImportError:
            return {}
        out: dict[str, list[tuple[datetime, Any]]] = {}
        for entity_id in entity_ids:
            try:
                out[entity_id] = await get_instance(self.hass).async_add_executor_job(
                    _states_during, history, self.hass, start, end, entity_id
                )
            except Exception:  # noqa: BLE001 - a broken history must not stop the thermostats
                _LOGGER.warning("Could not read the history of %s for the outdoor average", entity_id, exc_info=True)
        return out

    # ---------------------------------------------------------------- live

    @callback
    def _sensor_changed(self, event: Event[EventStateChangedData]) -> None:
        if self._config is None:
            return
        main, fallback, _days = self._config
        new = event.data["new_state"]
        state = sensor_celsius(new)
        when = new.last_changed if new is not None else dt_util.utcnow()
        if event.data["entity_id"] == main:
            self._average.feed(when, main=state)
        elif event.data["entity_id"] == fallback:
            self._average.feed(when, fallback=state)
        self._refresh()

    @callback
    def _refresh(self, _now: datetime | None = None) -> None:
        if self._config is None:
            return
        value, since = self._average.average(dt_util.utcnow(), self._config[2])
        value = None if value is None else round(value, 2)
        changed = (None if value is None else round(value, 1)) != (None if self.value is None else round(self.value, 1))
        self.value, self.since = value, since
        if changed:
            async_dispatcher_send(self.hass, SIGNAL_OUTDOOR_AVERAGE)


def _states_during(
    history: Any, hass: HomeAssistant, start: datetime, end: datetime, entity_id: str
) -> list[tuple[datetime, float | None]]:
    """Runs in the recorder's executor: the entity's changes in °C, with the one in effect at the start."""
    result = history.state_changes_during_period(hass, start, end, entity_id, include_start_time_state=True)
    return [(max(s.last_changed, start), sensor_celsius(s)) for s in result.get(entity_id, [])]
