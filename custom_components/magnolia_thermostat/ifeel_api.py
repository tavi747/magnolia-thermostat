"""HTTP API for iFeel: the remotes in the settings, learning one, and a test (admins only)."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from functools import wraps
from http import HTTPStatus
import json
from typing import Any

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.components.infrared import async_get_emitters, async_get_receivers
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_call_later

from .const import DOMAIN
from .data import hub_entry, is_hub
from .ifeel_remotes import delete_remote, known_profiles, learned_remotes, remote_users, save_remote
from .ir.command import async_send_report, async_send_state
from .ir.learner import IFEEL_PRESSES, SET_PRESSES, Learner, Refused, Step
from .ir.protocol.command import FANS, MODES, State
from .ir.protocol.profile import BUILT_IN, MAX_TEMP, MIN_TEMP, Profile, ProfileError
from .ir.sender import IFeelSender

URL = f"/api/{DOMAIN}/ifeel"
# A learning session may take long: the remote has to warm up and cool down. It
# ends by itself when the page hasn't asked for it for this long (seconds).
LEARN_TIMEOUT = 2 * 60 * 60
# Set temperatures that can be entered (°C).
MIN_SET, MAX_SET = 10, 35

REFUSED = {
    Refused.NOTHING_HEARD: "Nothing readable was heard yet. Press the button on the remote, then try again.",
    Refused.IFEEL_ON: "iFeel is on, so this was not kept. Turn iFeel off on the remote, forget what was heard, "
    "then press again.",
    Refused.DOES_NOT_FIT: "This doesn't go with the earlier presses, so it was not kept. Check that the mode and fan "
    "are what the remote shows, and that nothing else was changed (such as swing or a timer). Then press again.",
    Refused.DOUBTFUL: "This looks like another mode or fan speed than you chose, so it was not kept. Check both on the "
    "remote. If they are right, keep it once more.",
}


class _BadRequest(Exception):
    """The request can't be done; the message is shown to the user."""


_NO_ROOM = "This remote was learned without the room temperature, so it can't report one to an A/C"

type _Handler = Callable[..., Awaitable[Any]]


def _admin(handler: _Handler) -> _Handler:
    """Let admins only, and turn a result or _BadRequest into a response."""

    @wraps(handler)
    async def wrapped(self: _View, request: web.Request, **match: str) -> web.Response:
        user = request.get("hass_user")
        if user is None or not user.is_admin:
            return self.json_message("Admin access required", HTTPStatus.FORBIDDEN)
        try:
            return self.json(await handler(self, request, **match) or {"ok": True})
        except _BadRequest as err:
            return self.json_message(str(err), HTTPStatus.BAD_REQUEST)

    return wrapped


async def _body(request: web.Request) -> dict[str, Any]:
    try:
        body = await request.json()
    except ValueError as err:
        raise _BadRequest("Invalid JSON body") from err
    if not isinstance(body, dict):
        raise _BadRequest("The JSON body must be an object")
    return body


def _temperature(
    body: dict[str, Any], key: str = "temperature", low: int = MIN_TEMP, high: int = MAX_TEMP, what: str = "temperature"
) -> float:
    value = body.get(key)
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
        raise _BadRequest(f"Enter a {what} between {low} and {high} °C")
    return float(value)


def _set_temperature(body: dict[str, Any]) -> float:
    return _temperature(body, "set", MIN_SET, MAX_SET, "set temperature")


def _option(body: dict[str, Any], key: str, allowed: tuple[str, ...], what: str) -> str:
    if (value := body.get(key)) not in allowed:
        raise _BadRequest(f"Choose the {what} that the remote shows")
    return value


def _name(value: Any) -> str:
    if not isinstance(value, str) or not value.strip():
        raise _BadRequest("Enter a name")
    return value.strip()[:100]


