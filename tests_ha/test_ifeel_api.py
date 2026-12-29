"""The API of the remotes and of learning one, over HTTP."""

from dataclasses import replace
import json
import threading

import pytest

from custom_components.magnolia_thermostat.ir import learner
from custom_components.magnolia_thermostat.ir.protocol.codec import decode, encode
from custom_components.magnolia_thermostat.ir.protocol.profile import GREE

from .helpers import AC, EMITTER, IFEEL, RECEIVER, TEMPERATURE, add_room, set_ac
from .test_ir_protocol import bits, gree_remote, inside_remote, msb, seg, state, sum_remote, table_remote, tcl_remote


async def test_admins_only(hass, api):
    hass.http.user.is_admin = False
    for method, path in (
        ("GET", "/state"), ("POST", "test/x"), ("DELETE", "test/x"), ("POST", "remotes"), ("PATCH", "remotes/x"),
        ("DELETE", "remotes/x"), ("POST", "remotes/x/send"), ("GET", "learn"), ("POST", "learn"), ("DELETE", "learn"),
        ("POST", "learn/save"),
    ):  # fmt: skip
        await api(method, path, {}, 403)


async def test_state_of_a_new_install(hass, api):
    set_ac(hass, friendly_name="A/C")
    hass.states.async_set("sensor.power", "5", {"unit_of_measurement": "W"})
    hass.states.async_set("sensor.room", "20", {"unit_of_measurement": "°C"})
    answer = await api("GET", "/state")
    ifeel = answer["ifeel"]
    assert [(r["id"], r["name"], r["built_in"]) for r in ifeel["remotes"]] == [("gree", GREE.name, True)]
    assert [e["entity_id"] for e in ifeel["emitters"]] == [EMITTER]
    assert [e["entity_id"] for e in ifeel["receivers"]] == [RECEIVER]
    assert ifeel["learning"] is False
    assert [c["entity_id"] for c in answer["candidates"]["ifeel_confirm"]] == [AC, "sensor.room"]


async def test_remotes(hass, api):
    await api("POST", "remotes", {"data": "{oops"}, 400)
    remote = (await api("POST", "remotes", {"name": "Shared", "data": json.dumps(GREE.as_dict())}))["id"]
    saved = (await remotes(api))[1]
    assert (saved["id"], saved["name"], saved["built_in"], saved["error"]) == (remote, "Shared", False, None)
    assert saved["data"]["segments"] == GREE.as_dict()["segments"]
    # The other settings are kept with it, and it with them.
    await api("PATCH", "/settings", {"ac_heat_below": 15})
    assert len(await remotes(api)) == 2

    await api("PATCH", f"remotes/{remote}", {"name": "Renamed"})
    await api("PATCH", f"remotes/{remote}", {"data": "[]"}, 400)
    assert (await remotes(api))[1]["name"] == "Renamed"

    room = await add_room(hass, api, **{**IFEEL, "ifeel_remote": remote})
    assert "Living room" in (await api("DELETE", f"remotes/{remote}", status=400))["message"]
    # Renaming it doesn't disturb the A/C. Other data does reach it.
    sender = room.runtime_data.ifeel
    await api("PATCH", f"remotes/{remote}", {"name": "Once more"})
    assert room.runtime_data.ifeel is sender
    await api("PATCH", f"remotes/{remote}", {"data": {**GREE.as_dict(), "maximum": 30}})
    assert room.runtime_data.ifeel.profile.maximum == 30
    command_only = {**GREE.as_dict(), "segments": []}
    assert (await api("PATCH", f"remotes/{remote}", {"data": command_only}, 400))["message"]

    # With iFeel off it can go, and the room forgets it.
    await api("PATCH", f"/thermostats/{room.entry_id}", {"options": {"ifeel_enabled": False}})
    await api("DELETE", f"remotes/{remote}")
    assert len(await remotes(api)) == 1
    assert "ifeel_remote" not in room.options
    await api("DELETE", f"remotes/{remote}", status=400)
    await api("DELETE", "remotes/gree", status=400)


async def remotes(api):
    return (await api("GET", "/state"))["ifeel"]["remotes"]


