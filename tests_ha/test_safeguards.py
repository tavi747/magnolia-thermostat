"""Safeguards: a room sensor that went quiet, an A/C that isn't in use, its light, and a relay that was replaced."""

import time

import pytest

from homeassistant.components.persistent_notification import _async_get_or_create_notifications
from homeassistant.config_entries import ConfigEntryState
from homeassistant.util import dt as dt_util

from custom_components.magnolia_thermostat.away import async_set_away

from .helpers import AC, add_room, set_ac
from .test_ifeel_thermostat import ac  # noqa: F401 - a fixture
from .test_room_presence import FLOOR, add_office, all_day, floor  # noqa: F401 - a fixture

OFFICE = "climate.office"
ROOM = "climate.living_room"
SENSOR = "sensor.room"
NEW_FLOOR = "switch.new_floor"
LIGHT = "switch.ac_light"


def read_room(hass, value="20.5", hours_ago=0.0):
    """The room sensor reports a value, that long ago."""
    hass.states.async_remove(SENSOR)
    hass.states.async_set(
        SENSOR, value, {"device_class": "temperature", "unit_of_measurement": "°C"},
        timestamp=time.time() - hours_ago * 3600,
    )


async def evaluate(hass, entity_id):
    """What the thermostat does every minute."""
    await hass.data["climate"].get_entity(entity_id)._async_control()
    await hass.async_block_till_done()


def notices(hass):
    return [n["message"] for n in _async_get_or_create_notifications(hass).values()]


# ------------------------------------------------------- a sensor that went quiet