class _View(HomeAssistantView):
    """Base of the views."""

    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        """Set up the view."""
        self.hass = hass

    def _remote(self, key: str) -> dict[str, Any]:
        """Return a learned remote's data."""
        if (data := learned_remotes(self.hass).get(key)) is None:
            raise _BadRequest("It no longer exists")
        return data

    def _add(self, profile: Profile) -> dict[str, Any]:
        if hub_entry(self.hass) is None:
            raise _BadRequest("The Thermostats panel hub is not set up")
        return {"id": save_remote(self.hass, profile)}

    def _emitter(self, value: Any) -> str:
        if value not in async_get_emitters(self.hass):
            raise _BadRequest("Choose an IR emitter")
        return value

    async def _send_command(self, profile: Profile, body: dict[str, Any], request: web.Request) -> None:
        """Send the remote's full command to an A/C."""
        emitter = self._emitter(body.get("emitter"))
        mode, fan = _option(body, "mode", MODES, "mode"), _option(body, "fan", FANS, "fan speed")
        ifeel = body.get("ifeel") is True
        room = _temperature(body, "room", what="room temperature") if ifeel and profile.command and profile.command.room else None
        state = State(_set_temperature(body), ifeel, mode, fan, room)
        await _send(async_send_state(self.hass, emitter, profile, state, self.context(request)))


def _describe(profile: Profile) -> dict[str, Any]:
    """What a profile can do, in plain values."""
    bits = sum(len(spec.base.bits) for spec in profile.segments)
    return {
        "minimum": profile.minimum,
        "maximum": profile.maximum,
        "step": profile.step,
        "temperatures": profile.temperatures,
        "reports": profile.reports,
        "needs_settings": profile.needs_settings,
        "bits": bits,
        "checks": sum(len(spec.checks) for spec in profile.segments),
        "command": profile.command.describe() if profile.command else None,
    }


@callback
def ifeel_state(hass: HomeAssistant) -> dict[str, Any]:
    """Return the remotes, and what can send and receive, for the panel."""

    def named(entity_id: str) -> dict[str, str]:
        state = hass.states.get(entity_id)
        name = state.attributes.get("friendly_name") if state else None
        return {"entity_id": entity_id, "name": name or entity_id}

    remotes = [
        {"id": key, "name": p.name, "built_in": True, **_describe(p), "error": None, "data": None}
        for key, p in BUILT_IN.items()
    ]
    for key, data in learned_remotes(hass).items():
        item = {"id": key, "name": str(data.get("name", key)), "built_in": False, "data": data}
        try:
            item |= {**_describe(Profile.from_dict(data)), "error": None}
        except ProfileError as err:
            item["error"] = str(err)
        remotes.append(item)
    return {
        "remotes": remotes,
        "emitters": [named(e) for e in async_get_emitters(hass)],
        "receivers": [named(e) for e in async_get_receivers(hass)],
        "learning": _session(hass) is not None,
    }


class SendTestView(_View):
    """Send a temperature to a thermostat's A/C by hand, or stop the reports."""

    url = f"{URL}/test/{{entry_id}}"
    name = f"api:{DOMAIN}:ifeel_test"

    def _sender(self, entry_id: str) -> IFeelSender:
        entry = self.hass.config_entries.async_get_entry(entry_id)
        if entry is None or entry.domain != DOMAIN or is_hub(entry):
            raise _BadRequest("Thermostat not found")
        if entry.state is not ConfigEntryState.LOADED or entry.runtime_data.ifeel is None:
            raise _BadRequest("iFeel isn't running here. Turn it on, choose a remote and an IR emitter, and save")
        return entry.runtime_data.ifeel

    @_admin
    async def post(self, request: web.Request, entry_id: str) -> dict[str, Any]:
        """Report a temperature until the thermostat decides the next one, or for a few minutes."""
        sender = self._sender(entry_id)
        if not sender.available:
            raise _BadRequest("The IR emitter is unavailable")
        try:
            await sender.async_report(_temperature(await _body(request)), self.context(request))
        except ProfileError as err:
            raise _BadRequest(f"This temperature can't be sent: {err}") from err
        if reason := sender.settings()[1]:
            raise _BadRequest(f"Nothing is sent now: {reason}")
        return {"waiting": sender.waiting}

    @_admin
    async def delete(self, request: web.Request, entry_id: str) -> None:
        """Stop the reports until the thermostat decides the next temperature."""
        self._sender(entry_id).clear()


