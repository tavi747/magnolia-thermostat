"""Remind people that a room is still on Override while its owners are away.

Override comes before Away, so a room left on it keeps what was set by hand
when everyone leaves. While all room owners are away and Override is on, the
room owners and the Home Assistant administrators are notified on their phones
(the companion app): first after the room's away delay, then again at every
interval (hub settings), until Override is off or an owner is back. Then the
notification is taken off the phones again.

When none of them has the companion app, the notification appears in Home
Assistant instead.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.components import persistent_notification
from homeassistant.components.climate import HVACMode
from homeassistant.core import CALLBACK_TYPE, CoreState, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_track_point_in_utc_time
from homeassistant.util import dt as dt_util

from .away import RoomOwners
from .const import (
    CONF_AWAY_DELAY,
    CONF_OVERRIDE_REMINDER,
    CONF_OVERRIDE_REMINDER_ADMINS,
    DEFAULT_AWAY_DELAY,
    DEFAULT_OVERRIDE_REMINDER,
    DOMAIN,
    MAX_AWAY_DELAY,
)
from .data import MagnoliaThermostatConfigEntry, hub_entry

_LOGGER = logging.getLogger(__name__)

MOBILE_APP = "mobile_app"


async def async_phones(hass: HomeAssistant, owners: list[str], admins: bool) -> set[str]:
    """Return the notify actions of the owners' phones, and the administrators' when asked for."""
    if MOBILE_APP not in hass.config.components:
        return set()
    # Only with the companion app set up: it isn't a requirement.
    from homeassistant.components.mobile_app.util import get_notify_service  # noqa: PLC0415

    registry = er.async_get(hass)
    users: set[str] = set()
    entries: set[str] = set()
    for owner in owners:
        if (state := hass.states.get(owner)) is None:
            continue
        if user_id := state.attributes.get("user_id"):
            users.add(user_id)
        # A person without a user account may still have a phone.
        for tracker in state.attributes.get("device_trackers") or ():
            if (entity := registry.async_get(tracker)) and entity.platform == MOBILE_APP and entity.config_entry_id:
                entries.add(entity.config_entry_id)
    if admins:
        users |= {
            user.id
            for user in await hass.auth.async_get_users()
            if user.is_admin and user.is_active and not user.system_generated
        }
    services = {
        get_notify_service(hass, entry.data["webhook_id"])
        for entry in hass.config_entries.async_loaded_entries(MOBILE_APP)
        if entry.entry_id in entries or entry.data.get("user_id") in users
    }
    return {service for service in services if service}


class OverrideReminder:
    """The reminders of one thermostat.

    Owned by the climate entity, which calls update() whenever Override, the
    owners or the settings may have changed, and stop() when it is removed.
    `next_at` is when the next one is due (kept across restarts, so that a
    restart neither repeats nor skips one), None while there is nothing to say.
    """

    def __init__(
        self,
        hass: HomeAssistant,
        entry: MagnoliaThermostatConfigEntry,
        owners: RoomOwners,
        describe: Callable[[], tuple[str, float | None]],
        on_change: Callable[[], None],
        next_at: datetime | None = None,
    ) -> None:
        self._hass = hass
        self._entry = entry
        self._owners = owners
        self._describe = describe  # the thermostat's mode and target now
        self._on_change = on_change
        self.next_at = next_at
        self._cancel_timer: CALLBACK_TYPE | None = None
        self._notified: set[str] = set()

    @property
    def _tag(self) -> str:
        """Names the notification, so that a new one replaces the last."""
        return f"{DOMAIN}_override_{self._entry.entry_id}"

    def _hub_option(self, key: str, default: Any) -> Any:
        hub = hub_entry(self._hass)
        value = hub.options.get(key) if hub else None
        return default if value is None else value

    @property
    def _interval(self) -> timedelta:
        return timedelta(minutes=self._hub_option(CONF_OVERRIDE_REMINDER, DEFAULT_OVERRIDE_REMINDER))

    @callback
    def update(self) -> None:
        """Start, go on with or end the reminders."""
        if self._hass.state is not CoreState.running:
            return  # the owners and the phones may not be known yet
        self.stop()
        all_away = self._owners.all_away()
        if not self._entry.runtime_data.override or all_away is False or not self._interval:
            self._end()
            return
        if all_away is None:
            return  # an owner nobody can tell: wait until it is known
        now = dt_util.utcnow()
        if self.next_at is None:
            delay = self._entry.options.get(CONF_AWAY_DELAY)
            delay = DEFAULT_AWAY_DELAY if delay is None else min(delay, MAX_AWAY_DELAY)
            self.next_at = now + timedelta(minutes=delay)
        else:
            self.next_at = min(self.next_at, now + self._interval)  # a shorter interval applies at once
        self._cancel_timer = async_track_point_in_utc_time(self._hass, self._due, self.next_at)

    @callback
    def stop(self) -> None:
        """Cancel the timer."""
        if self._cancel_timer is not None:
            self._cancel_timer()
            self._cancel_timer = None

    async def _due(self, _now: datetime) -> None:
        self._cancel_timer = None
        # The next one first: sending may take a while, and things may change meanwhile.
        self.next_at = dt_util.utcnow() + self._interval
        self.update()
        self._on_change()
        if self.next_at is not None:
            await self._send()

    async def _send(self) -> None:
        phones = await async_phones(
            self._hass, self._owners.owners, bool(self._hub_option(CONF_OVERRIDE_REMINDER_ADMINS, True))
        )
        if self.next_at is None:
            return  # over meanwhile
        name = self._entry.title
        mode, target = self._describe()
        kept = "off" if mode == HVACMode.OFF or target is None else f"in {mode.capitalize()} mode at {target:g} °C"
        then = "use the away temperature" if self._entry.runtime_data.away else "return to the schedule"
        title = f"{name}: Manual override is still on"
        message = f"All room owners are away, but Manual override keeps {name} {kept}. Turn it off to {then}."
        if not phones:
            persistent_notification.async_create(self._hass, message, title=title, notification_id=self._tag)
            return
        self._notified |= phones
        for phone in sorted(phones):
            await self._notify(phone, {"title": title, "message": message, "data": {"tag": self._tag}})

    @callback
    def _end(self) -> None:
        """Nothing to remind of any more: take the last notification away."""
        if self.next_at is None:
            return
        self.next_at = None
        persistent_notification.async_dismiss(self._hass, self._tag)
        phones, self._notified = self._notified, set()
        for phone in sorted(phones):
            self._entry.async_create_task(
                self._hass, self._notify(phone, {"message": "clear_notification", "data": {"tag": self._tag}})
            )

    async def _notify(self, phone: str, data: dict[str, Any]) -> None:
        try:
            await self._hass.services.async_call("notify", phone, data, blocking=True)
        except HomeAssistantError as err:
            _LOGGER.warning("Could not notify %s about %s: %s", phone, self._entry.title, err)
