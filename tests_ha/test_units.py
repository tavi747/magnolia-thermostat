"""Fahrenheit installations, and sensors with a unit of their own: °C inside, converted at the edges."""

from datetime import timedelta

import pytest

from homeassistant.const import UnitOfTemperature
from homeassistant.core import State
from homeassistant.helpers.restore_state import async_get
from homeassistant.helpers.temperature import display_temp
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import TemperatureConverter
from homeassistant.util.unit_system import METRIC_SYSTEM, US_CUSTOMARY_SYSTEM

from custom_components.magnolia_thermostat.outdoor import outdoor_average

from .helpers import AC, IFEEL, add_room, set_ac
from .test_override_first import set_by_hand
from .test_room_presence import FLOOR, add_office, all_day, floor  # noqa: F401 - a fixture

C, F, K = UnitOfTemperature.CELSIUS, UnitOfTemperature.FAHRENHEIT, UnitOfTemperature.KELVIN
OFFICE = "climate.office"
ROOM = "climate.living_room"
VALVE = "climate.valve"


@pytest.fixture
def fahrenheit(hass):
    """A Home Assistant set to US customary units. Named first in a test, so it is set before the integration loads."""
    hass.config.units = US_CUSTOMARY_SYSTEM


def set_sensor(hass, entity_id, value, unit):
    attributes = {"device_class": "temperature"} | ({"unit_of_measurement": unit} if unit else {})
    hass.states.async_set(entity_id, str(value), attributes)


async def evaluate(hass, entity_id):
    await hass.data["climate"].get_entity(entity_id)._async_control()
    await hass.async_block_till_done()


@pytest.fixture
async def devices(hass, integration):
    """An A/C and a valve that work in °C with their own step, as Home Assistant shows them. Returns the setpoints they got."""
    assert await async_setup_component(hass, "climate", {})
    sent = []

    def update(entity_id, state=None, **attributes):
        shown = hass.states.get(entity_id)
        hass.states.async_set(entity_id, state or shown.state, {**shown.attributes, **attributes})

    async def set_mode(call):
        update(call.data["entity_id"], call.data["hvac_mode"])

    async def turn_off(call):
        update(call.data["entity_id"], "off")

    async def set_temperature(call):
        entity_id, value = call.data["entity_id"], call.data["temperature"]
        sent.append((entity_id, value))
        unit, step = hass.config.units.temperature_unit, hass.states.get(entity_id).attributes.get("target_temp_step", 1)
        native = round(TemperatureConverter.convert(value, unit, C) / step) * step
        # How a climate entity shows its setpoint: whole degrees on a Fahrenheit system.
        update(entity_id, temperature=display_temp(hass, native, C, 0.1 if unit == C else 1))

    async def set_fan(call):
        update(call.data["entity_id"], fan_mode=call.data["fan_mode"])

    for service, handler in (
        ("set_hvac_mode", set_mode), ("turn_off", turn_off), ("set_temperature", set_temperature), ("set_fan_mode", set_fan),
    ):
        hass.services.async_register("climate", service, handler)
    return sent


async def quiet_room(hass, api, devices, **options):
    """A room whose devices weren't told anything yet: its schedule is Off."""
    await api("PATCH", "/settings", {"schedule": all_day("off")})
    room = await add_room(hass, api, **options)
    devices.clear()
    return room


FAHRENHEIT_AC = {"temperature": 75, "min_temp": 61, "max_temp": 86, "target_temp_step": 1}
CELSIUS_AC = {"temperature": 24, "min_temp": 16, "max_temp": 30, "target_temp_step": 1}


def by_hand(hass, entry, entity_id=ROOM, mode="heat", target=22.0):
    """Set the thermostat by hand, in its own °C."""
    entry.runtime_data.override = True
    entity = hass.data["climate"].get_entity(entity_id)
    entity._attr_hvac_mode = mode
    entity._attr_native_target_temperature = target
    return evaluate(hass, entity_id)


# ---------------------------------------------------------------- the room


