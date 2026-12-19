"""Room presence: lower the target while the room is empty.

A room with a presence sensor (a binary sensor, on while someone is detected)
can lower its heating target, and raise its cooling target, by a few degrees
once nobody has been detected for some minutes. Only in the periods whose
temperature reacts to room presence: a presence sensor may miss someone asleep,
so a temperature like Sleep can leave it off.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from homeassistant.const import STATE_OFF


def presence_setback(
    state: str | None,
    last_changed: datetime | None,
    now: datetime,
    setback: float,
    delay_minutes: float,
    reacts: bool,
) -> tuple[float, datetime | None]:
    """Return how many °C to lower the target by now, and when that starts while it waits.

    `state` is the presence sensor's state. Only a sensor that reports "off"
    (nobody detected) lowers the target: on, unavailable or unknown leave it
    as it is. The setback starts `delay_minutes` after the sensor went off.
    """
    if not reacts or setback <= 0 or state != STATE_OFF or last_changed is None:
        return 0.0, None
    starts = last_changed + timedelta(minutes=max(delay_minutes, 0))
    if now >= starts:
        return float(setback), None
    return 0.0, starts
