"""The remotes that can tell an A/C the room temperature, and the sender that does.

A few remotes are built in. The learned ones are kept in the hub's options, so every
thermostat can use them.
"""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.util.ulid import ulid_now

from .const import (
    CONF_AC,
    CONF_IFEEL,
    CONF_IFEEL_CONFIRM,
    CONF_IFEEL_EMITTER,
    CONF_IFEEL_IMPORTED,
    CONF_IFEEL_INTERVAL,
    CONF_IFEEL_REMOTE,
    CONF_IFEEL_REMOTES,
    CONF_LEGACY_IFEEL_ENTITY,
    DEFAULT_IFEEL_INTERVAL,
    LEGACY_IFEEL_DOMAIN,
)
from .data import hub_entry, thermostat_entries
from .devices import ifeel_config, normalize_confirmation
from .ir.protocol.profile import BUILT_IN, Profile, ProfileError
from .ir.sender import IFeelSender

_LOGGER = logging.getLogger(__name__)


# -------------------------------------------------------------------- remotes


def learned_remotes(hass: HomeAssistant) -> dict[str, dict[str, Any]]:
    """Return the data of the learned remotes, by id."""
    hub = hub_entry(hass)
    return dict(hub.options.get(CONF_IFEEL_REMOTES) or {}) if hub else {}


def get_profile(hass: HomeAssistant, key: str) -> Profile | None:
    """Return a remote's profile, or None when there is no such remote. Raises ProfileError."""
    if key in BUILT_IN:
        return BUILT_IN[key]
    data = learned_remotes(hass).get(key)
    return None if data is None else Profile.from_dict(data)


def usable_remotes(hass: HomeAssistant) -> dict[str, Profile]:
    """Return the remotes that can tell an A/C the room temperature, by id."""
    return {key: p for key, p in _readable(hass).items() if p.usable}


def known_profiles(hass: HomeAssistant) -> list[Profile]:
    """Return the remotes that send the room temperature on its own, to recognize one by."""
    return [p for p in _readable(hass).values() if p.reports]


def _readable(hass: HomeAssistant) -> dict[str, Profile]:
    profiles = dict(BUILT_IN)
    for key, data in learned_remotes(hass).items():
        try:
            profiles[key] = Profile.from_dict(data)
        except ProfileError:
            continue
    return profiles


@callback
def save_remote(hass: HomeAssistant, profile: Profile, key: str | None = None) -> str:
    """Add a learned remote, or replace one. Returns its id."""
    key = key or ulid_now()
    _save(hass, {**learned_remotes(hass), key: profile.as_dict()})
    return key


@callback
def delete_remote(hass: HomeAssistant, key: str) -> None:
    """Delete a learned remote that isn't used, also where iFeel is off but it was chosen."""
    _save(hass, {k: v for k, v in learned_remotes(hass).items() if k != key})
    for entry in thermostat_entries(hass):
        if entry.options.get(CONF_IFEEL_REMOTE) == key:
            options = {k: v for k, v in entry.options.items() if k != CONF_IFEEL_REMOTE}
            hass.config_entries.async_update_entry(entry, options=options)


def _save(hass: HomeAssistant, remotes: dict[str, dict[str, Any]]) -> None:
    hub = hub_entry(hass)
    assert hub is not None  # the API checks it
    hass.config_entries.async_update_entry(hub, options={**hub.options, CONF_IFEEL_REMOTES: remotes})


def remote_users(hass: HomeAssistant, key: str) -> list[ConfigEntry]:
    """Return the thermostats that have iFeel on with this remote."""
    return [
        entry
        for entry in thermostat_entries(hass)
        if entry.options.get(CONF_IFEEL) and entry.options.get(CONF_IFEEL_REMOTE) == key
    ]


# --------------------------------------------------------------------- sender


def create_sender(hass: HomeAssistant, entry: ConfigEntry) -> IFeelSender | None:
    """Return the sender for a thermostat's A/C, or None when iFeel is off or can't work.

    The thermostat itself must run either way.
    """
    if (config := ifeel_config(entry.options)) is None:
        return None
    try:
        profile = get_profile(hass, config[CONF_IFEEL_REMOTE])
    except ProfileError as err:
        _LOGGER.warning("%s: the iFeel remote can't be used: %s", entry.title, err)
        return None
    if profile is None or not profile.usable:
        _LOGGER.warning("%s: iFeel has no remote that sends the room temperature", entry.title)
        return None
    return IFeelSender(
        hass,
        entry.title,
        profile,
        config[CONF_IFEEL_EMITTER],
        float(config[CONF_IFEEL_INTERVAL] or DEFAULT_IFEEL_INTERVAL) * 60,
        config[CONF_IFEEL_CONFIRM],
        config[CONF_AC] if profile.needs_settings else None,
    )


# ------------------------------------------- the former Magnolia iFeel integration


@callback
def migrate_ifeel(hass: HomeAssistant) -> None:
    """Take over the remotes and settings of the separate Magnolia iFeel integration.

    Its remotes are copied once. A thermostat that wrote to one of its numbers gets that
    number's remote, emitter, interval and confirmation, so the number isn't written any
    more and stops sending. Runs whenever an entry is set up and changes nothing once done.
    """
    hub = hub_entry(hass)
    if hub is None:
        return
    old = {entry.entry_id: entry for entry in hass.config_entries.async_entries(LEGACY_IFEEL_DOMAIN)}
    if old and not hub.options.get(CONF_IFEEL_IMPORTED):
        remotes = {
            key: {**entry.data["profile"], "name": entry.title}
            for key, entry in old.items()
            if entry.data.get("entry_type") == "remote" and isinstance(entry.data.get("profile"), dict)
        }
        hass.config_entries.async_update_entry(
            hub,
            options={
                **hub.options,
                CONF_IFEEL_REMOTES: {**remotes, **learned_remotes(hass)},
                CONF_IFEEL_IMPORTED: True,
            },
        )

    registry = er.async_get(hass)
    for entry in thermostat_entries(hass):
        if CONF_LEGACY_IFEEL_ENTITY not in entry.options:
            continue
        options = dict(entry.options)
        number = registry.async_get(options.pop(CONF_LEGACY_IFEEL_ENTITY) or "")
        source = old.get(number.config_entry_id or "") if number is not None else None
        if source is not None:
            options[CONF_IFEEL_REMOTE] = source.data["profile"]
            options[CONF_IFEEL_EMITTER] = source.data["emitter_entity"]
            options[CONF_IFEEL_INTERVAL] = int(source.data.get("interval", DEFAULT_IFEEL_INTERVAL))
            if confirm := source.data.get("confirm_entity"):
                options[CONF_IFEEL_CONFIRM] = confirm
        elif options.get(CONF_IFEEL):
            options[CONF_IFEEL] = False
            _LOGGER.warning(
                "%s: iFeel was turned off, because how its number sends the temperature isn't known. "
                "Choose a remote and an IR emitter on its iFeel tab",
                entry.title,
            )
        hass.config_entries.async_update_entry(entry, options=normalize_confirmation(options))
