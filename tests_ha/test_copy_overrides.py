"""Global overrides reach the rooms with a custom schedule when Settings are saved."""

from datetime import timedelta

from homeassistant.util import dt as dt_util


def day(offset):
    return (dt_util.now().date() + timedelta(days=offset)).isoformat()


def ov(offset, p, label=""):
    return {"from": day(offset), "to": day(offset), "p": p, "label": label}


async def add_room(hass, api, name, **options):
    body = {"name": name, "options": {"window_entity": "binary_sensor.window", "temperature_entity": "sensor.room", "heater_entity": f"switch.{name.lower()}", **options}}
    hass.states.async_set("binary_sensor.window", "off")
    hass.states.async_set("sensor.room", "20.5", {"device_class": "temperature", "unit_of_measurement": "°C"})
    hass.states.async_set(f"switch.{name.lower()}", "off")
    answer = await api("POST", "/thermostats", body)
    return answer["entry_id"]


async def test_global_overrides_are_copied_to_custom_schedules(hass, api):
    schedule = (await api("GET", "/state"))["settings"]["schedule"]
    week = {"days": schedule["days"], "overrides": []}
    own = await add_room(hass, api, "Own")
    shared = await add_room(hass, api, "Shared")
    await api("PATCH", f"/thermostats/{own}", {"options": {"schedule": week, "custom_schedule": True}})

    def overrides():
        return hass.config_entries.async_get_entry(own).options["schedule"]["overrides"]

    async def save(changes, status=200):
        await api("PATCH", "/settings", changes, status)

    await save({"schedule": {**schedule, "overrides": [ov(5, 2), ov(7, 3)]}})
    assert overrides() == [ov(5, 2), ov(7, 3)]
    assert "schedule" not in hass.config_entries.async_get_entry(shared).options  # follows the global one

    # The room changes one copy; saving something else leaves it alone.
    await api("PATCH", f"/thermostats/{own}", {"options": {"schedule": {**week, "overrides": [ov(5, 0, "Mine"), ov(7, 3)]}, "custom_schedule": True}})
    await save({"season": "off"})
    assert overrides() == [ov(5, 0, "Mine"), ov(7, 3)]

    # Deleting a profile renumbers the others: that is no change to the overrides.
    profiles = schedule["profiles"]
    fewer = {**schedule, "profiles": profiles[:1] + profiles[2:], "overrides": [ov(5, 1), ov(7, 2)]}
    await save({"schedule": fewer})
    assert overrides() == [ov(5, 0, "Mine"), ov(7, 2)]

    # Copy everything, with nothing else to save.
    await save({"copy_overrides": True})
    assert overrides() == [ov(5, 1), ov(7, 2)]
    await save({"copy_overrides": "yes"}, 400)

    # Removed globally: removed in the room too.
    await save({"schedule": {**fewer, "overrides": [ov(7, 2)]}})
    assert overrides() == [ov(7, 2)]
