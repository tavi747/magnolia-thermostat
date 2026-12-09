"""A room owner who loses their last tracker, then is removed from the room.

While a saved owner has no tracker, Home Assistant reports them as unknown:
nobody can tell whether they are home, so Away waits. Once they are removed
from the room owners, the remaining owner's next departure turns Away on.
"""

from __future__ import annotations

from types import SimpleNamespace

from conftest import FakeHass

from custom_components.magnolia_thermostat.away import RoomOwners
from custom_components.magnolia_thermostat.const import (
    CONF_AWAY_DELAY,
    CONF_AWAY_ON_LEAVE,
    CONF_HOME_ON_RETURN,
    CONF_ROOM_OWNERS,
)

ANA, BOB = "person.ana", "person.bob"


def _entry(owners: list[str]) -> SimpleNamespace:
    return SimpleNamespace(
        entry_id="t1",
        options={CONF_ROOM_OWNERS: owners, CONF_AWAY_ON_LEAVE: True, CONF_HOME_ON_RETURN: True, CONF_AWAY_DELAY: 0},
        runtime_data=SimpleNamespace(away=False, away_source=None, away_since=None, override=False, apply_period=False),
    )


def _person(hass: FakeHass, eid: str, state: str, trackers: list[str]) -> None:
    hass.set_state(eid, state, {"device_trackers": trackers})


def test_owner_without_tracker_pauses_away_until_removed() -> None:
    hass = FakeHass()
    _person(hass, ANA, "home", ["device_tracker.ana_phone"])
    _person(hass, BOB, "not_home", ["device_tracker.bob_phone"])
    entry = _entry([ANA, BOB])
    owners = RoomOwners(hass, entry, lambda: None)
    owners.start()

    # Bob loses his last tracker: Home Assistant can't tell where he is.
    _person(hass, BOB, "unknown", [])
    # Bob is still a saved owner, and Ana's departure doesn't turn Away on.
    assert owners.owners == [ANA, BOB]
    _person(hass, ANA, "not_home", ["device_tracker.ana_phone"])
    assert entry.runtime_data.away is False
    _person(hass, ANA, "home", ["device_tracker.ana_phone"])

    # Bob is unchecked on the panel and saved: only Ana is left.
    entry.options = {**entry.options, CONF_ROOM_OWNERS: [ANA]}
    owners.start()
    assert owners.owners == [ANA]
    assert entry.runtime_data.away is False  # Ana is home

    # Ana's next departure turns Away on.
    _person(hass, ANA, "not_home", ["device_tracker.ana_phone"])
    assert entry.runtime_data.away is True
    owners.stop()
