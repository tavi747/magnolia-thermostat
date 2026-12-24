"""Override comes first: Away and an empty room don't change what was set by hand."""

import time

from .test_room_presence import FLOOR, PRESENCE, ROOM, add_office, all_day, floor  # noqa: F401

OVERRIDE = "switch.office_override"
AWAY = "switch.office_away"


async def call(hass, domain, service, entity_id, **data):
    await hass.services.async_call(domain, service, {"entity_id": entity_id, **data}, blocking=True)
    await hass.async_block_till_done()


async def set_by_hand(hass, temperature=23.0):
    await call(hass, "switch", "turn_on", OVERRIDE)
    await call(hass, "climate", "set_temperature", ROOM, temperature=temperature)


def check_by_hand(hass, temperature=23.0):
    shown = hass.states.get(ROOM)
    assert hass.states.get(OVERRIDE).state == "on"
    assert shown.state == "heat"
    assert shown.attributes["temperature"] == temperature
    assert shown.attributes["presence_setback"] == 0
    assert hass.states.get(FLOOR).state == "on"  # 20.5 °C, heating


async def test_an_empty_room_keeps_a_target_set_by_hand(hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"), presence="off", empty_for=60, presence_setback=5)
    assert hass.states.get(ROOM).attributes["presence_setback"] == 5.0
    assert hass.states.get(FLOOR).state == "off"

    await set_by_hand(hass)
    check_by_hand(hass)
    shown = hass.states.get(ROOM).attributes
    assert shown["presence_reacts"] is False
    assert shown["presence_setback_at"] is None

    # Back on schedule, the room is still empty: lowered at once.
    await call(hass, "switch", "turn_off", OVERRIDE)
    assert hass.states.get(ROOM).attributes["presence_setback"] == 5.0
    assert hass.states.get(FLOOR).state == "off"


async def test_away_waits_for_override_to_end(hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"))
    await set_by_hand(hass)

    await call(hass, "switch", "turn_on", AWAY)
    assert hass.states.get(AWAY).state == "on"
    check_by_hand(hass)

    await call(hass, "switch", "turn_off", OVERRIDE)
    shown = hass.states.get(ROOM).attributes
    assert shown["temperature"] == 15.0
    assert shown["schedule_mode"] == "Away"
    assert hass.states.get(FLOOR).state == "off"


async def test_override_turned_on_while_away_is_followed(hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"))
    await call(hass, "switch", "turn_on", AWAY)
    assert hass.states.get(ROOM).attributes["temperature"] == 15.0
    await set_by_hand(hass)
    check_by_hand(hass)
    await call(hass, "switch", "turn_off", AWAY)
    check_by_hand(hass)


async def test_owners_leaving_and_returning_keep_what_was_set_by_hand(hass, api, floor):  # noqa: F811
    hass.states.async_set("person.ana", "home")
    entry = await add_office(hass, api, all_day("active"), presence="on")
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, "room_owners": ["person.ana"], "away_delay": 0}
    )
    await hass.async_block_till_done()
    await set_by_hand(hass)

    hass.states.async_set("person.ana", "not_home")
    hass.states.async_set(PRESENCE, "off", timestamp=time.time() - 3600)
    await hass.async_block_till_done()
    assert hass.states.get(AWAY).state == "on"
    check_by_hand(hass)

    hass.states.async_set("person.ana", "home")
    await hass.async_block_till_done()
    assert hass.states.get(AWAY).state == "off"
    check_by_hand(hass)


async def test_apply_schedule_still_ends_override_and_away(hass, api, floor):  # noqa: F811
    await add_office(hass, api, all_day("active"))
    await set_by_hand(hass)
    await call(hass, "switch", "turn_on", AWAY)
    await call(hass, "button", "press", "button.office_apply_schedule")
    assert hass.states.get(OVERRIDE).state == "off"
    assert hass.states.get(AWAY).state == "off"
    assert hass.states.get(ROOM).attributes["temperature"] == 22.0
