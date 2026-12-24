"""Runtime data shared by a thermostat's entities."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import HomeAssistant, callback
from homeassistant.util import dt as dt_util
from homeassistant.helpers import entity_registry as er

from .const import CONF_ENTRY_TYPE, DOMAIN, ENTITY_KEYS, ENTRY_TYPE_HUB
from .devices import device_flags, ifeel_config

if TYPE_CHECKING:
    from .ir.sender import IFeelSender

# hass.data key: when Home Assistant finished starting. None while it starts;
# missing when the integration was set up after start (no hold then).
_STARTED_AT = f"{DOMAIN}_started_at"


@callback
def track_startup(hass: HomeAssistant) -> None:
    """Remember when Home Assistant finishes starting, if it is starting now."""
    if hass.is_running:
        return
    hass.data[_STARTED_AT] = None

    @callback
    def _started(_event: Any) -> None:
        hass.data[_STARTED_AT] = dt_util.utcnow()

    hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _started)


def started_with_hass(hass: HomeAssistant) -> bool:
    """The integration was set up while Home Assistant was starting (a restart)."""
    return _STARTED_AT in hass.data


def ac_hold_until(hass: HomeAssistant, delay: timedelta) -> datetime | None:
    """Until when A/C commands wait after a restart: None when they may go out.

    While Home Assistant is still starting, the hold lasts at least `delay` from now.
    """
    if not delay or _STARTED_AT not in hass.data:
        return None
    started = hass.data[_STARTED_AT]
    now = dt_util.utcnow()
    until = (started or now) + delay
    return until if now < until else None


@dataclass
class ThermostatRuntime:
    """State shared between the climate entity and its companion entities."""

    # Snapshot of the input entities the entry was loaded with.
    entity_options: dict[str, Any]
    # Hysteresis memory, owned by the climate entity.
    heat_demand: bool = False
    # Cooling hysteresis memory, used by the A/C. Owned by the climate entity.
    cool_demand: bool = False
    # Override switch: on = manual control, off = the schedule sets target and mode.
    # Restored by the climate entity, which keeps it in its state attributes.
    override: bool = False
    # Away switch: on = nobody is in the room, and the thermostat uses the
    # schedule's Away temperature instead of the period in effect. Who set it
    # last ("manual" or "presence") and when (ISO time). Restored by the climate
    # entity, which keeps them in its state attributes.
    away: bool = False
    away_source: str | None = None
    away_since: str | None = None
    # Set by Apply schedule, and when Away takes effect or ends: the next evaluation applies the current
    # period as if it had just started.
    apply_period: bool = False

    @property
    def away_in_effect(self) -> bool:
        """The room is away and nothing was set by hand: Override comes before Away."""
        return self.away and not self.override
    # Sends the A/C its temperature. None while iFeel is off or has no usable remote.
    ifeel: IFeelSender | None = None


MagnoliaThermostatConfigEntry = ConfigEntry[ThermostatRuntime]


def is_hub(entry: ConfigEntry) -> bool:
    """Return True for the hub entry, which keeps the sidebar panel loaded."""
    return entry.data.get(CONF_ENTRY_TYPE) == ENTRY_TYPE_HUB


def thermostat_entries(hass: HomeAssistant) -> list[ConfigEntry]:
    """Return this integration's thermostat entries, without the hub."""
    return [
        entry for entry in hass.config_entries.async_entries(DOMAIN) if not is_hub(entry)
    ]


def hub_entry(hass: HomeAssistant) -> ConfigEntry | None:
    """Return the hub entry, which holds the integration-wide settings."""
    return next(
        (entry for entry in hass.config_entries.async_entries(DOMAIN) if is_hub(entry)),
        None,
    )


def entity_options(options: dict[str, Any]) -> dict[str, Any]:
    """Return the options that decide which entities exist: changing one reloads the entry.

    These are the input entities, whether the underfloor heating and the A/C are in use,
    and how iFeel reaches the A/C.
    """
    return {
        **{key: options.get(key) for key in ENTITY_KEYS},
        **device_flags(options),
        "ifeel": ifeel_config(options),
    }


def remove_stale_entity(hass: HomeAssistant, platform: str, entry_id: str, key: str) -> None:
    """Remove an entity whose input was cleared, so it doesn't linger as unavailable."""
    ent_reg = er.async_get(hass)
    if entity_id := ent_reg.async_get_entity_id(platform, DOMAIN, f"{entry_id}_{key}"):
        ent_reg.async_remove(entity_id)