def _read_remote(body: dict[str, Any], saved: dict[str, Any] | None = None) -> Profile:
    """Return the profile in a request: its data (text or JSON) under its name."""
    data = body.get("data", saved)
    try:
        if isinstance(data, str):
            data = json.loads(data)
        if isinstance(data, dict) and body.get("name"):
            data = {**data, "name": _name(body["name"])}
        return Profile.from_dict(data)
    except (ValueError, RecursionError) as err:  # bad JSON and ProfileError are ValueErrors
        raise _BadRequest(f"This is not a valid remote: {err}") from err


class RemotesView(_View):
    """Import a remote that was learned elsewhere."""

    url = f"{URL}/remotes"
    name = f"api:{DOMAIN}:ifeel_remotes"

    @_admin
    async def post(self, request: web.Request) -> dict[str, Any]:
        """Add a remote from its data."""
        return self._add(_read_remote(await _body(request)))


class RemoteView(_View):
    """Change or delete a learned remote."""

    url = f"{URL}/remotes/{{key}}"
    name = f"api:{DOMAIN}:ifeel_remote"

    @_admin
    async def patch(self, request: web.Request, key: str) -> None:
        """Rename a remote, or replace its data."""
        body = await _body(request)
        saved = self._remote(key)
        profile = _read_remote(body, saved)
        users = remote_users(self.hass, key)
        if not profile.usable and users:
            raise _BadRequest(_NO_ROOM)
        save_remote(self.hass, profile, key)
        if {**profile.as_dict(), "name": None} == {**saved, "name": None}:
            return  # only the name: the senders can go on
        for entry in users:
            if entry.state is ConfigEntryState.LOADED:
                await self.hass.config_entries.async_reload(entry.entry_id)

    @_admin
    async def delete(self, request: web.Request, key: str) -> None:
        """Delete a remote that no thermostat uses."""
        self._remote(key)
        if users := remote_users(self.hass, key):
            raise _BadRequest(f"It is used by {', '.join(u.title for u in users)}. Choose another remote there first.")
        delete_remote(self.hass, key)


class RemoteSendView(_View):
    """Send a learned remote's full command by hand."""

    url = f"{URL}/remotes/{{key}}/send"
    name = f"api:{DOMAIN}:ifeel_remote_send"

    @_admin
    async def post(self, request: web.Request, key: str) -> None:
        """Send one command."""
        body = await _body(request)
        await self._send_command(_read_remote({}, self._remote(key)), body, request)


# ------------------------------------------------------------------- learning


class _Session:
    """The page's learning session, which ends by itself when the page is gone for long."""

    def __init__(self, hass: HomeAssistant, learner: Learner) -> None:
        """Start the clock."""
        self.hass = hass
        self.learner = learner
        self._cancel: CALLBACK_TYPE | None = None
        self.touch()

    @callback
    def touch(self) -> None:
        """The page is still there."""
        if self._cancel is not None:
            self._cancel()
        self._cancel = async_call_later(self.hass, LEARN_TIMEOUT, self._late)

    @callback
    def _late(self, _now: Any) -> None:
        self._cancel = None
        _end_session(self.hass)

    @callback
    def close(self) -> None:
        """Stop listening."""
        if self._cancel is not None:
            self._cancel()
            self._cancel = None
        self.learner.stop()


_SESSION = f"{DOMAIN}_ifeel_learning"


def _session(hass: HomeAssistant) -> _Session | None:
    return hass.data.get(_SESSION)


@callback
def _end_session(hass: HomeAssistant) -> None:
    if (session := hass.data.pop(_SESSION, None)) is not None:
        session.close()


