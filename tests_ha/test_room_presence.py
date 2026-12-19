"""Room presence: an empty room lowers its target, in the periods that react to it."""

import time

import pytest

ROOM = "climate.office"
FLOOR = "switch.floor"
PRESENCE = "binary_sensor.presence"


def all_day(mode_id, react=None):
    """The default temperatures, with one in effect all week."""
    modes = {
        "active": {"name": "Active", "temp": 22.0, "color": "#F0883E", "fan": None, "light": None},
        "sleep": {"name": "Sleep", "temp": 22.0, "color": "#6E7BDB", "fan": None, "light": None},
        "away": {"name": "Away", "temp": 15.0, "color": "#2BA89A", "fan": None, "light": None},
        "off": {"name": "Off", "temp": None, "color": "#9AA0A6", "fan": None, "light": None},
    }
    if react is not None:
        modes[mode_id]["presence"] = react
    day = [{"s": 0, "m": mode_id}]
    return {"modes": modes, "profiles": [], "days": [day] * 7, "overrides": []}


@pytest.fixture
async def floor(hass, integration):
    """An underfloor relay that does what it is told (the thermostat calls homeassistant.turn_on/off)."""
    hass.states.async_set(FLOOR, "off")

    async def turn(call):
        for entity_id in call.data["entity_id"] if isinstance(call.data["entity_id"], list) else [call.data["entity_id"]]:
            hass.states.async_set(entity_id, "on" if call.service == "turn_on" else "off")

    hass.services.async_register("homeassistant", "turn_on", turn)
    hass.services.async_register("homeassistant", "turn_off", turn)


async def add_office(hass, api, schedule, presence="on", empty_for=0, **options):
    await api("PATCH", "/settings", {"schedule": schedule})
    hass.states.async_set("binary_sensor.window", "off")
    hass.states.async_set("sensor.room", "20.5", {"device_class": "temperature", "unit_of_measurement": "°C"})
    hass.states.async_set(PRESENCE, presence, timestamp=time.time() - empty_for * 60)
    body = {
        "name": "Office",
        "options": {
            "window_entity": "binary_sensor.window",
            "temperature_entity": "sensor.room",
            "heater_entity": FLOOR,
            "presence_entity": PRESENCE,
            **options,
        },
    }
    answer = await api("POST", "/thermostats", body)
    await hass.async_block_till_done()
    return hass.config_entries.async_get_entry(answer["entry_id"])


async def test_an_empty_room_lowers_the_target_after_the_delay(hass, api, floor):
    await add_office(hass, api, all_day("active"), presence="on")
    shown = hass.states.get(ROOM)
    assert shown.attributes["temperature"] == 22.0
    assert shown.attributes["presence_setback"] == 0
    assert shown.attributes["presence_reacts"] is True
    assert hass.states.get(FLOOR).state == "on"  # 20.5 °C, heating to 22

    # Nobody for a moment: the delay (10 minutes by default) runs.
    hass.states.async_set(PRESENCE, "off")
    await hass.async_block_till_done()
    shown = hass.states.get(ROOM)
    assert shown.attributes["presence_setback"] == 0
    assert shown.attributes["presence_setback_at"] is not None
    assert hass.states.get(FLOOR).state == "on"

    # Nobody for 10 minutes: heating to 20, the room is warm enough.
    hass.states.async_set(PRESENCE, "off", timestamp=time.time() - 601, force_update=True)
    await hass.async_block_till_done()
    shown = hass.states.get(ROOM)
    assert shown.attributes["presence_setback"] == 2.0
    assert shown.attributes["temperature"] == 22.0  # the set target is shown as it is
    assert hass.states.get(FLOOR).state == "off"

    # Someone is back: at once.
    hass.states.async_set(PRESENCE, "on")
    await hass.async_block_till_done()
    assert hass.states.get(ROOM).attributes["presence_setback"] == 0
    assert hass.states.get(FLOOR).state == "on"


async def test_a_temperature_that_does_not_react_keeps_its_target(hass, api, floor):
    # Sleep doesn't react unless it is checked.
    await add_office(hass, api, all_day("sleep"), presence="off", empty_for=60)
    shown = hass.states.get(ROOM)
    assert shown.attributes["presence_reacts"] is False
    assert shown.attributes["presence_setback"] == 0
    assert hass.states.get(FLOOR).state == "on"


async def test_checked_sleep_reacts_with_the_rooms_own_setback(hass, api, floor):
    await add_office(hass, api, all_day("sleep", react=True), presence="off", empty_for=60, presence_setback=1.0)
    shown = hass.states.get(ROOM)
    assert shown.attributes["presence_setback"] == 1.0
    assert hass.states.get(FLOOR).state == "on"  # 20.5 °C is still below 21 - 0.3


async def test_unavailable_sensor_or_zero_setback_change_nothing(hass, api, floor):
    entry = await add_office(hass, api, all_day("active"), presence="unavailable", empty_for=60)
    assert hass.states.get(ROOM).attributes["presence_setback"] == 0
    hass.config_entries.async_update_entry(entry, options={**entry.options, "presence_setback": 0})
    hass.states.async_set(PRESENCE, "off", timestamp=time.time() - 3600)
    await hass.async_block_till_done()
    assert hass.states.get(ROOM).attributes["presence_setback"] == 0
    assert hass.states.get(FLOOR).state == "on"
