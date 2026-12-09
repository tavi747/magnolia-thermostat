"""Radiator valves: what each valve is told (mode and setpoint)."""

from __future__ import annotations

from custom_components.magnolia_thermostat.trv import trv_command


def test_heats_to_setpoint_rounded_to_step_and_range() -> None:
    attrs = {"hvac_modes": ["off", "heat"], "target_temp_step": 0.5, "min_temp": 5, "max_temp": 30}
    assert trv_command(True, 21.3, attrs) == ("heat", 21.5)
    assert trv_command(True, 34.0, attrs) == ("heat", 30.0)


def test_off_when_room_may_not_heat() -> None:
    assert trv_command(False, 21.0, {"hvac_modes": ["off", "heat"]}) == ("off", None)
    # A valve that reports no modes is assumed to have Off.
    assert trv_command(False, 21.0, {}) == ("off", None)


def test_valve_without_off_gets_its_lowest_setpoint() -> None:
    attrs = {"hvac_modes": ["heat"], "min_temp": 7, "target_temp_step": 0.5}
    assert trv_command(False, 21.0, attrs) == ("heat", 7.0)
    assert trv_command(False, 21.0, {"hvac_modes": ["heat"]}) == ("heat", 5.0)


def test_valve_with_only_auto() -> None:
    attrs = {"hvac_modes": ["off", "auto"]}
    assert trv_command(True, 20.0, attrs) == ("auto", 20.0)
    assert trv_command(False, 20.0, attrs) == ("off", None)
