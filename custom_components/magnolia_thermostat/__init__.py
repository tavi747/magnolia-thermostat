"""Magnolia Thermostat: a virtual thermostat that drives a real heating relay."""

from __future__ import annotations

import logging

from homeassistant.config_entries import SOURCE_IMPORT
from homeassistant.const import ATTR_ENTITY_ID, SERVICE_TURN_OFF, STATE_ON, Platform
from homeassistant.core import DOMAIN as HA_DOMAIN, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv, device_registry as dr
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.start import async_at_started
from homeassistant.helpers.typing import ConfigType

from .const import (
    CONF_AREA,
    CONF_AWAY_DELAY,
    CONF_AWAY_TEMPERATURE,
    CONF_ENTRY_TYPE,
    CONF_HEATER,
    CONF_SCHEDULE,
    MAX_AWAY_DELAY,
    DOMAIN,
    ENTRY_TYPE_HUB,
    signal_settings,
)
from .data import (
    MagnoliaThermostatConfigEntry,
    ThermostatRuntime,
    entity_options,
    hub_entry,
    is_hub,
    thermostat_entries,
    track_startup,
)
from .devices import normalize_confirmation
from .ifeel_remotes import create_sender, migrate_ifeel
from .outdoor import OutdoorAverageTracker
from .schedule import default_schedule, merge_custom_modes, merge_custom_profiles, normalize_profiles
from .panel import async_setup_panel

_LOGGER = logging.getLogger(__name__)

