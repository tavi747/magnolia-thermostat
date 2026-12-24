"""While all room owners are away and Override is on, they and the administrators are reminded."""

import asyncio
from datetime import timedelta
import sys
from types import ModuleType, SimpleNamespace

from homeassistant.util import dt as dt_util
import pytest

from .test_override_first import AWAY, OVERRIDE, call, set_by_hand
from .test_room_presence import ROOM, add_office, all_day, floor  # noqa: F401

ANA = "person.ana"


@pytest.fixture
async def phones(hass, monkeypatch):
    """Ana (a room owner), Max (an administrator) and Eve (neither) have the companion app; returns what they get."""
    got = []

    async def notify(service_call):
        got.append((service_call.service, service_call.data["message"], service_call.data["data"]["tag"]))

    entries = []
    for name in ("ana", "max", "eve"):
        hass.services.async_register("notify", f"mobile_app_{name}", notify)
        entries.append(SimpleNamespace(entry_id=f"app_{name}", data={"webhook_id": name, "user_id": f"user_{name}"}))
    util = ModuleType("homeassistant.components.mobile_app.util")
    util.get_notify_service = lambda _hass, webhook_id: f"mobile_app_{webhook_id}"
    package = ModuleType("homeassistant.components.mobile_app")
    package.util = util
    monkeypatch.setitem(sys.modules, package.__name__, package)
    monkeypatch.setitem(sys.modules, util.__name__, util)
    loaded = hass.config_entries.async_loaded_entries
    monkeypatch.setattr(
        hass.config_entries, "async_loaded_entries", lambda domain: entries if domain == "mobile_app" else loaded(domain)
    )
    hass.config.components.add("mobile_app")

    def user(name, **more):
        return SimpleNamespace(**{"id": f"user_{name}", "is_admin": False, "is_active": True, "system_generated": False, **more})

    async def users():
        return [user("ana"), user("max", is_admin=True), user("eve"), user("supervisor", is_admin=True, system_generated=True)]

    hass.auth = SimpleNamespace(async_get_users=users)
    return got


async def office(hass, api, **options):
    """Ana's office, on Override, with her at home."""
    hass.states.async_set(ANA, "home", {"user_id": "user_ana", "device_trackers": []})
    entry = await add_office(hass, api, all_day("active"), **options)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "room_owners": [ANA], "away_delay": 10})
    await hass.async_block_till_done()
    await set_by_hand(hass)
    return entry


async def go(hass, where):
    hass.states.async_set(ANA, where, hass.states.get(ANA).attributes)
    await hass.async_block_till_done()


def minutes_left(hass):
    at = hass.states.get(ROOM).attributes["override_reminder_at"]
    return at and round((dt_util.parse_datetime(at) - dt_util.utcnow()) / timedelta(minutes=1))


async def due(hass):
    """The time of the next reminder has come."""
    reminder = hass.data["climate"].get_entity(ROOM)._reminder
    reminder.stop()
    await reminder._due(dt_util.utcnow())
    await hass.async_block_till_done()


async def test_owners_and_administrators_are_reminded_until_an_owner_is_back(hass, api, floor, phones):  # noqa: F811
    await office(hass, api)
    assert minutes_left(hass) is None

    await go(hass, "not_home")
    assert minutes_left(hass) == 10  # the away delay
    assert phones == []

    await due(hass)
    assert [phone for phone, *_ in phones] == ["mobile_app_ana", "mobile_app_max"]
    assert "keeps Office in Heat mode at 23 °C" in phones[0][1]
    assert minutes_left(hass) == 60
    await due(hass)
    assert len(phones) == 4
    assert len({tag for *_, tag in phones}) == 1  # each replaces the last

    phones.clear()
    await go(hass, "home")
    assert minutes_left(hass) is None
    assert [(phone, message) for phone, message, _ in phones] == [
        ("mobile_app_ana", "clear_notification"),
        ("mobile_app_max", "clear_notification"),
    ]


async def test_the_timer_really_runs(hass, api, floor, phones):  # noqa: F811
    entry = await office(hass, api)
    hass.config_entries.async_update_entry(entry, options={**entry.options, "away_delay": 0})
    await go(hass, "not_home")
    await asyncio.sleep(0.1)
    await hass.async_block_till_done()
    assert len(phones) == 2
    assert minutes_left(hass) == 60


async def test_turning_override_off_ends_it_and_on_starts_it(hass, api, floor, phones):  # noqa: F811
    await office(hass, api)
    await call(hass, "switch", "turn_off", OVERRIDE)
    await go(hass, "not_home")
    assert minutes_left(hass) is None
    await call(hass, "switch", "turn_on", OVERRIDE)
    assert minutes_left(hass) == 10
    await call(hass, "switch", "turn_on", AWAY)
    await due(hass)
    assert "use the away temperature" in phones[0][1]
    await call(hass, "button", "press", "button.office_apply_schedule")
    assert minutes_left(hass) is None


async def test_the_settings_apply_at_once(hass, api, floor, phones):  # noqa: F811
    await office(hass, api)
    settings = (await api("GET", "/state"))["settings"]
    assert (settings["override_reminder"], settings["override_reminder_admins"]) == (60, True)
    await go(hass, "not_home")
    await due(hass)
    phones.clear()

    await api("PATCH", "/settings", {"override_reminder": 15, "override_reminder_admins": False})
    assert minutes_left(hass) == 15
    await due(hass)
    assert [phone for phone, *_ in phones] == ["mobile_app_ana"]

    await api("PATCH", "/settings", {"override_reminder": 0})
    assert minutes_left(hass) is None
    for bad in ({"override_reminder": 1441}, {"override_reminder": 1.5}, {"override_reminder_admins": "yes"}):
        await api("PATCH", "/settings", bad, 400)


async def test_a_restart_and_an_unknown_owner_keep_the_time(hass, api, floor, phones):  # noqa: F811
    entry = await office(hass, api)
    await go(hass, "not_home")
    await due(hass)
    at = hass.states.get(ROOM).attributes["override_reminder_at"]
    await go(hass, "unknown")
    assert hass.states.get(ROOM).attributes["override_reminder_at"] == at
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    await go(hass, "not_home")
    assert hass.states.get(ROOM).attributes["override_reminder_at"] == at
    assert len(phones) == 2


async def test_without_phones_the_notification_is_in_home_assistant(hass, api, floor):  # noqa: F811
    await office(hass, api)
    await go(hass, "not_home")
    await due(hass)
    from homeassistant.components.persistent_notification import _async_get_or_create_notifications as shown

    (notice,) = shown(hass).values()
    assert "Manual override is still on" in notice["title"]
    await go(hass, "home")
    assert not shown(hass)
