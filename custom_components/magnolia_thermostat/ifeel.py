"""iFeel feedback: the temperature to tell an A/C it has, so the room reaches its target.

An inverter A/C decides from the gap between its setpoint and the temperature it
measures, next to itself. With iFeel it works with a temperature it is told
instead. "Exact" feedback tells it the room's. "Tight" feedback tells it the one
that makes it do what the room needs, so the room stays closer to the target than
the A/C's own wide margins allow.

Kept free of Home Assistant imports so the logic is easy to test.
"""

from __future__ import annotations

from dataclasses import dataclass
import math

TIGHT = "tight"
EXACT = "exact"

# What the A/C is made to do, shown on the panel.
ACTION_START = "start"  # run, starting if it is off
ACTION_MORE = "more"  # keep its power up while it runs
ACTION_HOLD = "hold"  # ease off
ACTION_STOP = "stop"
ACTION_EXACT = "exact"  # the A/C decides from the room's temperature

# The reported temperature stays within this many degrees of the setpoint.
MAX_OFFSET = 5.0


@dataclass(frozen=True)
class Feedback:
    """How the room's temperature becomes the reported one. All in °C, none negative."""

    mode: str = TIGHT
    # Tight: how far short of the target the room makes the A/C start, and keep
    # its power up; and how far past the target it makes the A/C stop.
    start: float = 0.5
    reduce: float = 0.25
    stop: float = 0.5
    # How far short of and past its setpoint the A/C itself starts and stops.
    ac_start: float = 2.0
    ac_stop: float = 1.0


def report(
    room: float, target: float, setpoint: float, cooling: bool, feedback: Feedback, step: float = 1.0
) -> tuple[float, str]:
    """Return (temperature to report, what it makes the A/C do).

    `target` is the exact one; `setpoint` is the one the A/C got, rounded to its
    own step. `step` is the resolution of the reports.
    """
    step = step if step > 0 else 1.0
    # Past the target: warmer than it when heating, colder when cooling.
    past = round(target - room if cooling else room - target, 2)
    if feedback.mode == EXACT:
        return _rounded(_away(setpoint, _capped(past), cooling), step, None), ACTION_EXACT

    if past <= -feedback.start:
        # The further from the target, the harder an inverter A/C works.
        offset, action = min(-feedback.ac_start, past), ACTION_START
    elif past <= -min(feedback.reduce, feedback.start):
        # Short of what starts the A/C, so one that has stopped stays off.
        offset, action = -max(0.0, min(1.0, feedback.ac_start - step)), ACTION_MORE
    elif past >= feedback.stop:
        offset, action = max(feedback.ac_stop, past), ACTION_STOP
    else:
        return _rounded(setpoint, step, None), ACTION_HOLD
    # A value between two steps is rounded to the side that still starts or stops
    # the A/C, and for "more" to the side that doesn't start it.
    up = cooling if action == ACTION_START else not cooling
    return _rounded(_away(setpoint, _capped(offset), cooling), step, up), action


def _capped(offset: float) -> float:
    return max(-MAX_OFFSET, min(MAX_OFFSET, offset))


def _away(setpoint: float, offset: float, cooling: bool) -> float:
    return setpoint - offset if cooling else setpoint + offset


def _rounded(value: float, step: float, up: bool | None) -> float:
    """Round to the step: up, down, or (None) to the nearest, halves up."""
    steps = round(value / step, 6)
    if up is None:
        steps = math.floor(steps + 0.5)
    else:
        steps = math.ceil(steps) if up else math.floor(steps)
    return round(steps * step, 2)