class LearnView(_View):
    """The learning session: start it, follow it, end it."""

    url = f"{URL}/learn"
    name = f"api:{DOMAIN}:ifeel_learn"

    @_admin
    async def get(self, request: web.Request) -> dict[str, Any]:
        """Return where the session is, or {"step": null} without one."""
        if (session := _session(self.hass)) is None:
            return {"step": None}
        session.touch()
        return _learn_state(session.learner)

    @_admin
    async def post(self, request: web.Request) -> dict[str, Any]:
        """Start a session, in place of a running one."""
        body = await _body(request)
        receiver = body.get("receiver")
        if receiver not in async_get_receivers(self.hass):
            raise _BadRequest("Choose an IR receiver")
        mode, fan = _option(body, "mode", MODES, "mode"), _option(body, "fan", FANS, "fan speed")
        learner = Learner(self.hass, receiver, mode, fan, known_profiles(self.hass))
        _end_session(self.hass)
        try:
            learner.start()
        except HomeAssistantError as err:
            raise _BadRequest(f"This receiver can't be used now: {err}") from err
        self.hass.data[_SESSION] = _Session(self.hass, learner)
        return _learn_state(learner)

    @_admin
    async def delete(self, request: web.Request) -> None:
        """End the session."""
        _end_session(self.hass)


class LearnStepView(_View):
    """Move the learning session on."""

    url = f"{URL}/learn/{{action}}"
    name = f"api:{DOMAIN}:ifeel_learn_step"

    @_admin
    async def post(self, request: web.Request, action: str) -> dict[str, Any]:
        """Do one action. The answer is the new state of the session."""
        session = _session(self.hass)
        if session is None:
            raise _BadRequest("The learning session has ended. Start again")
        session.touch()
        learner, body = session.learner, await _body(request)
        handler = getattr(self, f"_do_{action}", None)
        if handler is None:
            raise _BadRequest("Unknown action")
        # What "save" returns: the new remote's id. The session is over then.
        return await handler(learner, body, request) or _learn_state(learner)

    async def _do_capture(self, learner: Learner, body: dict[str, Any], _request: web.Request) -> None:
        """Keep what was heard as a press, with what the remote shows after it."""
        step = learner.step
        if body.get("step") != step:
            raise _BadRequest(_MOVED_ON)
        if step in (Step.SET, Step.IFEEL, Step.ROOM):
            # Not every remote shows its room temperature.
            unseen = step is Step.SET or body.get("room") is None
            room = None if unseen else _temperature(body, "room", what="room temperature")
            set_to = None if learner.reads_set else _set_temperature(body)
            refused = await learner.async_capture(set_to=set_to, room=room)
        elif step is Step.OPTIONS:
            refused = await learner.async_capture(
                mode=_option(body, "mode", MODES, "mode"), fan=_option(body, "fan", FANS, "fan speed")
            )
        else:
            raise _BadRequest(_MOVED_ON)
        if refused:
            raise _BadRequest(REFUSED[refused])

    async def _do_forget(self, learner: Learner, body: dict[str, Any], _request: web.Request) -> None:
        """Drop a press."""
        if isinstance(number := body.get("id"), int):
            await learner.async_forget(number)

    async def _do_clear(self, learner: Learner, _body: dict[str, Any], _request: web.Request) -> None:
        """Forget what was heard for this press."""
        learner.clear()

    async def _do_go(self, learner: Learner, body: dict[str, Any], _request: web.Request) -> None:
        """Go to a step that was reached before, or finish."""
        step = body.get("step")
        if step not in list(Step) or not learner.can_go(Step(step)):
            raise _BadRequest(_MOVED_ON)
        learner.go(Step(step))

    async def _do_analyze(self, learner: Learner, _body: dict[str, Any], _request: web.Request) -> None:
        """Look at the presses of this step again."""
        if learner.needed:
            raise _BadRequest(f"{learner.needed} more first")
        await learner.async_analyze()

    async def _do_accept_range(self, learner: Learner, _body: dict[str, Any], _request: web.Request) -> None:
        """Go on with the set temperatures that are known."""
        await learner.async_accept_range()

    async def _do_use_table(self, learner: Learner, _body: dict[str, Any], _request: web.Request) -> None:
        """Use the captured temperatures only."""
        await learner.async_use_table()

    async def _do_skip_command(self, learner: Learner, _body: dict[str, Any], _request: web.Request) -> None:
        """Go on with the room temperature only."""
        await learner.async_skip_command()

    async def _do_skip_report(self, learner: Learner, _body: dict[str, Any], _request: web.Request) -> None:
        """Go on with the command only."""
        if not learner.can_skip_report:
            raise _BadRequest(_MOVED_ON)
        await learner.async_skip_report()

    async def _do_try(self, learner: Learner, body: dict[str, Any], request: web.Request) -> None:
        """Send one temperature to the A/C."""
        profile, emitter = _done(learner), self._emitter(body.get("emitter"))
        await _send(async_send_report(self.hass, emitter, profile, _temperature(body), self.context(request)))

    async def _do_try_command(self, learner: Learner, body: dict[str, Any], request: web.Request) -> None:
        """Send the remote's full command to the A/C."""
        await self._send_command(_done(learner), body, request)

    async def _do_captures(self, learner: Learner, _body: dict[str, Any], _request: web.Request) -> dict[str, Any]:
        """Return everything that was captured, for a bug report."""
        return {"captures": learner.captured()}

    async def _do_save(self, learner: Learner, body: dict[str, Any], _request: web.Request) -> dict[str, Any]:
        """Save the remote and end the session."""
        profile = _read_remote({"name": _name(body.get("name"))}, _done(learner).as_dict())
        added = self._add(profile)
        _end_session(self.hass)
        return added


