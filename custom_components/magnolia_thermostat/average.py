"""The average outdoor temperature over the last days, kept in hourly buckets.

Kept free of Home Assistant imports so the logic is easy to test: it is fed
temperatures that are in °C already (see units.py).

The outdoor temperature in effect at any moment is the own outdoor sensor's
reading, or the weather service's while the own sensor has none. Each reading
holds until the next change; time with neither reading is left out. The
average is weighted by time, so a sensor that reports often in the afternoon
doesn't outweigh the night.
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime, timedelta
import math
from typing import Any

HOUR = timedelta(hours=1)


def reading(value: Any) -> float | None:
    """A state or attribute as a temperature, or None (unavailable, unknown, not a number)."""
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _hour(t: datetime) -> datetime:
    return t.replace(minute=0, second=0, microsecond=0)


class OutdoorAverage:
    """Time-weighted average of the outdoor temperature in effect.

    Feed it every change of the own sensor ("main") and of the weather service
    ("fallback"), oldest first. Time is kept per hour: degree-seconds and
    seconds with a reading.
    """

    def __init__(self) -> None:
        self._main: float | None = None
        self._fallback: float | None = None
        # The value in effect and since when (None: no reading).
        self._value: float | None = None
        self._since: datetime | None = None
        # Hour start -> [degree-seconds, seconds].
        self._buckets: dict[datetime, list[float]] = {}

    @property
    def value(self) -> float | None:
        """The outdoor temperature in effect now: the own sensor's, else the weather service's."""
        return self._value

    def feed(self, when: datetime, *, main: Any = ..., fallback: Any = ...) -> None:
        """A sensor changed at `when`: pass the new state of the one that changed."""
        if main is not ...:
            self._main = reading(main)
        if fallback is not ...:
            self._fallback = reading(fallback)
        value = self._main if self._main is not None else self._fallback
        self._close(when)
        self._value, self._since = value, when

    def _close(self, until: datetime) -> None:
        """Add the value in effect from its start until `until` to the buckets."""
        start = self._since
        if start is None or until <= start:
            return
        if self._value is not None:
            while start < until:
                end = min(_hour(start) + HOUR, until)
                bucket = self._buckets.setdefault(_hour(start), [0.0, 0.0])
                seconds = (end - start).total_seconds()
                bucket[0] += self._value * seconds
                bucket[1] += seconds
                start = end
        self._since = until

    def average(self, now: datetime, days: float) -> tuple[float | None, datetime | None]:
        """The average over the last `days` days, and since when there is data.

        Whole hours: the hour that holds the window's start counts entirely.
        Returns (None, None) while there is no reading at all in the window.
        """
        self._close(now)
        cutoff = _hour(now - timedelta(days=days))
        self.prune(cutoff)
        total = seconds = 0.0
        first: datetime | None = None
        for hour, (degrees, secs) in sorted(self._buckets.items()):
            if secs <= 0:
                continue
            first = first or hour
            total += degrees
            seconds += secs
        if seconds <= 0:
            return None, None
        return total / seconds, first

    def prune(self, cutoff: datetime) -> None:
        """Forget the hours before `cutoff`."""
        for hour in [h for h in self._buckets if h < cutoff]:
            del self._buckets[hour]

    def seed(
        self,
        main: Iterable[tuple[datetime, Any]],
        fallback: Iterable[tuple[datetime, Any]],
    ) -> None:
        """Replay recorded history: (time, state) of each sensor, any order."""
        events = [(t, 0, s) for t, s in main] + [(t, 1, s) for t, s in fallback]
        events.sort(key=lambda e: (e[0], e[1]))
        for when, which, state in events:
            if which == 0:
                self.feed(when, main=state)
            else:
                self.feed(when, fallback=state)
