"""iFeel in a thermostat: what it sends, its entities and settings, and taking over the former integration."""

from types import MappingProxyType

import pytest

from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import entity_registry as er
from homeassistant.setup import async_setup_component

from custom_components.magnolia_thermostat.ir.protocol.codec import decode
from custom_components.magnolia_thermostat.ir.protocol.profile import GREE

from .helpers import AC, CONFIRMED, EMITTER, IFEEL, LAST_SENT, TEMPERATURE, add_room, room_options, set_ac
from .test_ifeel_sender import tcl_profile
from .test_ir_protocol import bits, state, tcl_remote

ROOM = "climate.living_room"


@pytest.fixture
async def ac(hass, integration):
    """An A/C that does what it is told, in place of the climate services."""
    # Loaded first: the first thermostat would load it, and replace these services.
    assert await async_setup_component(hass, "climate", {})

    async def set_mode(call):
        shown = hass.states.get(AC)
        hass.states.async_set(AC, call.data["hvac_mode"], shown.attributes)

    async def turn_off(call):
        hass.states.async_set(AC, "off", hass.states.get(AC).attributes)

    async def set_temperature(call):
        shown = hass.states.get(AC)
        mode = call.data.get("hvac_mode", shown.state)
        hass.states.async_set(AC, mode, {**shown.attributes, "temperature": call.data["temperature"]})

    async def set_fan(call):
        shown = hass.states.get(AC)
        hass.states.async_set(AC, shown.state, {**shown.attributes, "fan_mode": call.data["fan_mode"]})

    hass.services.async_register("climate", "set_hvac_mode", set_mode)
    hass.services.async_register("climate", "turn_off", turn_off)
    hass.services.async_register("climate", "set_temperature", set_temperature)
    hass.services.async_register("climate", "set_fan_mode", set_fan)


async def heat(hass, entry, target=22):
    """Heat the room by hand, whatever the schedule says."""
    entry.runtime_data.override = True
    entity = hass.data["climate"].get_entity(ROOM)
    await entity.async_set_hvac_mode("heat")
    await entity.async_set_temperature(temperature=target)
    await hass.async_block_till_done()


async def test_tells_the_ac_while_the_thermostat_runs_it(hass, api, ir, ac, clock):
    emitter, _ = ir
    await api("PATCH", "/settings", {"season": "off"})  # the A/C stays off for now
    room = await add_room(hass, api, **IFEEL, ifeel_confirm=AC, ifeel_heat_feedback="exact")
    assert hass.states.get(TEMPERATURE).state == "unknown"
    assert hass.states.get(LAST_SENT).state == "unknown"
    assert hass.states.get(CONFIRMED).state == "unknown"
    await api("PATCH", "/settings", {"season": "heat"})
    await heat(hass, room)
    await clock(61)
    shown = hass.states.get(ROOM).attributes
    assert (shown["ifeel_action"], shown["ifeel_temperature"]) == ("exact", 20)
    assert emitter.sent[-1] == GREE.timings(20)
    assert float(hass.states.get(TEMPERATURE).state) == 20
    assert hass.states.get(LAST_SENT).state != "unknown"

    # No temperature to go by: it stops by itself.
    hass.states.async_set("sensor.room", "unavailable")
    await hass.async_block_till_done()
    assert hass.states.get(ROOM).attributes["ifeel_action"] == "no_room"
    await clock(301)
    assert hass.states.get(TEMPERATURE).state == "unknown"


async def test_a_remote_that_sends_all_settings_takes_them_from_the_rooms_ac(hass, api, ir, ac, clock):
    emitter, _ = ir
    remote = (await api("POST", "remotes", {"data": tcl_profile().as_dict()}))["id"]
    set_ac(hass, "heat", 19, "Turbo")
    await api("PATCH", "/settings", {"season": "off"})  # the thermostat leaves it alone
    room = await add_room(hass, api, **{**IFEEL, "ifeel_remote": remote})
    await api("POST", f"test/{room.entry_id}", {"temperature": 21})
    assert bits(decode(emitter.sent[-1])) == bits(tcl_remote(state(19, 21, "heat", "turbo")))
    assert hass.states.get(TEMPERATURE).attributes["sent_with"] == {"mode": "heat", "set": 19, "fan": "turbo"}


