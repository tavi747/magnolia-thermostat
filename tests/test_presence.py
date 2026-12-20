"""Room presence: the target is lowered while the room is empty, in the periods that react to it."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from custom_components.magnolia_thermostat.presence import presence_setback
from custom_components.magnolia_thermostat.schedule import (
    default_schedule,
    reacts_to_presence,
    validate_schedule,
)

NOW = datetime(2026, 12, 19, 10, 0, tzinfo=timezone.utc)


def test_lowered_once_empty_for_the_delay() -> None:
    went_off = NOW - timedelta(minutes=10)
    assert presence_setback("off", went_off, NOW, 2.0, 10, True) == (2.0, None, None)


def test_waits_out_the_delay() -> None:
    went_off = NOW - timedelta(minutes=4)
    assert presence_setback("off", went_off, NOW, 2.0, 10, True) == (0.0, went_off + timedelta(minutes=10), None)


def test_no_delay_lowers_at_once() -> None:
    assert presence_setback("off", NOW, NOW, 1.5, 0, True) == (1.5, None, None)


@pytest.mark.parametrize("state", ["on", "unavailable", "unknown", None])
def test_not_lowered_unless_nobody_is_detected(state: str | None) -> None:
    assert presence_setback(state, NOW - timedelta(hours=1), NOW, 2.0, 10, True) == (0.0, None, None)


def test_not_lowered_when_the_period_does_not_react_or_no_setback() -> None:
    went_off = NOW - timedelta(hours=1)
    assert presence_setback("off", went_off, NOW, 2.0, 10, False) == (0.0, None, None)
    assert presence_setback("off", went_off, NOW, 0.0, 10, True) == (0.0, None, None)


def test_without_a_return_delay_the_target_goes_back_at_once() -> None:
    assert presence_setback("on", NOW, NOW, 2.0, 10, True, 0, True) == (0.0, None, None)


def test_stays_lowered_until_someone_has_been_back_for_the_return_delay() -> None:
    back = NOW - timedelta(minutes=3)
    assert presence_setback("on", back, NOW, 2.0, 10, True, 5, True) == (2.0, None, back + timedelta(minutes=5))
    back = NOW - timedelta(minutes=5)
    assert presence_setback("on", back, NOW, 2.0, 10, True, 5, True) == (0.0, None, None)


def test_the_return_delay_only_applies_while_lowered() -> None:
    # Someone came in before the empty room's delay ended: nothing was lowered.
    assert presence_setback("on", NOW, NOW, 2.0, 10, True, 5, False) == (0.0, None, None)


def test_a_short_visit_keeps_the_target_lowered() -> None:
    # Lowered, someone came by, then nobody again: no new empty room delay.
    assert presence_setback("off", NOW, NOW, 2.0, 10, True, 5, True) == (2.0, None, None)


@pytest.mark.parametrize("state", ["unavailable", "unknown", None])
def test_an_unknown_sensor_ends_it_at_once(state: str | None) -> None:
    assert presence_setback(state, NOW, NOW, 2.0, 10, True, 5, True) == (0.0, None, None)


def test_a_period_that_stops_reacting_ends_it_at_once() -> None:
    assert presence_setback("on", NOW, NOW, 2.0, 10, False, 5, True) == (0.0, None, None)


def test_default_temperatures_react_except_sleep_away_off() -> None:
    modes = default_schedule()["modes"]
    assert {k: m["presence"] for k, m in modes.items()} == {
        "active": True,
        "sleep": False,
        "away": False,
        "off": False,
    }


def test_saved_schedule_without_the_setting_gets_defaults() -> None:
    schedule = default_schedule()
    schedule["modes"]["cozy"] = {"name": "Cozy", "temp": 23.0, "color": "#123456", "fan": None, "light": None}
    for mode in schedule["modes"].values():
        mode.pop("presence", None)
    out = validate_schedule(schedule)["modes"]
    assert out["active"]["presence"] is True
    assert out["cozy"]["presence"] is True
    assert out["sleep"]["presence"] is False
    assert out["off"]["presence"] is False
    assert reacts_to_presence({"temp": 19.0}, "sleep") is False
    assert reacts_to_presence({"temp": 22.0}, "active") is True


def test_the_checkbox_is_kept_and_checked() -> None:
    schedule = default_schedule()
    schedule["modes"]["sleep"]["presence"] = True
    schedule["modes"]["active"]["presence"] = False
    schedule["modes"]["off"]["presence"] = True  # Off has no target: never lowered
    out = validate_schedule(schedule)["modes"]
    assert out["sleep"]["presence"] is True
    assert out["active"]["presence"] is False
    assert out["off"]["presence"] is False
    schedule["modes"]["sleep"]["presence"] = "yes"
    with pytest.raises(ValueError):
        validate_schedule(schedule)