# ---------------------------------------------------------------- learning


START = {"receiver": RECEIVER, "mode": "heat", "fan": "medium"}


class Remote:
    """A simulated remote in front of the receiver, and somebody who enters what it shows."""

    def __init__(self, api, receiver, build):
        self.api, self.receiver, self.build = api, receiver, build

    def send(self, s):
        self.receiver.play(encode(self.build(s)))

    async def press(self, step, s, status=200, **shown):
        """Press a button that sends this state, and enter it."""
        self.send(s)
        body = {"mode": s.mode, "fan": s.fan} if step == "options" else {"set": s.set, "room": s.room}
        return await self.api("POST", "learn/capture", {"step": step, **body, **shown}, status)

    async def set_and_ifeel(self, room=21):
        for t in range(22, 27):
            answer = await self.press("set", state(t))
        assert (answer["step"], answer["problem"]) == ("ifeel", None)
        for t in (27, 28, 29):
            answer = await self.press("ifeel", state(t, room))
        return answer


async def test_learn_a_remote(hass, api, ir):
    emitter, receiver = ir
    assert await api("GET", "learn") == {"step": None}
    await api("POST", "learn/capture", {"step": "set", "set": 20}, 400)
    for change in ({"receiver": "infrared.gone"}, {"mode": "swim"}, {"fan": None}):
        await api("POST", "learn", {**START, **change}, 400)
    answer = await api("POST", "learn", START)
    assert (answer["step"], answer["needed"], answer["total"]) == ("set", 5, 5)
    assert (await api("GET", "/state"))["ifeel"]["learning"] is True
    assert "Nothing readable" in (await api("POST", "learn/capture", {"step": "set", "set": 20}, 400))["message"]
    await api("POST", "learn/save", {"name": "Too early"}, 400)
    await api("POST", "learn/go", {"step": "done"}, 400)
    await api("POST", "learn/nonsense", {}, 400)
    receiver.play([500, 500, 500])
    answer = await api("GET", "learn")
    assert (answer["heard"], answer["readable"], answer["known"]) == (1, 0, None)
    await api("POST", "learn/clear", {})

    remote = Remote(api, receiver, sum_remote)
    await remote.press("set", state(22), 400, set=99)
    await remote.press("ifeel", state(22, 21), 400)  # from a window that is at another step
    await api("POST", "learn/clear", {})
    answer = await remote.press("set", state(22))
    assert (answer["needed"], answer["shown"]["set"], answer["heard"]) == (4, 22, 0)
    answer = await api("POST", "learn/forget", {"id": answer["presses"][0]["id"]})
    assert (answer["needed"], answer["presses"]) == (5, [])

    answer = await remote.set_and_ifeel()
    assert (answer["step"], answer["problem"]) == ("room", None)
    await remote.press("room", state(28, 23), 400, room=99)
    for t, room in ((28, 23), (27, 25), (26, 28)):
        answer = await remote.press("room", state(t, room))
    assert answer["step"] == "options"
    assert answer["profile"]["step"] == 1

    answer = await remote.press("options", state(26, 28, "cool"))
    answer = await remote.press("options", state(26, 28, "cool", "low"))
    assert (answer["command"]["modes"], answer["command"]["fans"]) == (["heat", "cool"], ["medium", "low"])
    assert len([p for p in answer["presses"] if p["step"] == "options"]) == 2
    # The wrong name for what was sent: it is refused, and the rest stays.
    assert "another mode" in (await remote.press("options", state(24, 28, "dry"), 400, mode="cool"))["message"]
    assert (await api("GET", "learn"))["presses"] == answer["presses"]
    assert (await api("GET", "learn"))["command"] == answer["command"]
    await api("POST", "learn/clear", {})
    answer = await api("POST", "learn/go", {"step": "done"})
    remote.send(state(19, 25, "heat", "low"))
    read = (await api("GET", "learn"))["read"]
    assert read == {"set": 19, "ifeel": True, "mode": "heat", "fan": "low", "room": 25}

    await api("POST", "learn/try", {"emitter": EMITTER, "temperature": 21})
    command = {"emitter": EMITTER, "mode": "cool", "fan": "medium", "set": 20, "ifeel": True}
    await api("POST", "learn/try_command", command)
    assert bits(decode(emitter.sent[1])) == bits(sum_remote(state(20, 21, "cool")))[:1]
    assert "not learned" in (await api("POST", "learn/try_command", {**command, "mode": "dry"}, 400))["message"]
    emitter.broken = True
    assert "no connection" in (await api("POST", "learn/try", {"emitter": EMITTER, "temperature": 21}, 400))["message"]
    emitter.broken = False

    await api("POST", "learn/save", {"name": ""}, 400)
    saved = (await api("POST", "learn/save", {"name": "TCL"}))["id"]
    assert await api("GET", "learn") == {"step": None}
    assert not receiver._InfraredReceiverEntity__signal_callbacks  # no longer listening
    shown = (await remotes(api))[1]
    assert (shown["name"], shown["command"]["modes"]) == ("TCL", ["heat", "cool"])
    room = await add_room(hass, api, **{**IFEEL, "ifeel_remote": saved})
    await api("POST", f"test/{room.entry_id}", {"temperature": 21})
    assert emitter.sent[2] == emitter.sent[0]


