"""The average outdoor temperature: time-weighted, own sensor first, weather service as backup."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from custom_components.magnolia_thermostat.average import OutdoorAverage

T0 = datetime(2026, 12, 1, tzinfo=timezone.utc)


def h(hours: float) -> datetime:
    return T0 + timedelta(hours=hours)


def test_weighted_by_time_not_by_number_of_readings() -> None:
    avg = OutdoorAverage()
    avg.feed(h(0), main="0")  # 0 °C for 18 hours
    for i in range(12):  # 12 readings of 20 °C in the last 6 hours
        avg.feed(h(18 + i / 2), main="20")
    value, since = avg.average(h(24), days=1)
    assert value == pytest.approx(5.0)
    assert since == h(0)


def test_weather_service_stands_in_only_while_own_sensor_has_no_reading() -> None:
    avg = OutdoorAverage()
    avg.seed(
        main=[(h(0), "10"), (h(6), "unavailable"), (h(12), "10")],
        fallback=[(h(0), "30"), (h(18), "30")],
    )
    value, _ = avg.average(h(24), days=1)
    # 18 hours of the own sensor at 10 °C, 6 hours of the weather service at 30 °C.
    assert value == pytest.approx(15.0)
    assert avg.value == 10.0


def test_time_with_no_reading_at_all_is_left_out() -> None:
    avg = OutdoorAverage()
    avg.feed(h(0), main="4")
    avg.feed(h(10), main="unknown")
    avg.feed(h(20), main="8")
    value, _ = avg.average(h(30), days=2)
    assert value == pytest.approx(6.0)


def test_old_days_drop_out_of_the_window() -> None:
    avg = OutdoorAverage()
    avg.feed(h(0), main="-10")
    avg.feed(h(48), main="10")
    value, since = avg.average(h(72), days=1)
    assert value == pytest.approx(10.0)
    assert since == h(48)


def test_no_reading_gives_none() -> None:
    avg = OutdoorAverage()
    assert avg.average(h(1), days=3) == (None, None)
    avg.feed(h(0), main="unavailable", fallback=None)
    assert avg.average(h(5), days=3) == (None, None)


def test_live_reading_counts_until_now() -> None:
    avg = OutdoorAverage()
    avg.feed(h(0), main="2")
    assert avg.average(h(1), days=3)[0] == pytest.approx(2.0)
    avg.feed(h(1), main="4")
    assert avg.average(h(2), days=3)[0] == pytest.approx(3.0)