async def test_test_temperature(hass, api, ir):
    emitter, _ = ir
    room = await add_room(hass, api, **IFEEL)
    await api("POST", f"test/{room.entry_id}", {"temperature": 30})
    assert emitter.sent == [GREE.timings(30)]
    assert float(hass.states.get(TEMPERATURE).state) == 30
    await api("DELETE", f"test/{room.entry_id}")
    assert hass.states.get(TEMPERATURE).state == "unknown"
    for value in (None, "20", True, 99):
        await api("POST", f"test/{room.entry_id}", {"temperature": value}, 400)
    hass.states.async_set(EMITTER, "unavailable")
    await hass.async_block_till_done()
    assert hass.states.get(TEMPERATURE).state == "unavailable"
    assert "unavailable" in (await api("POST", f"test/{room.entry_id}", {"temperature": 20}, 400))["message"]
    await api("PATCH", f"/thermostats/{room.entry_id}", {"options": {"ifeel_enabled": False}})
    assert "isn't running" in (await api("POST", f"test/{room.entry_id}", {"temperature": 20}, 400))["message"]
    await api("POST", "test/nope", {"temperature": 20}, 400)


async def test_changes_take_effect_at_once(hass, api, ir, clock):
    emitter, _ = ir
    room = await add_room(hass, api, **IFEEL)
    path = f"/thermostats/{room.entry_id}"
    assert room.runtime_data.ifeel.interval == 120
    assert room.runtime_data.ifeel.confirm_entity == AC
    assert hass.states.get(CONFIRMED) is not None
    await api("PATCH", path, {"options": {"ifeel_interval": 5, "ifeel_confirm": AC}})
    sender = room.runtime_data.ifeel
    assert sender.interval == 300
    assert hass.states.get(CONFIRMED) is not None
    await api("PATCH", path, {"options": {"ifeel_start": 1}})  # this needs no reload
    assert room.runtime_data.ifeel is sender

    # Off: nothing is sent any more, and its entities are gone.
    await api("POST", f"test/{room.entry_id}", {"temperature": 20})
    await api("PATCH", path, {"options": {"ifeel_enabled": False}})
    sent = len(emitter.sent)
    await clock(301)
    assert len(emitter.sent) == sent
    assert [hass.states.get(e) for e in (TEMPERATURE, LAST_SENT, CONFIRMED)] == [None] * 3
    # What was chosen is kept for the next time.
    assert room.options["ifeel_remote"] == "gree"


async def test_confirmation_modes_follow_ac_and_reload(hass, api, ir):
    room = await add_room(hass, api, **IFEEL)
    path = f"/thermostats/{room.entry_id}"
    assert room.options["ifeel_confirm_mode"] == "auto"
    assert "ifeel_confirm" not in room.options
    assert room.runtime_data.ifeel.confirm_entity == AC

    set_ac(hass, "off", entity="climate.replacement")
    await api("PATCH", path, {"options": {"ac_entity": "climate.replacement"}})
    assert room.runtime_data.ifeel.confirm_entity == "climate.replacement"
    hass.states.async_set("sensor.ac_temperature", "23", {"device_class": "temperature", "unit_of_measurement": "°C"})
    await api("PATCH", path, {"options": {"ifeel_confirm_mode": "custom", "ifeel_confirm": "sensor.ac_temperature"}})
    assert room.runtime_data.ifeel.confirm_entity == "sensor.ac_temperature"
    await api("PATCH", path, {"options": {"ifeel_confirm_mode": "disabled"}})
    assert room.runtime_data.ifeel.confirm_entity is None
    assert "ifeel_confirm" not in room.options
    assert hass.states.get(CONFIRMED) is None
    await api("PATCH", path, {"options": {"ifeel_confirm_mode": "auto"}})
    assert room.runtime_data.ifeel.confirm_entity == "climate.replacement"
    assert hass.states.get(CONFIRMED) is not None


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"ifeel_remote": None}, "needs a remote"),
        ({"ifeel_remote": "nope"}, "Choose another one"),
        ({"ifeel_emitter": ""}, "IR emitter"),
        ({"ifeel_emitter": "infrared.gone"}, "not an IR emitter"),
        ({"ifeel_emitter": "infrared.ear"}, "not an IR emitter"),
        ({"ifeel_interval": 99}, "ifeel_interval"),
        ({"ifeel_confirm": "light.lamp"}, "must be"),
        ({"ifeel_confirm_mode": "custom"}, "Choose a confirmation entity"),
        ({"ifeel_confirm_mode": "invalid"}, "ifeel_confirm_mode"),
    ],
)
async def test_bad_settings_are_refused(hass, api, change, message):
    assert message in await add_room(hass, api, status=400, **{**IFEEL, **change})


async def test_two_rooms_with_the_same_remote_need_their_own_emitters(hass, api):
    await add_room(hass, api, **IFEEL)
    refused = await add_room(hass, api, name="Bedroom", status=400, ac="climate.bedroom", **IFEEL)
    assert "Another thermostat" in refused
    await add_room(hass, api, name="Bedroom", ac="climate.bedroom", **{**IFEEL, "ifeel_enabled": False})