async def test_a_known_report_skips_the_room_step(api, ir):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, gree_remote)
    remote.send(state(26, 23))
    assert (await api("GET", "learn"))["known"] == {"name": GREE.name, "temperature": 23}
    await api("POST", "learn/clear", {})
    answer = await remote.set_and_ifeel()
    assert (answer["step"], answer["problem"]) == ("options", None)


@pytest.mark.parametrize("build", [gree_remote, sum_remote])
async def test_a_remote_without_a_room_temperature_on_its_screen(api, ir, build):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, build)
    for t in range(22, 27):
        await remote.press("set", state(t))
    for t in (27, 28, 29):
        answer = await remote.press("ifeel", state(t, 21), room=None)
    if build is sum_remote:  # not known yet: it needs other temperatures
        assert (answer["step"], answer["problem"]) == ("room", None)
        for room in (24, 26, 29):
            answer = await remote.press("room", state(28, room), room=None)
    else:
        assert answer["presses"][-1]["room"] == 21  # read from the signal
    assert (answer["step"], answer["profile"]["maximum"]) == ("options", 50)


async def test_nothing_is_typed_after_the_set_temperature(api, ir):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, sum_remote)
    for t in range(22, 27):
        answer = await remote.press("set", state(t))
    assert answer["reads_set"] is True
    for t in (27, 28, 29):
        remote.send(state(t, 21))
        assert (await api("GET", "learn"))["heard_set"] == t
        answer = await api("POST", "learn/capture", {"step": "ifeel"})
        assert answer["shown"]["set"] == t
    for room in (24, 26, 29):
        remote.send(state(28, room))
        answer = await api("POST", "learn/capture", {"step": "room"})
    assert answer["step"] == "options"


@pytest.mark.parametrize("build", [gree_remote, sum_remote, inside_remote])
@pytest.mark.parametrize("presses", [0, 1, 3])
async def test_the_room_temperature_can_be_skipped(hass, api, ir, build, presses):
    emitter, receiver = ir
    await api("POST", "learn", START)
    await api("POST", "learn/skip_report", {}, 400)
    remote = Remote(api, receiver, build)
    for t in range(22, 27):
        await remote.press("set", state(t))
    for t in (27, 28, 29)[:presses]:
        answer = await remote.press("ifeel", state(t, 21), room=None)
    if not (build is not sum_remote and presses == 3):  # known: there is nothing left to skip
        answer = await api("POST", "learn/skip_report", {})
    assert (answer["step"], answer["problem"]) == ("options", None)
    ifeel = answer["command"]["ifeel"]
    assert ifeel is (presses == 3)
    assert answer["command"]["room"] is (presses == 3 and build is inside_remote)
    answer = await remote.press("options", state(25, 21 if ifeel else None, "cool"))
    assert answer["command"]["modes"] == ["heat", "cool"]
    if build is gree_remote and presses == 3:
        return
    assert (await api("POST", "learn/go", {"step": "done"}))["profile"]["reports"] is False
    await api("POST", "learn/try", {"emitter": EMITTER, "temperature": 21}, 400)
    saved = (await api("POST", "learn/save", {"name": "Command only"}))["id"]

    # It can send commands, but no room temperatures.
    command = {"emitter": EMITTER, "mode": "cool", "fan": "medium", "set": 19, "ifeel": False}
    await api("POST", f"remotes/{saved}/send", command)
    size = len(decode(emitter.sent[0]))
    assert bits(decode(emitter.sent[0])) == bits(build(state(19, None, "cool")))[:size]
    await api("POST", f"remotes/{saved}/send", {**command, "mode": "dry"}, 400)
    await api("POST", "remotes/gree/send", command, 400)
    if not answer["command"]["room"]:
        refused = await add_room(hass, api, status=400, **{**IFEEL, "ifeel_remote": saved})
        assert "room temperature" in refused
    assert (await remotes(api))[1]["reports"] is False
    await api("POST", "learn", START)  # a new session doesn't trip over it
    remote.send(state(22, 21))
    await api("GET", "learn")


