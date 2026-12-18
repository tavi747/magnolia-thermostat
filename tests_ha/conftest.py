"""Test fixtures: a small but real Home Assistant, with a fake infrared emitter and receiver.

The tests in ../tests need no Home Assistant; these do (see .github/workflows/tests.yml).
"""

import asyncio
import os
from pathlib import Path
import sys
import types

from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer
from homeassistant import bootstrap, config_entries, core, loader
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, UrlManager
from homeassistant.components.infrared import (
    InfraredEmitterEntity,
    InfraredReceivedSignal,
    InfraredReceiverEntity,
)
from homeassistant.components.infrared.const import DATA_COMPONENT
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry
from homeassistant.setup import async_setup_component
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

if os.name == "nt":
    # Home Assistant looks for "custom_components/" in a path to tell whose call is deprecated.
    # On Windows it doesn't find it, and then raises where it would only log.
    device_registry.report_usage = lambda *_, **__: None

DOMAIN = "magnolia_thermostat"
EMITTER = "infrared.blaster"
RECEIVER = "infrared.ear"


class FakeHttp:
    """Home Assistant's web server, as far as the integration uses it."""

    def __init__(self, hass):
        self.hass = hass
        self.user = types.SimpleNamespace(id="user", is_admin=True)

        @web.middleware
        async def authenticate(request, handler):
            request["ha_authenticated"] = True
            request["hass_user"] = self.user
            return await handler(request)

        self.app = web.Application(middlewares=[authenticate])

    def register_view(self, view):
        view.register(self.hass, self.app, self.app.router)

    async def async_register_static_paths(self, configs):
        """Nothing is served."""


class Emitter(InfraredEmitterEntity):
    """Remembers what it was asked to send."""

    entity_id = EMITTER
    _attr_name = "Blaster"

    def __init__(self) -> None:
        self.sent: list[list[int]] = []
        self.broken = False

    async def async_send_command(self, command) -> None:
        if self.broken:
            raise HomeAssistantError("no connection")
        assert command.modulation == 38000
        assert command.repeat_count == 0
        self.sent.append(command.get_raw_timings())


class Receiver(InfraredReceiverEntity):
    """Hears what a test plays."""

    entity_id = RECEIVER
    _attr_name = "Ear"

    def play(self, timings) -> None:
        self._handle_received_signal(InfraredReceivedSignal(timings=list(timings)))


@pytest.fixture
async def hass(tmp_path):
    """Start Home Assistant's core, with this repository's integration."""
    instance = core.HomeAssistant(str(tmp_path))
    loader.async_setup(instance)
    instance.config_entries = config_entries.ConfigEntries(instance, {})
    assert DOMAIN in await loader.async_get_custom_components(instance)
    async with asyncio.timeout(20):
        assert await bootstrap.async_load_base_functionality(instance)
    # The web server and the frontend are stand-ins: nothing to install or to listen on.
    instance.config.skip_pip = True
    instance.http = FakeHttp(instance)
    instance.data[DATA_EXTRA_MODULE_URL] = UrlManager(lambda *_: None, [])
    for component in ("http", "frontend", "panel_custom"):
        instance.config.components.add(component)
    instance.set_state(core.CoreState.running)
    yield instance
    await instance.async_stop(force=True)


@pytest.fixture
async def ir(hass):
    """A fake emitter and receiver."""
    assert await async_setup_component(hass, "infrared", {})
    emitter, receiver = Emitter(), Receiver()
    await hass.data[DATA_COMPONENT].async_add_entities([emitter, receiver])
    await hass.async_block_till_done()
    return emitter, receiver


@pytest.fixture
async def integration(hass, ir):
    """The integration, set up as at a start: it adds its hub. No pause between A/C commands."""
    assert await async_setup_component(hass, DOMAIN, {})
    await hass.async_block_till_done()
    (hub,) = hass.config_entries.async_entries(DOMAIN)
    hass.config_entries.async_update_entry(hub, options={"ac_command_delay": 0})


@pytest.fixture
async def api(hass, integration):
    """Call the iFeel API, or another one of the integration's with a leading "/". Checks the status."""
    async with TestClient(TestServer(hass.http.app)) as client:

        async def call(method, path, body=None, status=200):
            url = f"/api/{DOMAIN}{path}" if path.startswith("/") else f"/api/{DOMAIN}/ifeel/{path}"
            response = await client.request(method, url, json=body)
            answer = await response.json()
            assert response.status == status, answer
            await hass.async_block_till_done()
            return answer

        yield call


@pytest.fixture
async def clock(hass, monkeypatch):
    """Move the event loop's clock forward, so that its timers really run."""
    offset = 0.0
    real = hass.loop.time
    monkeypatch.setattr(hass.loop, "time", lambda: real() + offset)

    async def advance(seconds: float) -> None:
        nonlocal offset
        offset += seconds
        for _ in range(3):  # let due timers and what they start finish
            await asyncio.sleep(0.01)
            await hass.async_block_till_done()

    return advance