async def test_the_options_dialog(hass, api):
    remote = (await api("POST", "remotes", {"data": {**GREE.as_dict(), "name": "Mine"}}))["id"]
    room = await add_room(hass, api)
    flow = await hass.config_entries.options.async_init(room.entry_id)
    choices = flow["data_schema"].schema["ifeel_remote"].config["options"]
    assert choices == [{"value": "gree", "label": GREE.name}, {"value": remote, "label": "Mine"}]
    answer = {**room.options, "ifeel_enabled": True}
    flow = await hass.config_entries.options.async_configure(flow["flow_id"], answer)
    assert flow["errors"] == {"ifeel_remote": "ifeel_no_remote", "ifeel_emitter": "ifeel_no_emitter"}
    flow = await hass.config_entries.options.async_configure(flow["flow_id"], {**answer, **IFEEL, "ifeel_remote": remote})
    assert flow["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert room.runtime_data.ifeel is not None


# ------------------------------------------- the former Magnolia iFeel integration


def entry_of(hass, domain, title, data=None, options=None, unique_id=None):
    entry = ConfigEntry(
        data=data or {}, discovery_keys=MappingProxyType({}), domain=domain, minor_version=1, options=options or {},
        source="user", subentries_data=None, title=title, unique_id=unique_id, version=1,
    )  # fmt: skip
    hass.config_entries._entries[entry.entry_id] = entry
    return entry


def old_number(hass, entry):
    registry = er.async_get(hass)
    unique_id = f"{entry.entry_id}_temperature"
    return registry.async_get_or_create("number", "magnolia_ifeel", unique_id, config_entry=entry).entity_id


async def test_takes_over_the_former_integration(hass, ir, caplog):
    tcl = entry_of(hass, "magnolia_ifeel", "TCL", {"entry_type": "remote", "profile": {**tcl_profile().as_dict(), "name": "Old name"}})
    entry_of(hass, "magnolia_ifeel", "iFeel panel", {"entry_type": "hub"})
    data = {"entry_type": "ac", "profile": "gree", "emitter_entity": EMITTER, "interval": 4, "confirm_entity": AC}
    living = old_number(hass, entry_of(hass, "magnolia_ifeel", "Living", data))
    bedroom = old_number(hass, entry_of(hass, "magnolia_ifeel", "Bedroom", {**data, "profile": tcl.entry_id, "confirm_entity": None}))
    rooms = [
        entry_of(hass, "magnolia_thermostat", name, options=room_options(hass, ac=f"climate.{i}", ifeel_enabled=on, ifeel_entity=number))
        for i, (name, on, number) in enumerate(
            [("Living room", True, living), ("Bedroom", False, bedroom), ("Attic", True, "number.gone"), ("Hall", True, None)]
        )
    ]
    hub = entry_of(hass, "magnolia_thermostat", "Hub", {"entry_type": "hub"}, {"ac_heat_below": 15, "ac_command_delay": 0}, "magnolia_thermostat_hub")
    assert await async_setup_component(hass, "magnolia_thermostat", {})
    await hass.async_block_till_done()

    assert all(r.state is ConfigEntryState.LOADED for r in rooms)
    assert hub.options["ac_heat_below"] == 15
    assert {k: r["name"] for k, r in hub.options["ifeel_remotes"].items()} == {tcl.entry_id: "TCL"}
    shown = [{k: v for k, v in r.options.items() if k.startswith("ifeel")} for r in rooms]
    assert shown == [
        {**IFEEL, "ifeel_interval": 4, "ifeel_confirm": AC, "ifeel_confirm_mode": "custom"},
        {"ifeel_enabled": False, "ifeel_remote": tcl.entry_id, "ifeel_emitter": EMITTER, "ifeel_interval": 4, "ifeel_confirm_mode": "disabled"},
        {"ifeel_enabled": False, "ifeel_confirm_mode": "disabled"},
        {"ifeel_enabled": False, "ifeel_confirm_mode": "disabled"},
    ]
    assert rooms[0].runtime_data.ifeel.interval == 240
    assert caplog.text.count("iFeel was turned off") == 2

    # Only once: a remote that is deleted here doesn't come back.
    hass.config_entries.async_update_entry(hub, options={**hub.options, "ifeel_remotes": {}})
    await hass.config_entries.async_reload(rooms[0].entry_id)
    assert hub.options["ifeel_remotes"] == {}


async def test_a_thermostat_works_without_its_remote(hass, ir, caplog):
    entry_of(hass, "magnolia_thermostat", "Hub", {"entry_type": "hub"}, {"ac_command_delay": 0}, unique_id="magnolia_thermostat_hub")
    room = entry_of(
        hass, "magnolia_thermostat", "Living room", options=room_options(hass, **{**IFEEL, "ifeel_remote": "gone"})
    )
    assert await async_setup_component(hass, "magnolia_thermostat", {})
    await hass.async_block_till_done()
    assert room.state is ConfigEntryState.LOADED
    assert "iFeel has no remote" in caplog.text
    assert hass.states.get(ROOM).attributes["ifeel_action"] == "no_remote"