async def test_a_wrong_number_is_pointed_out(api, ir):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, gree_remote)
    for t in range(22, 26):
        await remote.press("set", state(t))
    answer = await remote.press("set", state(27), set=26)
    assert (answer["step"], answer["problem"]) == ("set", "no_rule")
    wrong = next(p for p in answer["presses"] if p["id"] == answer["suspect"])
    assert wrong["set"] == 26
    assert len((await api("POST", "learn/captures", {}))["captures"]["presses"]) == 5
    answer = await api("POST", "learn/forget", {"id": wrong["id"]})
    assert (answer["problem"], answer["needed"]) == (None, 1)
    assert (await remote.press("set", state(26)))["step"] == "ifeel"


async def test_ifeel_that_stays_off_or_does_not_fit(api, ir):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, gree_remote)
    for t in range(22, 27):
        await remote.press("set", state(t))
    for t in (24, 25, 26):
        answer = await remote.press("ifeel", state(t), room=21)
    assert (answer["step"], answer["problem"]) == ("ifeel", "no_ifeel")
    for p in answer["presses"][-3:]:
        answer = await api("POST", "learn/forget", {"id": p["id"]})
    await remote.press("ifeel", state(24, 21))
    await remote.press("ifeel", state(25, 21))
    answer = await remote.press("ifeel", state(28, 21, "cool"))  # the mode was changed too
    assert (answer["problem"], answer["suspect"]) == ("no_fit", answer["presses"][-1]["id"])
    await api("POST", "learn/forget", {"id": answer["presses"][-1]["id"]})
    assert (await remote.press("ifeel", state(26, 21)))["step"] == "options"


async def test_going_back_keeps_what_was_captured(api, ir):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, gree_remote)
    await remote.set_and_ifeel()
    await remote.press("options", state(29, 21, "cool"))
    answer = await api("POST", "learn/go", {"step": "set"})
    assert (answer["step"], answer["needed"], answer["command"]) == ("set", 0, None)
    await api("POST", "learn/go", {"step": "options"}, 400)
    assert (await api("POST", "learn/analyze", {}))["step"] == "ifeel"
    answer = await api("POST", "learn/analyze", {})
    assert (answer["step"], answer["command"]["modes"]) == ("options", ["heat", "cool"])


async def test_modes_that_change_the_fan_bits_are_kept_the_second_time(api, ir):
    _, receiver = ir

    def odd_remote(s):
        """In dry mode the fan has numbers of its own."""
        return gree_remote(replace(s, fan={"medium": "quiet", "low": "high"}.get(s.fan, s.fan)) if s.mode == "dry" else s)

    await api("POST", "learn", START)
    remote = Remote(api, receiver, odd_remote)
    await remote.set_and_ifeel()
    await remote.press("options", state(29, 21, "heat", "low"))
    assert "once more" in (await remote.press("options", state(29, 21, "dry", "low"), 400))["message"]
    await remote.press("options", state(29, 21, "dry", "low"))
    answer = await remote.press("options", state(29, 21, "dry"))
    assert answer["command"]["modes"] == ["heat", "dry"]
    assert "mode+fan" in [f["what"] for f in answer["command"]["fields"]]