# For example an action from a second window.
_MOVED_ON = "The learning session has moved on. Look at the page again"


def _done(learner: Learner) -> Profile:
    """Return what was learned. Refuse before the last step."""
    if learner.step is not Step.DONE or learner.profile is None:
        raise _BadRequest(_MOVED_ON)
    return learner.profile


async def _send(sending: Awaitable[None]) -> None:
    try:
        await sending
    except ProfileError as err:
        raise _BadRequest(f"This can't be sent: {err}") from err
    except HomeAssistantError as err:
        raise _BadRequest(f"The emitter reported an error: {err}") from err


def _shown(state: State) -> dict[str, Any]:
    return {"set": state.set, "ifeel": state.ifeel, "mode": state.mode, "fan": state.fan, "room": state.room}


def _learn_state(learner: Learner) -> dict[str, Any]:
    known = learner.recognized()
    read = learner.read_last()
    return {
        "step": learner.step,
        "problem": learner.problem,
        "suspect": learner.suspect,
        "receiver": learner.receiver,
        "heard": len(learner.heard),
        "readable": learner.readable,
        "last_heard": learner.last_heard.isoformat() if learner.last_heard else None,
        "read": _shown(read) if read else None,
        "known": {"name": known[0].name, "temperature": known[1]} if known else None,
        "shown": _shown(learner.shown),
        "presses": [{"id": i, "step": step, **_shown(p.state)} for i, (step, p) in learner.presses.items()],
        "needed": learner.needed,
        "total": {Step.SET: SET_PRESSES, Step.IFEEL: IFEEL_PRESSES}.get(learner.step, 0),
        "can_use_table": learner.can_use_table,
        "skipped": learner.skipped,
        "can_skip_report": learner.can_skip_report,
        "reads_set": learner.reads_set,
        "heard_set": learner.heard_set(),
        "wanted_set": learner.wanted_set,
        "heard_skipped_ifeel": learner.heard_skipped_ifeel,
        "room_inside": learner.inside.room if learner.inside else None,
        "command": learner.command.describe() if learner.command else None,
        "profile": _describe(learner.profile) if learner.profile else None,
    }


@callback
def async_register_ifeel_api(hass: HomeAssistant) -> None:
    """Register the views."""
    for view in (SendTestView, RemotesView, RemoteView, RemoteSendView, LearnView, LearnStepView):
        hass.http.register_view(view(hass))
