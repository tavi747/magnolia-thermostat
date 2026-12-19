"""Run the integration's pure-logic modules without Home Assistant installed.

Only the small part of Home Assistant those modules use is stubbed here. The
stubs for state tracking and timers call into FakeHass, so a test can change a
person's state and see the integration react.
"""

from __future__ import annotations

import sys
import types
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

ROOT = Path(__file__).resolve().parents[1]
PKG = "custom_components.magnolia_thermostat"


def _module(name: str, **attrs: Any) -> types.ModuleType:
    mod = types.ModuleType(name)
    mod.__dict__.update(attrs)
    sys.modules[name] = mod
    return mod


class State:
    def __init__(self, entity_id: str, state: str, attributes: dict[str, Any] | None = None) -> None:
        self.entity_id = entity_id
        self.domain = entity_id.split(".", 1)[0]
        self.state = state
        self.attributes = attributes or {}
        self.last_changed = sys.modules["homeassistant.util"].dt.utcnow()


class States:
    def __init__(self) -> None:
        self._states: dict[str, State] = {}

    def get(self, entity_id: str) -> State | None:
        return self._states.get(entity_id)


class FakeHass:
    """Just enough of HomeAssistant: states, state listeners and timers."""

    def __init__(self) -> None:
        self.states = States()
        self._listeners: list[tuple[set[str], Callable[[Any], None]]] = []
        self.timers: list[tuple[datetime, Callable[[datetime], None]]] = []

    def set_state(self, entity_id: str, state: str, attributes: dict[str, Any] | None = None) -> None:
        new, old = State(entity_id, state, attributes), self.states.get(entity_id)
        if old is not None and old.state == state:
            new.last_changed = old.last_changed
        self.states._states[entity_id] = new
        for ids, cb in list(self._listeners):
            if entity_id in ids:
                cb(None)

    def track(self, ids: list[str], cb: Callable[[Any], None]) -> Callable[[], None]:
        item = (set(ids), cb)
        self._listeners.append(item)
        return lambda: self._listeners.remove(item)


def _track_state(hass: FakeHass, ids: list[str], cb: Callable[[Any], None]) -> Callable[[], None]:
    return hass.track(ids, cb)


def _track_time(hass: FakeHass, cb: Callable[[datetime], None], at: datetime) -> Callable[[], None]:
    item = (at, cb)
    hass.timers.append(item)
    return lambda: hass.timers.remove(item) if item in hass.timers else None


def _install_stubs() -> None:
    try:
        import homeassistant  # noqa: F401  # the real one: use it
        return
    except ImportError:
        pass
    _module("homeassistant")
    _module("homeassistant.const", STATE_HOME="home", STATE_OFF="off", STATE_ON="on", STATE_UNAVAILABLE="unavailable", STATE_UNKNOWN="unknown")
    _module(
        "homeassistant.core",
        CALLBACK_TYPE=Callable[[], None],
        Event=Any,
        EventStateChangedData=Any,
        HomeAssistant=Any,
        callback=lambda fn: fn,
    )
    _module("homeassistant.helpers")
    _module("homeassistant.helpers.dispatcher", async_dispatcher_send=lambda *a, **k: None)
    _module(
        "homeassistant.helpers.event",
        async_track_state_change_event=_track_state,
        async_track_point_in_utc_time=_track_time,
    )
    dt = types.SimpleNamespace(utcnow=lambda: datetime.now(timezone.utc), now=lambda: datetime.now(timezone.utc))
    _module("homeassistant.util", dt=dt)


def _install_package() -> None:
    # The package itself, without running its __init__ (which sets up the whole integration).
    if "custom_components" not in sys.modules:
        cc = _module("custom_components")
        cc.__path__ = [str(ROOT / "custom_components")]
    pkg = _module(PKG)
    pkg.__path__ = [str(ROOT / "custom_components" / "magnolia_thermostat")]
    _module(f"{PKG}.data", MagnoliaThermostatConfigEntry=Any)


_install_stubs()
_install_package()