async def test_no_rule_and_a_table(api, ir):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, table_remote)
    for t in range(22, 27):
        answer = await remote.press("set", state(t))
    assert (answer["problem"], answer["can_use_table"]) == ("no_rule", True)
    assert (await api("POST", "learn/use_table", {}))["step"] == "ifeel"
    for t in (24, 25, 26):
        answer = await remote.press("ifeel", state(t, 21))
    assert (answer["step"], answer["command"]["temperatures"]) == ("room", [22, 23, 24, 25, 26])
    assert (await remote.press("room", state(25, 24)))["step"] == "options"


def coded_report_remote(s):
    """The report of the room temperature follows no rule."""
    codes = dict(zip(range(18, 30), (0x31, 0x5C, 0x07, 0xE2, 0x9A, 0x44, 0xD8, 0x16, 0x6B, 0xF1, 0x2D, 0x83)))
    sent = gree_remote(s)
    return [*sent[:-1], seg(msb(0xB9, codes[int(s.room)], 0x5A))] if s.ifeel else sent


@pytest.fixture
def searches(monkeypatch):
    """The searches the learner does, each checked to run outside of the event loop."""
    done = []

    def watch(name):
        search = getattr(learner, name)

        def watched(*args, **kwargs):
            done.append((name, threading.current_thread() is threading.main_thread()))
            return search(*args, **kwargs)

        monkeypatch.setattr(learner, name, watched)

    for name in ("learn_command", "learn_report", "find_room_inside"):
        watch(name)
    return done


async def polls(api, searches):
    """The page asks every second: the answer is ready, and nothing is searched for it."""
    before = len(searches)
    answers = [await api("GET", "learn") for _ in range(3)]
    assert len(searches) == before
    assert searches
    assert not any(on_the_loop for _name, on_the_loop in searches)
    return answers[-1]


async def test_asking_while_there_is_no_rule_searches_nothing(api, ir, searches):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, table_remote)
    for t in range(22, 27):
        await remote.press("set", state(t))
    answer = await polls(api, searches)
    assert (answer["problem"], answer["can_use_table"]) == ("no_rule", True)
    # The step again: nothing is known about it until it is analyzed.
    answer = await api("POST", "learn/go", {"step": "set"})
    assert (answer["problem"], answer["can_use_table"]) == (None, False)
    assert (await api("POST", "learn/analyze", {}))["can_use_table"] is True
    # A press that is taken away leaves too few.
    answer = await api("GET", "learn")
    answer = await api("POST", "learn/forget", {"id": answer["presses"][0]["id"]})
    assert (answer["needed"], answer["problem"], answer["can_use_table"]) == (1, None, False)
    await remote.press("set", state(22))
    answer = await api("POST", "learn/skip_command", {})
    assert (answer["step"], answer["can_use_table"]) == ("ifeel", False)


async def test_asking_while_the_room_is_not_found_searches_nothing(api, ir, searches):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, coded_report_remote)
    answer = await remote.set_and_ifeel()
    assert (answer["step"], answer["problem"], answer["can_use_table"]) == ("room", None, False)
    for t, room in ((27, 23), (26, 25), (25, 28)):
        answer = await remote.press("room", state(t, room))
    answer = await polls(api, searches)
    assert (answer["step"], answer["problem"], answer["can_use_table"]) == ("room", "not_found", True)
    answer = await api("POST", "learn/use_table", {})
    assert (answer["step"], answer["problem"], answer["can_use_table"]) == ("options", None, False)
    assert answer["profile"]["temperatures"] == [21, 23, 25, 28]


async def test_only_the_room_temperature(api, ir):
    _, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, table_remote)
    for t in range(22, 27):
        await remote.press("set", state(t))
    answer = await api("POST", "learn/skip_command", {})
    assert (answer["step"], answer["skipped"], answer["problem"]) == ("ifeel", True, None)
    for t in (24, 25, 26):
        await remote.press("ifeel", state(t, 21))
    answer = await remote.press("room", state(25, 24))
    assert (answer["step"], answer["command"]) == ("done", None)
    assert answer["profile"]["maximum"] == 50
    await api("POST", "learn/try_command", {"emitter": EMITTER, "mode": "heat", "fan": "low", "set": 20}, 400)
    await api("POST", "learn/save", {"name": "Only the room"})


