"""iFeel feedback: the temperature an A/C is told, for a room at a given temperature."""

from __future__ import annotations

import pytest

from custom_components.magnolia_thermostat.ifeel import EXACT, Feedback, report

TIGHT = Feedback()


@pytest.mark.parametrize(
    ("room", "told", "action"),
    [
        (24.4, 23, "start"),  # 0.6 short: the A/C starts at setpoint - 2
        (24.5, 23, "start"),
        (24.6, 24, "more"),  # keeps its power up, but doesn't start
        (24.7, 24, "more"),
        (24.8, 25, "hold"),
        (25.0, 25, "hold"),
        (25.4, 25, "hold"),
        (25.5, 26, "stop"),  # the A/C stops at setpoint + 1
        (26.0, 26, "stop"),
    ],
)
def test_tight_heating(room: float, told: float, action: str) -> None:
    assert report(room, 25.0, 25.0, False, TIGHT) == (told, action)


@pytest.mark.parametrize(
    ("room", "told", "action"),
    [(25.5, 27, "start"), (25.3, 26, "more"), (25.1, 25, "hold"), (24.6, 25, "hold"), (24.5, 24, "stop")],
)
def test_tight_cooling_mirrors_heating(room: float, told: float, action: str) -> None:
    assert report(room, 25.0, 25.0, True, TIGHT) == (told, action)


def test_further_from_the_target_asks_for_more_up_to_a_limit() -> None:
    assert report(21.5, 25.0, 25.0, False, TIGHT)[0] == 21  # 3.5 short
    assert report(10.0, 25.0, 25.0, False, TIGHT)[0] == 20
    assert report(35.0, 25.0, 25.0, False, TIGHT)[0] == 30
    assert report(35.0, 25.0, 25.0, True, TIGHT)[0] == 30


def test_exact_target_decides_though_the_ac_has_whole_degrees() -> None:
    # Target 22.5, A/C set to 22.
    assert report(22.0, 22.5, 22.0, False, TIGHT) == (20, "start")
    assert report(22.5, 22.5, 22.0, False, TIGHT) == (22, "hold")
    assert report(23.0, 22.5, 22.0, False, TIGHT) == (23, "stop")


@pytest.mark.parametrize("cooling", [False, True])
def test_half_degree_setpoint_still_starts_and_stops_the_ac(cooling: bool) -> None:
    sign = -1 if cooling else 1
    cold = report(22.5 - sign, 22.5, 22.5, cooling, TIGHT)[0]
    assert (22.5 - cold) * sign >= 2
    warm = report(22.5 + sign, 22.5, 22.5, cooling, TIGHT)[0]
    assert (warm - 22.5) * sign >= 1
    # Less than what starts it.
    more, action = report(22.5 - sign * 0.3, 22.5, 22.5, cooling, TIGHT)
    assert action == "more" and 0 <= (22.5 - more) * sign < 2


def test_more_never_starts_an_ac_with_a_narrow_margin() -> None:
    assert report(24.7, 25.0, 25.0, False, Feedback(ac_start=1)) == (25, "more")


def test_exact_feedback_reports_the_room_as_the_ac_should_see_it() -> None:
    exact = Feedback(mode=EXACT)
    assert report(24.0, 25.0, 25.0, False, exact) == (24, "exact")
    assert report(27.0, 25.0, 25.0, True, exact) == (27, "exact")
    assert report(24.3, 25.0, 25.0, False, exact, 0.1) == (24.3, "exact")
    # The A/C was set to 22 for a target of 22.5: told 21, it sees the same gap.
    assert report(21.5, 22.5, 22.0, False, exact) == (21, "exact")


def test_finer_reports_are_used_when_the_ac_takes_them() -> None:
    assert report(22.0, 25.0, 25.0, False, TIGHT, 0.5) == (22, "start")
    assert report(24.7, 25.0, 25.0, False, TIGHT, 0.5) == (24, "more")


def test_reduce_past_start_counts_as_start() -> None:
    assert report(24.7, 25.0, 25.0, False, Feedback(start=0.3, reduce=1.0)) == (23, "start")
    assert report(24.8, 25.0, 25.0, False, Feedback(start=0.3, reduce=1.0)) == (25, "hold")