async def test_a_quiet_room_sensor_stops_the_heating_until_it_reports(hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"))
    assert hass.states.get(FLOOR).state == "on"

    read_room(hass, hours_ago=5.9)
    await evaluate(hass, OFFICE)
    assert hass.states.get(FLOOR).state == "on"
    assert hass.states.get(OFFICE).attributes["sensor_stale_since"] is None
    assert notices(hass) == []

    read_room(hass, hours_ago=6.1)
    await evaluate(hass, OFFICE)
    shown = hass.states.get(OFFICE).attributes
    assert hass.states.get(FLOOR).state == "off"
    assert shown["current_temperature"] is None
    assert dt_util.parse_datetime(shown["sensor_stale_since"]) == hass.states.get(SENSOR).last_reported
    (notice,) = notices(hass)
    assert "Office" in notice and SENSOR in notice

    read_room(hass)
    await evaluate(hass, OFFICE)
    assert hass.states.get(FLOOR).state == "on"
    assert hass.states.get(OFFICE).attributes["sensor_stale_since"] is None
    assert notices(hass) == []


async def test_the_same_value_reported_again_is_fresh(hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"))
    read_room(hass, hours_ago=10)
    # Nothing changes, so only last_reported moves.
    hass.states.async_set(SENSOR, "20.5", hass.states.get(SENSOR).attributes)
    await evaluate(hass, OFFICE)
    assert hass.states.get(FLOOR).state == "on"
    assert notices(hass) == []


async def test_notify_only_keeps_heating_with_the_last_reading(hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"))
    await api("PATCH", "/settings", {"sensor_stale_action": "notify"})
    read_room(hass, hours_ago=7)
    await evaluate(hass, OFFICE)
    assert hass.states.get(FLOOR).state == "on"
    assert hass.states.get(OFFICE).attributes["current_temperature"] == 20.5
    assert len(notices(hass)) == 1

    # Changing the setting applies at once.
    await api("PATCH", "/settings", {"sensor_stale_action": "stop"})
    assert hass.states.get(FLOOR).state == "off"


async def test_the_time_limit_is_a_setting_and_zero_turns_it_off(hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"))
    settings = (await api("GET", "/state"))["settings"]
    assert (settings["sensor_timeout"], settings["sensor_stale_action"]) == (6, "stop")

    read_room(hass, hours_ago=3)
    await api("PATCH", "/settings", {"sensor_timeout": 2})
    assert hass.states.get(FLOOR).state == "off"
    read_room(hass, hours_ago=300)
    await api("PATCH", "/settings", {"sensor_timeout": 0})
    assert hass.states.get(FLOOR).state == "on"
    assert notices(hass) == []


@pytest.mark.parametrize(
    "change", [{"sensor_timeout": 49}, {"sensor_timeout": -1}, {"sensor_timeout": 1.5}, {"sensor_stale_action": "panic"}]
)
async def test_bad_sensor_settings_are_refused(api, change):
    await api("PATCH", "/settings", change, 400)


async def test_deleting_the_room_removes_its_notice(hass, api, floor):  # noqa: F811
    entry = await add_office(hass, api, all_day("active"))
    read_room(hass, hours_ago=7)
    await evaluate(hass, OFFICE)
    assert len(notices(hass)) == 1
    await api("DELETE", f"/thermostats/{entry.entry_id}")
    assert notices(hass) == []


# ------------------------------------------------------- an A/C that isn't in use


@pytest.mark.parametrize("mode", ["cool", "heat"])
async def test_an_unchecked_ac_is_left_to_the_user(hass, api, ac, mode):  # noqa: F811
    entry = await add_room(hass, api, ac_heat_enabled=False, ac_cool_enabled=False)
    set_ac(hass, mode)
    await hass.async_block_till_done()
    assert hass.states.get(AC).state == mode  # season Heating forbids cooling, but not here

    # A new schedule period takes over an A/C in use only.
    entry.runtime_data.apply_period = True
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == mode


async def test_unchecking_the_ac_stops_one_the_thermostat_started(hass, api, ac):  # noqa: F811
    await api("PATCH", "/settings", {"schedule": all_day("active")})
    entry = await add_room(hass, api)
    assert hass.states.get(AC).state == "heat"
    hass.states.async_remove(AC)
    set_ac(hass, "heat")  # an hour ago: past its minimum run time
    await evaluate(hass, ROOM)
    await api("PATCH", f"/thermostats/{entry.entry_id}", {"options": {"ac_heat_enabled": False, "ac_cool_enabled": False}})
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "off"
    # Let go of it now: started by hand, it stays on.
    set_ac(hass, "heat")
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "heat"


async def away_room(hass, api, away_temperature="off", **options):
    """A room with an A/C, scheduled Active all day, that is now away."""
    await api("PATCH", "/settings", {"schedule": all_day("active")})
    entry = await add_room(hass, api, **options)
    await api("PATCH", f"/thermostats/{entry.entry_id}", {"options": {"away_temperature": away_temperature}})
    if hass.states.get(AC).state != "off":
        hass.states.async_remove(AC)
        set_ac(hass, "heat")  # started an hour ago: past its minimum run time
    async_set_away(hass, entry, True)
    await hass.async_block_till_done()
    await evaluate(hass, ROOM)
    return entry


async def test_an_ac_started_by_hand_while_away_is_switched_off(hass, api, ac):  # noqa: F811
    await away_room(hass, api)
    assert hass.states.get(AC).state == "off"

    # Started from its app while nobody is home: no period starts, still it stops.
    set_ac(hass, "heat")
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "off"

    # And again, the next time.
    set_ac(hass, "heat")
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "off"


async def test_an_ac_started_by_hand_while_away_stops_when_the_away_temperature_needs_nothing(hass, api, ac):  # noqa: F811
    # On/off control at the Away temperature (15 °C) in a room at 20 °C: no demand.
    await away_room(hass, api, away_temperature="away", ac_control="on_off")
    assert hass.states.get(AC).state == "off"

    set_ac(hass, "heat", temperature=26)
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "off"


async def test_an_ac_started_by_hand_while_away_waits_for_its_minimum_run(hass, api, ac):  # noqa: F811
    await away_room(hass, api)

    hass.states.async_set(AC, "heat", hass.states.get(AC).attributes)  # just now
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "heat"


async def test_an_ac_started_by_hand_while_away_with_override_is_left_alone(hass, api, ac):  # noqa: F811
    entry = await away_room(hass, api)
    entry.runtime_data.override = True

    set_ac(hass, "heat")
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "heat"


async def test_an_ac_started_by_hand_at_home_is_still_left_alone(hass, api, ac):  # noqa: F811
    await api("PATCH", "/settings", {"schedule": all_day("off")})
    await add_room(hass, api)

    set_ac(hass, "heat")
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "heat"


async def test_an_ac_in_use_still_never_cools_in_heating_weather(hass, api, ac):  # noqa: F811
    await api("PATCH", "/settings", {"schedule": all_day("off")})
    await add_room(hass, api)
    set_ac(hass, "cool")
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "off"


# ------------------------------------------------------- the light after a restart


async def test_an_unavailable_light_does_not_hold_the_ac_after_a_restart(hass, api, ac):  # noqa: F811
    schedule = all_day("off")
    schedule["modes"]["off"]["light"] = "off"
    await api("PATCH", "/settings", {"schedule": schedule})
    hass.states.async_set(LIGHT, "unavailable")
    sent = []

    async def turn(call):
        sent.append(call.data["entity_id"])
        hass.states.async_set(LIGHT, "off")

    await add_room(hass, api, ac_light_entity=LIGHT)
    hass.services.async_register("homeassistant", "turn_off", turn)
    entity = hass.data["climate"].get_entity(ROOM)
    entity._after_restart = True
    entity._ac_owned = True
    set_ac(hass, "heat")
    await evaluate(hass, ROOM)
    assert hass.states.get(AC).state == "off"
    assert sent == []

    # The light gets its state as soon as it is back.
    hass.states.async_set(LIGHT, "on")
    await evaluate(hass, ROOM)
    assert sent in ([LIGHT], [[LIGHT]])


# ------------------------------------------------------- a relay that was replaced


async def test_a_replaced_relay_is_switched_off(hass, api, floor):  # noqa: F811
    entry = await add_office(hass, api, all_day("active"))
    assert hass.states.get(FLOOR).state == "on"
    hass.states.async_set(NEW_FLOOR, "off")
    await api("PATCH", f"/thermostats/{entry.entry_id}", {"options": {"heater_entity": NEW_FLOOR}})
    assert entry.state is ConfigEntryState.LOADED
    assert hass.states.get(FLOOR).state == "off"
    assert hass.states.get(NEW_FLOOR).state == "on"


async def test_the_relay_of_a_deleted_room_is_switched_off(hass, api, floor):  # noqa: F811
    entry = await add_office(hass, api, all_day("active"))
    assert hass.states.get(FLOOR).state == "on"
    await api("DELETE", f"/thermostats/{entry.entry_id}")
    assert hass.states.get(FLOOR).state == "off"


async def test_the_relay_of_a_deleted_room_stays_on_for_another_one(hass, api, floor):  # noqa: F811
    entry = await add_office(hass, api, all_day("active"))
    hass.states.async_set(NEW_FLOOR, "off")
    other = await add_room(hass, api, "Hall", ac_entity=None, floor_enabled=True, heater_entity=NEW_FLOOR)
    # The panel refuses a relay that is in use, but an older configuration may still share one.
    hass.config_entries.async_update_entry(other, options={**other.options, "heater_entity": FLOOR})
    await hass.async_block_till_done()
    assert hass.states.get(FLOOR).state == "on"
    await api("DELETE", f"/thermostats/{entry.entry_id}")
    assert hass.states.get(FLOOR).state == "on"
    await api("DELETE", f"/thermostats/{other.entry_id}")
    assert hass.states.get(FLOOR).state == "off"


async def test_a_reload_keeps_the_relay_on(hass, api, floor):  # noqa: F811
    entry = await add_office(hass, api, all_day("active"))
    calls = []
    hass.bus.async_listen("call_service", lambda event: calls.append(event.data["service"]))
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get(FLOOR).state == "on"
    assert "turn_off" not in calls
