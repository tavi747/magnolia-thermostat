"""A room with an A/C, for the tests."""

import time

EMITTER = "infrared.blaster"
RECEIVER = "infrared.ear"
AC = "climate.ac"
# What the thermostat's own entities are called.
TEMPERATURE = "sensor.living_room_ifeel_temperature"
LAST_SENT = "sensor.living_room_ifeel_last_sent"
CONFIRMED = "binary_sensor.living_room_ifeel_confirmed_by_a_c"

IFEEL = {"ifeel_enabled": True, "ifeel_remote": "gree", "ifeel_emitter": EMITTER}


def set_ac(hass, mode="heat", temperature=24, fan="Auto", entity=AC, **more):
    modes = ["Turbo", "Auto", "Quiet", "Low", "High"]
    attributes = {"temperature": temperature, "fan_mode": fan, "fan_modes": modes, "hvac_modes": ["off", "heat", "cool"], **more}
    # An A/C that was just turned off may not start yet.
    hass.states.async_set(entity, mode, attributes, timestamp=time.time() - 3600)


def room_options(hass, ac=AC, **options):
    """Make the entities a room needs, and return its options."""
    hass.states.async_set("binary_sensor.window", "off")
    if hass.states.get("sensor.room") is None:
        hass.states.async_set("sensor.room", "20", {"device_class": "temperature", "unit_of_measurement": "°C"})
    if hass.states.get(ac) is None:
        set_ac(hass, "off", entity=ac)
    return {
        "window_entity": "binary_sensor.window",
        "temperature_entity": "sensor.room",
        "ac_entity": ac,
        "floor_enabled": False,
        **options,
    }


async def add_room(hass, api, name="Living room", status=200, **options):
    """Add a thermostat through the panel's API; returns its entry, or what was refused."""
    body = {"name": name, "options": room_options(hass, **options)}
    answer = await api("POST", "/thermostats", body, status)
    return hass.config_entries.async_get_entry(answer["entry_id"]) if status == 200 else answer["message"]
