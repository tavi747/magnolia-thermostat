"""Away isn't turned on by itself while someone is in the room.

The owners can look away while the room is in use: a phone that is off, a
guest. With a presence sensor, Away waits until the room has been empty for
"Room empty for".
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from conftest import FakeHass

from custom_components.magnolia_thermostat import away
from custom_components.magnolia_thermostat.away import RoomOwners, async_set_away
from custom_components.magnolia_thermostat.const import (
    CONF_AWAY_DELAY,
    CONF_AWAY_ON_LEAVE,
    CONF_HOME_ON_RETURN,
    CONF_PRESENCE,
    CONF_PRESENCE_DELAY,
    CONF_ROOM_OWNERS,
)

ANA, SENSOR = "person.ana", "binary_sensor.presence"


class Room:
    """A room with one owner and a presence sensor, on a clock the test moves."""

    def __init__(self, monkeypatch: pytest.MonkeyPatch) -> None:
        self.now = datetime(2026, 12, 19, 1, 0, tzinfo=timezone.utc)
        monkeypatch.setattr(away.dt_util, "utcnow", lambda: self.now)
        self.hass = FakeHass()
        self.entry = SimpleNamespace(
            entry_id="t1",
            options={
                CONF_ROOM_OWNERS: [ANA],
                CONF_AWAY_ON_LEAVE: True,
                CONF_HOME_ON_RETURN: True,
                CONF_AWAY_DELAY: 5,
                CONF_PRESENCE: SENSOR,
                CONF_PRESENCE_DELAY: 10,
            },
            runtime_data=SimpleNamespace(away=False, away_source=None, away_since=None, override=False, apply_period=False),
        )

    def start(self, left_at: datetime | None = None) -> RoomOwners:
        self.owners = RoomOwners(self.hass, self.entry, lambda: None, left_at)
        self.owners.start()
        return self.owners

    def wait(self, minutes: float) -> None:
        """Let time pass, running the timers that are due on the way."""
        end = self.now + timedelta(minutes=minutes)
        while due := [t for t in self.hass.timers if t[0] <= end]:
            timer = min(due, key=lambda t: t[0])
            self.hass.timers.remove(timer)
            self.now = max(self.now, timer[0])
            timer[1](self.now)
        self.now = end

    @property
    def away(self) -> bool:
        return self.entry.runtime_data.away


@pytest.fixture
def room(monkeypatch: pytest.MonkeyPatch) -> Room:
    room = Room(monkeypatch)
    room.hass.set_state(ANA, "home")
    room.hass.set_state(SENSOR, "on")
    return room


def test_someone_in_the_room_keeps_away_off_all_night(room: Room) -> None:
    room.start()
    room.hass.set_state(ANA, "not_home")  # her phone is off; she is asleep in the room
    room.wait(60 * 7)
    assert room.away is False
    assert room.owners.waits_for_room is True
    assert room.owners.away_at is None
    room.hass.set_state(ANA, "home")  # the phone is on again
    assert room.owners.waits_for_room is False
    room.hass.set_state(SENSOR, "off")  # an empty room alone never turns Away on
    room.wait(60)
    assert room.away is False


def test_away_turns_on_once_the_room_has_been_empty_for_the_delay(room: Room) -> None:
    room.start()
    room.hass.set_state(ANA, "not_home")
    room.wait(60)
    room.hass.set_state(SENSOR, "off")
    assert room.owners.waits_for_room is False
    assert room.owners.away_at == room.now + timedelta(minutes=10)
    # The sensor only missed someone for a moment: wait again.
    room.wait(0.5)
    room.hass.set_state(SENSOR, "on")
    assert room.owners.away_at is None
    room.wait(60)
    assert room.away is False
    # Now the room is really empty.
    room.hass.set_state(SENSOR, "off")
    room.wait(9.9)
    assert room.away is False
    room.wait(0.2)
    assert room.away is True
    assert room.entry.runtime_data.away_source == "presence"
    # Turned off by hand, it stays off until Ana is back and leaves again.
    async_set_away(room.hass, room.entry, False)
    room.hass.set_state(SENSOR, "on")
    room.hass.set_state(SENSOR, "off")
    room.wait(60)
    assert room.away is False


def test_a_room_empty_for_long_only_waits_for_the_away_delay(room: Room) -> None:
    room.hass.set_state(SENSOR, "off")
    room.wait(30)
    room.start()
    room.hass.set_state(ANA, "not_home")
    assert room.owners.away_at == room.now + timedelta(minutes=5)
    room.wait(5)
    assert room.away is True


@pytest.mark.parametrize("state", ["unavailable", "unknown"])
def test_a_sensor_without_a_state_counts_as_someone(room: Room, state: str) -> None:
    room.start()
    room.hass.set_state(SENSOR, state)
    room.hass.set_state(ANA, "not_home")
    room.wait(60)
    assert room.away is False
    assert room.owners.waits_for_room is True


def test_an_owner_nobody_can_tell_holds_away_until_known(room: Room) -> None:
    room.start()
    room.hass.set_state(ANA, "not_home")
    room.hass.set_state(ANA, "unknown")
    room.hass.set_state(SENSOR, "off")
    room.wait(60)
    assert room.away is False
    room.hass.set_state(ANA, "not_home")
    assert room.away is True


def test_away_still_to_come_survives_a_restart(room: Room) -> None:
    room.start()
    room.hass.set_state(ANA, "not_home")
    room.wait(60)
    left_at = room.owners.left_at
    assert left_at is not None
    room.owners.stop()
    # At the start the sensor isn't there yet, and the person isn't either.
    room.hass.set_state(SENSOR, "unavailable")
    room.hass.set_state(ANA, "unknown")
    room.start(left_at)
    room.hass.set_state(ANA, "not_home")
    assert room.owners.left_at == left_at
    assert room.away is False
    room.hass.set_state(SENSOR, "off")
    room.wait(10)
    assert room.away is True


def test_an_owner_back_during_a_restart_ends_the_wait(room: Room) -> None:
    room.start(room.now - timedelta(hours=1))  # Ana is home
    assert room.owners.left_at is None
    room.hass.set_state(SENSOR, "off")
    room.wait(60)
    assert room.away is False


def test_turning_away_on_by_hand_does_not_wait(room: Room) -> None:
    room.start()
    async_set_away(room.hass, room.entry, True)
    assert room.away is True