@pytest.mark.parametrize(
    ("value", "unit", "shown", "relay"),
    [
        (70, F, 21.1, "on"), (74, F, 23.3, "off"), (294, K, 20.9, "on"), (297, K, 23.9, "off"),
        (21, C, 21, "on"), (23, C, 23, "off"), (21, None, 21, "on"),
    ],
)
async def test_the_room_sensor_has_its_own_unit(hass, api, floor, value, unit, shown, relay):  # noqa: F811
    await add_office(hass, api, all_day("active"))  # 22 °C
    set_sensor(hass, "sensor.room", value, unit)
    await hass.async_block_till_done()
    await evaluate(hass, OFFICE)
    assert hass.states.get(OFFICE).attributes["current_temperature"] == shown
    assert hass.states.get(FLOOR).state == relay


async def test_a_fahrenheit_room_is_heated(fahrenheit, hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"))
    set_sensor(hass, "sensor.room", 70, F)
    await hass.async_block_till_done()
    await evaluate(hass, OFFICE)
    shown = hass.states.get(OFFICE).attributes
    assert (shown["current_temperature"], shown["temperature"]) == (70, 71.6)
    assert hass.states.get(FLOOR).state == "on"


# --------------------------------------------------------- outdoors, and its average


@pytest.mark.parametrize(("value", "heat", "cool"), [(40, True, False), (90, False, True)])
async def test_the_outdoor_sensor_in_fahrenheit(hass, api, devices, value, heat, cool):
    set_sensor(hass, "sensor.outdoor", value, F)
    await api("PATCH", "/settings", {"outdoor_entity": "sensor.outdoor"})
    await add_room(hass, api)
    shown = hass.states.get(ROOM).attributes
    assert (shown["heat_allowed"], shown["cool_allowed"]) == (heat, cool)
    assert shown["outdoor_temperature"] == round((value - 32) / 1.8, 2)


async def test_the_fallback_sensor_has_its_own_unit(hass, api, devices):
    set_sensor(hass, "sensor.outdoor", 5, C)
    set_sensor(hass, "sensor.weather", 50, F)
    await api("PATCH", "/settings", {"outdoor_entity": "sensor.outdoor", "outdoor_fallback_entity": "sensor.weather"})
    await add_room(hass, api)
    assert hass.states.get(ROOM).attributes["outdoor_temperature"] == 5
    hass.states.async_set("sensor.outdoor", "unavailable")
    await evaluate(hass, ROOM)
    assert hass.states.get(ROOM).attributes["outdoor_temperature"] == 10


async def test_the_average_mixes_units(hass, api, devices, monkeypatch):
    from homeassistant.components import recorder
    from homeassistant.components.recorder import history

    now = dt_util.utcnow()

    def past(entity_id, value, unit, hours):
        return State(entity_id, value, {"unit_of_measurement": unit} if unit else {}, last_changed=now - timedelta(hours=hours))

    # 10 °C all along: the sensor's unit was changed, then the weather service stood in.
    states = {
        "sensor.outdoor": [past("sensor.outdoor", "10", C, 9), past("sensor.outdoor", "50", F, 6), past("sensor.outdoor", "unavailable", None, 3)],
        "sensor.weather": [past("sensor.weather", "283.15", K, 9)],
    }
    monkeypatch.setattr(recorder, "get_instance", lambda hass: hass)
    monkeypatch.setattr(history, "state_changes_during_period", lambda hass, start, end, entity_id, **_: {entity_id: states[entity_id]})
    hass.config.components.add("recorder")
    set_sensor(hass, "sensor.outdoor", 50, F)
    set_sensor(hass, "sensor.weather", 283.15, K)
    await api("PATCH", "/settings", {
        "outdoor_entity": "sensor.outdoor", "outdoor_fallback_entity": "sensor.weather", "outdoor_average": True,
    })
    tracker = outdoor_average(hass)
    assert tracker.value == 10
    assert tracker._average.value == pytest.approx(10)  # now
    set_sensor(hass, "sensor.outdoor", 32, F)
    await hass.async_block_till_done()
    assert tracker._average.value == 0  # a live change
    hass.states.async_set("sensor.outdoor", "unavailable")
    await hass.async_block_till_done()
    assert tracker._average.value == pytest.approx(10)
    hass.config.components.remove("recorder")


# ------------------------------------------------------------- what devices are told


@pytest.mark.parametrize(
    ("units", "ac", "target", "setpoint"),
    [
        (METRIC_SYSTEM, CELSIUS_AC, 22, 22),
        (METRIC_SYSTEM, CELSIUS_AC, 35, 30),
        (US_CUSTOMARY_SYSTEM, FAHRENHEIT_AC, 22, 72),
        (US_CUSTOMARY_SYSTEM, FAHRENHEIT_AC, 35, 86),
        (US_CUSTOMARY_SYSTEM, {**FAHRENHEIT_AC, "target_temp_step": 0.5}, 22, 71.5),
    ],
)
async def test_the_ac_is_told_in_the_systems_unit(hass, api, devices, units, ac, target, setpoint):
    hass.config.units = units
    set_ac(hass, "off", **ac)
    room = await quiet_room(hass, api, devices)
    await by_hand(hass, room, target=target)
    assert devices[-1] == (AC, setpoint)


async def test_an_ac_that_rounds_in_celsius_is_not_told_again(fahrenheit, hass, api, devices, caplog):
    """71 °F becomes 22 °C in the A/C, which Home Assistant shows as 72 °F."""
    set_ac(hass, "off", **FAHRENHEIT_AC)
    room = await quiet_room(hass, api, devices)
    await by_hand(hass, room, target=(71 - 32) / 1.8)
    assert devices == [(AC, 71)]
    assert hass.states.get(AC).attributes["temperature"] == 72
    await check_later(hass)
    assert devices == [(AC, 71)]
    assert "still reports" not in caplog.text
    # One degree is a change all the same, though the A/C seems to be there already.
    await by_hand(hass, room, target=(73 - 32) / 1.8)
    assert devices[1:] == [(AC, 73)]


async def check_later(hass, times=6):
    """The checks that follow a command, each after its 2 minutes."""
    entity = hass.data["climate"].get_entity(ROOM)
    for _ in range(times):
        entity._ac_verify = {k: (v, at - timedelta(minutes=5), n) for k, (v, at, n) in entity._ac_verify.items()}
        await evaluate(hass, ROOM)


@pytest.mark.parametrize("target", range(18, 28))
async def test_an_ac_that_rounds_in_fahrenheit_is_not_told_again(hass, api, devices, caplog, target):
    """On a °C system: 22 °C becomes 72 °F in the A/C, which Home Assistant shows as 22.2 °C."""

    async def set_temperature(call):
        devices.append(call.data["temperature"])
        shown, native = hass.states.get(AC), round(TemperatureConverter.convert(call.data["temperature"], C, F))
        hass.states.async_set(AC, shown.state, {**shown.attributes, "temperature": display_temp(hass, native, F, 0.1)})

    set_ac(hass, "off", **CELSIUS_AC)
    room = await quiet_room(hass, api, devices)
    hass.services.async_register("climate", "set_temperature", set_temperature)
    await by_hand(hass, room, target=target)
    await check_later(hass)
    assert devices == [target]
    assert "still reports" not in caplog.text


@pytest.mark.parametrize(("step", "before"), [(0.5, 21.5), (0.1, 21.8)])
async def test_a_small_change_that_got_lost_is_sent_again_in_celsius(hass, api, devices, step, before):
    async def ignored(call):
        devices.append(call.data["temperature"])

    set_ac(hass, "off", **{**CELSIUS_AC, "target_temp_step": step, "temperature": before})
    room = await quiet_room(hass, api, devices)
    hass.services.async_register("climate", "set_temperature", ignored)
    await by_hand(hass, room)
    assert devices == [22]
    await check_later(hass, 1)
    assert devices == [22, 22]


async def test_a_lost_setpoint_is_sent_again(fahrenheit, hass, api, devices):
    set_ac(hass, "off", **FAHRENHEIT_AC)
    room = await quiet_room(hass, api, devices)
    entity = hass.data["climate"].get_entity(ROOM)
    await by_hand(hass, room)
    shown = hass.states.get(AC)
    hass.states.async_set(AC, shown.state, {**shown.attributes, "temperature": 61})
    entity._ac_verify["temperature"] = (72, dt_util.utcnow() - timedelta(minutes=5), 0)
    await evaluate(hass, ROOM)
    assert devices == [(AC, 72), (AC, 72)]


@pytest.mark.parametrize(
    ("units", "low", "high", "heats", "closed", "floor_temp"),
    [(METRIC_SYSTEM, 7, 30, 23, 7, 5), (US_CUSTOMARY_SYSTEM, 45, 86, 73.5, 45, 41)],
)
async def test_valves_are_told_in_the_systems_unit(hass, api, devices, units, low, high, heats, closed, floor_temp):
    hass.config.units = units
    valve = {"hvac_modes": ["heat"], "min_temp": low, "max_temp": high, "target_temp_step": 0.5}
    hass.states.async_set(VALVE, "heat", valve)
    room = await quiet_room(hass, api, devices, ac_entity=None, trv_entities=[VALVE], trv_offset=1)
    await by_hand(hass, room)
    assert devices[-1] == (VALVE, heats)
    assert hass.states.get(ROOM).attributes["trv_setpoint"] == 23  # the thermostat's own attributes stay in °C
    # Without an Off mode it is closed by its lowest setpoint, or 5 °C when it doesn't tell.
    await by_hand(hass, room, mode="off")
    assert devices[-1] == (VALVE, closed)
    hass.states.async_set(VALVE, "heat", {"hvac_modes": ["heat"], "target_temp_step": 0.5})
    await by_hand(hass, room)
    await by_hand(hass, room, mode="off")
    assert devices[-1] == (VALVE, floor_temp)


@pytest.mark.parametrize("target", [21, 22, 23, 24])
@pytest.mark.parametrize("short", [2, 0.3, 0, -1])
async def test_ifeel_tells_the_same_on_both_systems(hass, api, ir, devices, target, short):
    told = []
    for units, ac, unit in ((METRIC_SYSTEM, CELSIUS_AC, C), (US_CUSTOMARY_SYSTEM, FAHRENHEIT_AC, F)):
        hass.config.units = units
        hass.states.async_remove(AC)
        set_ac(hass, "heat", **ac)
        set_sensor(hass, "sensor.room", round(TemperatureConverter.convert(target - short, C, unit), 2), unit)
        room = await add_room(hass, api, **IFEEL)
        await by_hand(hass, room, target=target)
        shown = hass.states.get(ROOM).attributes
        told.append((shown["ifeel_temperature"], shown["ifeel_action"]))
        await api("DELETE", f"/thermostats/{room.entry_id}")
    assert told[0] == told[1]
    assert told[0][0] is not None


# ----------------------------------------------------------- the target, and restoring it


async def test_the_target_is_set_in_fahrenheit(fahrenheit, hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"))
    await set_by_hand(hass, 72)
    entity = hass.data["climate"].get_entity(OFFICE)
    assert entity.target_temperature == pytest.approx(22.22, abs=0.01)
    assert hass.states.get(OFFICE).attributes["temperature"] == 72


async def reload(hass, entry, saved=None):
    """Restart the thermostat, with another saved state when there is one, as before 1.1.1: without the target in °C."""
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    if saved is not None:
        stored = async_get(hass).async_get_stored_state(OFFICE)
        stored.state, stored.extra_data = saved, None
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return hass.data["climate"].get_entity(OFFICE).target_temperature


async def test_the_target_survives_restarts(fahrenheit, hass, api, floor):  # noqa: F811
    entry = await add_office(hass, api, all_day("active"))
    await set_by_hand(hass, 72)
    before = hass.data["climate"].get_entity(OFFICE).target_temperature
    for _ in range(3):
        assert await reload(hass, entry) == pytest.approx(before)


@pytest.mark.parametrize(
    ("units", "saved", "target"),
    [
        (US_CUSTOMARY_SYSTEM, 73.4, 23),
        (METRIC_SYSTEM, 23, 23),
        # What 1.1.0 made of 71.6 °F at a restart: 71.6 °C, shown as 160.9 °F.
        (US_CUSTOMARY_SYSTEM, 160.9, 22),
        (METRIC_SYSTEM, "unknown", 22),
    ],
)
async def test_a_target_saved_by_an_earlier_version(hass, api, floor, units, saved, target):  # noqa: F811
    hass.config.units = units
    entry = await add_office(hass, api, all_day("active"))
    state = State(OFFICE, "heat", {"temperature": saved, "override": True})
    restored = await reload(hass, entry, state)
    assert restored == pytest.approx(target, abs=0.01)
    assert hass.states.get("switch.office_override").state == "on"


async def test_a_changed_unit_system_keeps_the_target(hass, api, floor):  # noqa: F811
    entry = await add_office(hass, api, all_day("active"))
    await set_by_hand(hass, 23)
    hass.config.units = US_CUSTOMARY_SYSTEM
    assert await reload(hass, entry) == 23
    assert hass.states.get(OFFICE).attributes["temperature"] == 73.4
