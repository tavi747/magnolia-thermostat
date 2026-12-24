"""Room presence: lower the target while the room is empty.

A room with a presence sensor (a binary sensor, on while someone is detected)
can lower its heating target, and raise its cooling target, by a few degrees
once nobody has been detected for some minutes. Only in the periods whose
temperature reacts to room presence: a presence sensor may miss someone asleep,
so a temperature like Sleep can leave it off. Never while Override is on: a
target set by hand stays as it is.

When someone is detected again, the target can stay lowered for a few minutes
more (the return delay): someone passing through, or a pet setting the sensor
off, then doesn't heat the room back up.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from homeassistant.const import STATE_OFF, STATE_ON


def presence_setback(
    state: str | None,
    last_changed: datetime | None,
    now: datetime,
    setback: float,
    delay_minutes: float,
    reacts: bool,
    return_minutes: float = 0,
    lowered: bool = False,
) -> tuple[float, datetime | None, datetime | None]:
    """Return how many °C to lower the target by now, when that starts, and when it ends.

    `state` is the presence sensor's state. Only a sensor that reports "off"
    (nobody detected) lowers the target. The setback starts `delay_minutes`
    after the sensor went off. `lowered` says whether the target is lowered
    now: then it stays lowered while the sensor is off, and once the sensor is
    on again, until it has been on for `return_minutes`. Unavailable or unknown
    ends it at once.
    """
    if not reacts or setback <= 0 or last_changed is None:
        return 0.0, None, None
    if state == STATE_OFF:
        if lowered:
            return float(setback), None, None
        starts = last_changed + timedelta(minutes=max(delay_minutes, 0))
        if now >= starts:
            return float(setback), None, None
        return 0.0, starts, None
    if state == STATE_ON and lowered and return_minutes > 0:
        ends = last_changed + timedelta(minutes=return_minutes)
        if now < ends:
            return float(setback), None, ends
    return 0.0, None, None