PLATFORMS: list[Platform] = [
    Platform.BUTTON,
    Platform.CLIMATE,
    Platform.BINARY_SENSOR,
    Platform.NUMBER,
    Platform.SELECT,
    Platform.SENSOR,
    Platform.SWITCH,
]

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the sidebar panel and its API once per Home Assistant run."""
    track_startup(hass)
    await async_setup_panel(hass)

    # Installs from before the hub existed have only thermostat entries. Add
    # the hub, so the panel still loads after the last thermostat is deleted.
    if not any(is_hub(entry) for entry in hass.config_entries.async_entries(DOMAIN)):
        hass.async_create_task(
            hass.config_entries.flow.async_init(
                DOMAIN,
                context={"source": SOURCE_IMPORT},
                data={CONF_ENTRY_TYPE: ENTRY_TYPE_HUB},
            )
        )
    return True


async def async_setup_entry(
    hass: HomeAssistant, entry: MagnoliaThermostatConfigEntry
) -> bool:
    """Set up a thermostat from a config entry."""
    _merge_shared(hass)
    migrate_ifeel(hass)
    if is_hub(entry):
        # The panel is registered in async_setup. The hub keeps the average
        # outdoor temperature, once Home Assistant (and its recorder) runs.
        tracker = OutdoorAverageTracker(hass)

        @callback
        def _start_average(_hass: HomeAssistant) -> None:
            tracker.start()

        entry.async_on_unload(async_at_started(hass, _start_average))
        entry.async_on_unload(tracker.stop)
        return True

    _migrate_away(hass, entry)
    options = normalize_confirmation(entry.options)
    if options != entry.options:
        hass.config_entries.async_update_entry(entry, options=options)
    sender = create_sender(hass, entry)
    entry.runtime_data = ThermostatRuntime(
        entity_options=entity_options(entry.options), ifeel=sender
    )
    if sender is not None:
        sender.start()
        entry.async_on_unload(sender.stop)

    device_registry = dr.async_get(hass)
    identifier = (DOMAIN, entry.entry_id)
    is_new_device = device_registry.async_get_device_by_identifier(identifier, entry.entry_id) is None

    device = device_registry.async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={identifier},
        name=entry.title,
        manufacturer="Magnolia Thermostat",
        model="Virtual thermostat",
    )

    # Place the device in the chosen area only when it is first created, so a
    # later change made in the UI is never overwritten on restart.
    if is_new_device and (area_id := entry.data.get(CONF_AREA)):
        device_registry.async_update_device(device.id, area_id=area_id)

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_async_entry_updated))
    return True


@callback
def _migrate_away(hass: HomeAssistant, entry: MagnoliaThermostatConfigEntry) -> None:
    """Clamp an away delay over the maximum (30 minutes since 0.6.47) to it.

    "Turn Away on automatically" (away_on_leave) is kept as saved; a room
    without it (any saved by 0.6.47 or 0.6.48) has it on, as before. Changes
    nothing once done.
    """
    options = dict(entry.options)
    changed = False
    delay = options.get(CONF_AWAY_DELAY)
    if isinstance(delay, (int, float)) and not isinstance(delay, bool) and delay > MAX_AWAY_DELAY:
        options[CONF_AWAY_DELAY] = MAX_AWAY_DELAY
        changed = True
    if changed:
        hass.config_entries.async_update_entry(entry, options=options)


@callback
def _merge_shared(hass: HomeAssistant) -> None:
    """Keep temperatures and day profiles in the global schedule only.

    Custom schedules saved before they were shared have their own: those move to
    the global schedule, and the custom periods, overrides and away temperature
    follow them. Runs whenever an entry is set up and changes nothing once done.
    """
    hub = hub_entry(hass)
    if hub is None:
        return
    saved = hub.options.get(CONF_SCHEDULE)
    merged = normalize_profiles(saved or default_schedule())
    changed = saved is not None and merged != saved
    for entry in thermostat_entries(hass):
        custom = entry.options.get(CONF_SCHEDULE)
        if not isinstance(custom, dict) or not ("modes" in custom or "profiles" in custom):
            continue
        options = dict(entry.options)
        # Temperatures first: the custom profiles' periods use the custom ids.
        custom, merged, mapping = merge_custom_modes(custom, merged, entry.title)
        if options.get(CONF_AWAY_TEMPERATURE) in mapping:
            options[CONF_AWAY_TEMPERATURE] = mapping[options[CONF_AWAY_TEMPERATURE]]
        if "profiles" in custom:
            custom, merged = merge_custom_profiles(custom, merged, entry.title)
        hass.config_entries.async_update_entry(entry, options={**options, CONF_SCHEDULE: custom})
        changed = True
    if changed:
        hass.config_entries.async_update_entry(hub, options={**hub.options, CONF_SCHEDULE: merged})


async def async_unload_entry(
    hass: HomeAssistant, entry: MagnoliaThermostatConfigEntry
) -> bool:
    """Unload a config entry."""
    if is_hub(entry):
        return True
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def async_remove_entry(hass: HomeAssistant, entry: MagnoliaThermostatConfigEntry) -> None:
    """A thermostat was deleted: don't leave its relay on."""
    if not is_hub(entry):
        await _async_release_relay(hass, entry.entry_id, entry.options.get(CONF_HEATER))


async def _async_release_relay(hass: HomeAssistant, entry_id: str, relay: str | None) -> None:
    """Switch off a relay the thermostat doesn't control any more, unless another one does."""
    if not relay or any(
        other.options.get(CONF_HEATER) == relay
        for other in thermostat_entries(hass)
        if other.entry_id != entry_id
    ):
        return
    if (state := hass.states.get(relay)) is None or state.state != STATE_ON:
        return
    try:
        await hass.services.async_call(HA_DOMAIN, SERVICE_TURN_OFF, {ATTR_ENTITY_ID: relay}, blocking=True)
    except HomeAssistantError as err:
        _LOGGER.error("Could not switch off %s, which no thermostat controls any more: %s", relay, err)


async def _async_entry_updated(
    hass: HomeAssistant, entry: MagnoliaThermostatConfigEntry
) -> None:
    """Reload when an input entity changed; otherwise apply parameters live."""
    if entity_options(entry.options) != entry.runtime_data.entity_options:
        old_relay = entry.runtime_data.entity_options.get(CONF_HEATER)
        await hass.config_entries.async_reload(entry.entry_id)
        # Only after the reload: until then the thermostat would switch it on again.
        if old_relay != entry.options.get(CONF_HEATER):
            await _async_release_relay(hass, entry.entry_id, old_relay)
        return
    async_dispatcher_send(hass, signal_settings(entry.entry_id))