async def test_temperature_inside_the_full_command(hass, api, ir):
    emitter, receiver = ir
    await api("POST", "learn", START)
    remote = Remote(api, receiver, inside_remote)
    answer = await remote.set_and_ifeel()
    # There is no report, but iFeel and the room temperature are learned as a part of the command.
    assert (answer["step"], answer["problem"], answer["room_inside"]) == ("options", None, 21)
    assert (answer["command"]["ifeel"], answer["command"]["room"]) == (True, True)
    answer = await remote.press("options", state(25, 23, "cool"))  # with iFeel still on, and warmer
    answer = await remote.press("options", state(25, None, "dry"))
    assert answer["command"]["modes"] == ["heat", "cool", "dry"]
    await api("POST", "learn/go", {"step": "done"})
    remote.send(state(19, 24, "cool"))
    read = (await api("GET", "learn"))["read"]
    assert read == {"set": 19, "ifeel": True, "mode": "cool", "fan": "medium", "room": 24}
    saved = (await api("POST", "learn/save", {"name": "Inside"}))["id"]
    command = {"emitter": EMITTER, "mode": "dry", "fan": "medium", "set": 20, "ifeel": True}
    assert "room temperature" in (await api("POST", f"remotes/{saved}/send", command, 400))["message"]
    await api("POST", f"remotes/{saved}/send", {**command, "room": 26})
    assert bits(decode(emitter.sent[-1])) == bits(inside_remote(state(20, 26, "dry")))
    assert next(r for r in await remotes(api) if r["id"] == saved)["needs_settings"] is True
    # For a room, the settings that go with it come from its A/C.
    set_ac(hass, "heat", 22, "medium")
    await api("PATCH", "/settings", {"season": "off"})  # the thermostat leaves it alone
    room = await add_room(hass, api, **{**IFEEL, "ifeel_remote": saved})
    assert (await api("POST", f"test/{room.entry_id}", {"temperature": 25}))["waiting"] is False
    assert bits(decode(emitter.sent[-1])) == bits(inside_remote(state(22, 25, "heat")))
    sent = len(emitter.sent)
    set_ac(hass, "off", 22, "medium")
    assert "the A/C is off" in (await api("POST", f"test/{room.entry_id}", {"temperature": 26}, 400))["message"]
    assert hass.states.get(TEMPERATURE).attributes["not_sent_because"] == "the A/C is off"
    assert len(emitter.sent) == sent


async def test_a_session_can_be_ended(api, ir):
    await api("POST", "learn", START)
    await api("POST", "learn/save", {"name": "No"}, 400)
    await api("DELETE", "learn")
    assert await api("GET", "learn") == {"step": None}


async def test_ifeel_has_to_be_off_after_skipping_the_room_temperature(api, ir):
    """Otherwise the room temperature would become a part of the mode."""
    _, receiver = ir
    await api("POST", "learn", {**START, "fan": "high"})
    remote = Remote(api, receiver, tcl_remote)
    for t in range(23, 28):
        await remote.press("set", state(t, None, "heat", "high"))
    for t in (28, 29, 30):
        answer = await remote.press("ifeel", state(t, 27, "heat", "high"), room=None)
    assert (answer["step"], answer["command"]["room"]) == ("options", True)
    await api("POST", "learn/go", {"step": "ifeel"})
    answer = await api("POST", "learn/skip_report", {})
    assert (answer["step"], answer["command"]["ifeel"], answer["command"]["room"]) == ("options", False, False)
    for room in (27, 24):
        remote.send(state(30, room, "cool", "high"))
        assert (await api("GET", "learn"))["heard_skipped_ifeel"] is True
        refused = await api("POST", "learn/capture", {"step": "options", "mode": "cool", "fan": "high"}, 400)
        assert "Turn iFeel off" in refused["message"]
        await api("POST", "learn/clear", {})
    answer = await remote.press("options", state(30, None, "cool", "high"))
    assert answer["command"]["modes"] == ["heat", "cool"]
    await api("POST", "learn/go", {"step": "done"})
    remote.send(state(22, 27, "heat", "high"))
    answer = await api("GET", "learn")
    assert (answer["read"], answer["heard_skipped_ifeel"]) == (None, True)
    remote.send(state(22, None, "heat", "high"))
    answer = await api("GET", "learn")
    assert (answer["read"]["set"], answer["read"]["mode"], answer["heard_skipped_ifeel"]) == (22, "heat", False)


