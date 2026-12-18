"""Which inputs count while their device is unchecked under Devices."""

from __future__ import annotations

from custom_components.magnolia_thermostat.devices import ac_on, device_flags, floor_on, in_use

ROOM = {
    "heater_entity": "switch.floor",
    "thermostat_request_entity": "binary_sensor.request",
    "power_entity": "sensor.floor_power",
    "ac_entity": "climate.ac",
    "ac_light_entity": "switch.ac_light",
    "ac_power_entity": "sensor.ac_power",
    "window_entity": "binary_sensor.window",
}


def test_everything_in_use_by_default() -> None:
    assert floor_on(ROOM) and ac_on(ROOM)
    assert all(in_use(ROOM, key) for key in ROOM)


def test_unset_input_is_not_in_use() -> None:
    assert not in_use(ROOM, "presence_entity")


def test_unchecked_underfloor_hides_its_inputs_only() -> None:
    room = {**ROOM, "floor_enabled": False}
    for key in ("heater_entity", "thermostat_request_entity", "power_entity"):
        assert not in_use(room, key)
    assert in_use(room, "ac_entity") and in_use(room, "window_entity")


def test_ac_needs_heating_or_cooling_checked() -> None:
    assert in_use({**ROOM, "ac_heat_enabled": False}, "ac_entity")
    assert in_use({**ROOM, "ac_cool_enabled": False}, "ac_power_entity")
    room = {**ROOM, "ac_heat_enabled": False, "ac_cool_enabled": False}
    for key in ("ac_entity", "ac_light_entity", "ac_power_entity"):
        assert not in_use(room, key)
    assert in_use(room, "heater_entity")


def test_unchecking_a_device_reloads_the_entry() -> None:
    # The entry reloads when these change, which adds or removes the device's entities.
    assert device_flags(ROOM) != device_flags({**ROOM, "floor_enabled": False})
    assert device_flags(ROOM) != device_flags({**ROOM, "ac_heat_enabled": False, "ac_cool_enabled": False})
    # One of A/C heating and cooling still checked: the A/C's entities stay, no reload.
    assert device_flags(ROOM) == device_flags({**ROOM, "ac_heat_enabled": False})


def test_confirmation_migrates_without_changing_existing_behavior() -> None:
    from custom_components.magnolia_thermostat.devices import normalize_confirmation, confirmation_entity

    for source, mode, expected in (
        ("climate.ac", "auto", "climate.ac"),
        ("sensor.ac_temperature", "custom", "sensor.ac_temperature"),
        (None, "disabled", None),
    ):
        old = {**ROOM, **({"ifeel_confirm": source} if source else {})}
        migrated = normalize_confirmation(old)
        assert migrated["ifeel_confirm_mode"] == mode
        assert confirmation_entity(migrated) == expected
        assert ("ifeel_confirm" in migrated) == (mode == "custom")
        assert normalize_confirmation(migrated) == migrated


def test_automatic_confirmation_follows_ac_and_only_custom_keeps_override() -> None:
    from custom_components.magnolia_thermostat.devices import ifeel_config, normalize_confirmation

    room = {**ROOM, "ifeel_enabled": True, "ifeel_remote": "gree", "ifeel_emitter": "infrared.ac"}
    for mode, expected in (
        ("auto", "climate.replacement"),
        ("custom", "sensor.ac_temperature"),
        ("disabled", None),
    ):
        options = normalize_confirmation({
            **room, "ifeel_confirm_mode": mode, "ifeel_confirm": "sensor.ac_temperature"
        })
        options["ac_entity"] = "climate.replacement"
        assert ifeel_config(options)["ifeel_confirm"] == expected
        assert ifeel_config({**options, "ifeel_enabled": False}) is None
