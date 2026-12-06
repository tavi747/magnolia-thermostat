"""A room's Away switch: nobody is in the room right now.

While it is on, the thermostat uses its schedule's Away temperature (its
target, A/C fan and panel light) instead of the period in effect, until it is
turned off. Turning it on also turns Override off, so a room on manual control
stops heating for nobody; Override can be turned on again meanwhile. Turning
it off returns the thermostat to the period in effect now, applied as if it had
just started.

async_set_away is the only way to change it. The Away switch, the dashboard
card and the Apply schedule button use it with the manual source. A presence
follower (a person, zone or device tracker for the room's occupant) is meant
to call it too, with AWAY_SOURCE_PRESENCE, so the state records who set it last.
"""

from __future__ import annotations

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.util import dt as dt_util

from .const import AWAY_SOURCE_MANUAL, signal_settings, signal_state
from .data import MagnoliaThermostatConfigEntry


@callback
def async_set_away(
    hass: HomeAssistant,
    entry: MagnoliaThermostatConfigEntry,
    on: bool,
    source: str = AWAY_SOURCE_MANUAL,
) -> bool:
    """Turn a room's Away on or off. Return False when it already was.

    The thermostat applies the change at once, as if a schedule period had just
    started, so the A/C gets the new setpoint, fan and light.
    """
    runtime = entry.runtime_data
    if runtime.away == on:
        return False
    runtime.away = on
    runtime.away_source = source
    runtime.away_since = dt_util.now().isoformat()
    if on:
        runtime.override = False
    runtime.apply_period = True
    # The Away and Override switches follow; the thermostat re-evaluates at once.
    async_dispatcher_send(hass, signal_state(entry.entry_id))
    async_dispatcher_send(hass, signal_settings(entry.entry_id))
    return True