async def test_a_mode_with_its_own_fan_speed_is_not_doubted(api, ir):
    """Dry sends a low fan speed while the screen says auto. That shows when a fan speed changes."""
    _, receiver = ir
    await api("POST", "learn", {**START, "fan": "turbo"})
    remote = Remote(api, receiver, tcl_remote)
    for t in range(23, 28):
        await remote.press("set", state(t, None, "heat", "turbo"))
    await api("POST", "learn/skip_report", {})
    for mode, fan in (("auto", "auto"), ("cool", "auto"), ("heat", "high"), ("dry", "auto"), ("fan", "auto")):
        await remote.press("options", state(22, None, mode, fan))
    # A wrong mode is still pointed out.
    remote.send(state(22, None, "cool", "quiet"))
    refused = await api("POST", "learn/capture", {"step": "options", "mode": "fan", "fan": "quiet"}, 400)
    assert "another mode or fan speed" in refused["message"]
    await api("POST", "learn/clear", {})
    answer = await remote.press("options", state(22, None, "fan", "quiet"))
    assert answer["command"]["linked"] is False
    for fan in ("low", "medium", "high", "turbo"):
        answer = await remote.press("options", state(22, None, "fan", fan))
    assert answer["command"]["linked"] is True
    remote.send(state(22, None, "cool", "low"))  # known by now, and something else than was chosen
    await api("POST", "learn/capture", {"step": "options", "mode": "cool", "fan": "high"}, 400)


@pytest.mark.parametrize(("first", "known", "wanted"), [(18, (16, 23), 24), (24, (24, 31), 23)])
async def test_a_bit_of_the_set_temperature_that_never_changed_is_asked_for(api, ir, first, known, wanted):
    """As with the real remote: from 18 to 22 °C its highest bit stays the same."""
    _, receiver = ir
    await api("POST", "learn", {"receiver": RECEIVER, "mode": "fan", "fan": "quiet"})
    remote = Remote(api, receiver, tcl_remote)
    for t in range(first, first + 5):
        answer = await remote.press("set", state(t, None, "fan", "quiet"))
    assert (answer["step"], answer["problem"], answer["wanted_set"]) == ("set", "range", wanted)
    temperatures = answer["command"]["temperatures"]
    assert (temperatures[0], temperatures[-1]) == known

    accepted = await api("POST", "learn/accept_range", {})
    assert (accepted["step"], accepted["problem"], accepted["wanted_set"]) == ("ifeel", None, None)
    await api("POST", "learn/go", {"step": "set"})
    assert (await api("POST", "learn/analyze", {}))["problem"] == "range"

    # Everything on the way there is heard too. The last one counts.
    for t in range(first + 4, wanted) if wanted > first else range(first + 4, wanted, -1):
        remote.send(state(t, None, "fan", "quiet"))
    answer = await remote.press("set", state(wanted, None, "fan", "quiet"))
    assert (answer["step"], answer["problem"]) == ("ifeel", None)
    temperatures = answer["command"]["temperatures"]
    assert (temperatures[0], temperatures[-1]) == (16, 31)


async def test_a_forgotten_session_ends(hass, api, ir, clock):
    _, receiver = ir
    await api("POST", "learn", START)
    await clock(60 * 60)
    assert (await api("GET", "learn"))["step"] == "set"  # still there: starts the time again
    await clock(90 * 60)
    assert receiver._InfraredReceiverEntity__signal_callbacks
    await clock(31 * 60)
    assert not receiver._InfraredReceiverEntity__signal_callbacks
    assert await api("GET", "learn") == {"step": None}
