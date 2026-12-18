"""The sender on its own: when it repeats, waits, stops and is confirmed."""

import pytest

from custom_components.magnolia_thermostat.ir.protocol.codec import decode
from custom_components.magnolia_thermostat.ir.protocol.command import State
from custom_components.magnolia_thermostat.ir.protocol.learn import find_room_inside, learn_command
from custom_components.magnolia_thermostat.ir.protocol.profile import GREE, Profile
from custom_components.magnolia_thermostat.ir.sender import IFeelSender
from custom_components.magnolia_thermostat.ir.settings import fan_speed

from .helpers import AC, EMITTER, set_ac
from .test_ir_protocol import bits, press, state, tcl_presses, tcl_remote


def tcl_profile():
    """A learned remote that sends the room temperature only with all settings."""
    presses = tcl_presses(("heat", "auto"), ("dry", "auto"), ("cool", "auto"), ("cool", "quiet"), ("cool", "low"), ("cool", "high"))
    ifeel = [
        press(tcl_remote, state(t, room, "heat", "turbo"), State(t, True, "heat", "turbo"))
        for t, room in ((28, 27), (29, 27), (30, 26))
    ]
    found = find_room_inside(ifeel, learn_command([*presses[:5], ifeel[0]]))
    return Profile("TCL", (), command=learn_command([*presses, *ifeel], room=found.field))


@pytest.fixture
async def start(hass, ir):
    """Start a sender; it is stopped after the test."""
    senders = []

    def make(profile=GREE, confirm=None, climate=None):
        sender = IFeelSender(hass, "Living room", profile, EMITTER, 120, confirm, climate)
        sender.start()
        senders.append(sender)
        return sender

    yield make
    for sender in senders:
        sender.stop()


async def test_sends_at_once_and_repeats(ir, start, clock):
    emitter, _ = ir
    sender = start()
    await sender.async_report(23.6)
    assert emitter.sent == [GREE.timings(24)]
    assert sender.reported == 24
    assert sender.last_sent is not None
    await clock(60)
    await sender.async_report(24)  # the same one: only keeps it fresh
    assert len(emitter.sent) == 1
    await clock(61)
    assert len(emitter.sent) == 2


async def test_stops_when_nothing_new_comes(ir, start, clock):
    emitter, _ = ir
    sender = start()
    await sender.async_report(24)
    for _ in range(4):
        await clock(61)
    assert len(emitter.sent) == 3
    await clock(61)
    assert sender.reported is None
    for _ in range(5):
        await clock(120)
    assert len(emitter.sent) == 3
    await sender.async_report(24)  # and starts again
    assert len(emitter.sent) == 4


async def test_spaces_quick_changes_and_sends_the_last(ir, start, clock):
    emitter, _ = ir
    sender = start()
    for value in (23, 24, 25):
        await sender.async_report(value)
    assert emitter.sent == [GREE.timings(23)]
    await clock(6)
    assert emitter.sent == [GREE.timings(23), GREE.timings(25)]


async def test_emitter_errors_are_retried_and_logged_once(ir, start, clock, caplog):
    emitter, _ = ir
    sender = start()
    emitter.broken = True
    await sender.async_report(24)
    await clock(31)
    await clock(31)
    assert caplog.text.count("could not send the temperature") == 1
    assert sender.last_sent is None
    emitter.broken = False
    await clock(31)
    assert emitter.sent == [GREE.timings(24)]


async def test_confirmed(hass, start, clock):
    sender = start(confirm=AC)

    async def shows(value):
        hass.states.async_set(AC, "heat", {"current_temperature": value})
        await hass.async_block_till_done()

    await shows(25)
    assert sender.confirmed is None  # nothing is sent
    await sender.async_report(23)
    assert sender.confirmed is None  # too early to tell
    await shows(23)
    assert sender.confirmed is True
    await shows(26)  # the remote sent its own temperature
    assert sender.confirmed is None
    await clock(100)
    await sender.async_report(23)
    await clock(81)
    assert sender.confirmed is False
    await shows(None)
    assert sender.confirmed is None


async def test_sends_the_settings_with_the_temperature(hass, ir, start, clock):
    emitter, _ = ir
    set_ac(hass)
    sender = start(tcl_profile(), climate=AC)

    def last():
        return bits(decode(emitter.sent[-1]))

    await sender.async_report(21.4)
    assert last() == bits(tcl_remote(state(24, 21, "heat", "auto")))
    await clock(121)
    assert len(emitter.sent) == 2
    # Other settings are sent soon, without waiting for the next report.
    set_ac(hass, "cool", 19, "Quiet")
    await clock(1)
    assert len(emitter.sent) == 2
    await clock(5)
    assert len(emitter.sent) == 3
    assert last() == bits(tcl_remote(state(19, 21, "cool", "quiet")))
    # The dry mode has its own fan speed, and may have no set temperature.
    set_ac(hass, "dry", None, "Quiet")
    await clock(6)
    assert last() == bits(tcl_remote(state(24, 21, "dry", "auto")))


@pytest.mark.parametrize("mode", ["off", "unavailable", "unknown", "fan_only"])
async def test_never_turns_the_ac_on(hass, ir, start, clock, mode):
    emitter, _ = ir
    set_ac(hass)
    sender = start(tcl_profile(), climate=AC)
    await sender.async_report(21)
    assert len(emitter.sent) == 1
    set_ac(hass, mode)
    for value in (21, 22, 23, 24):
        await clock(60)
        await sender.async_report(value)
    assert len(emitter.sent) == 1
    assert sender.settings()[1]
    set_ac(hass)  # on again
    await clock(6)
    assert len(emitter.sent) == 2
    assert bits(decode(emitter.sent[-1])) == bits(tcl_remote(state(24, 24, "heat", "auto")))


@pytest.mark.parametrize("target", [{"entity_id": [AC]}, {"entity_id": "all"}, {"area_id": "bedroom"}])
async def test_waits_after_a_command_to_the_ac(hass, ir, start, clock, target):
    """Its climate entity may still show the old settings: a report with them would undo the command."""
    emitter, _ = ir
    set_ac(hass)
    sender = start(tcl_profile(), climate=AC)

    async def turn_off(call):
        """The A/C takes a while."""

    hass.services.async_register("climate", "turn_off", turn_off)
    await sender.async_report(21)
    await clock(100)
    await hass.services.async_call("climate", "turn_off", {"entity_id": "climate.other"}, blocking=True)
    await sender.async_report(22)
    assert len(emitter.sent) == 2
    await hass.services.async_call("climate", "turn_off", target, blocking=True)
    await sender.async_report(23)
    await clock(15)
    assert len(emitter.sent) == 2
    set_ac(hass, "off")
    await clock(200)
    assert len(emitter.sent) == 2


def test_fan_speeds():
    numbers = ["Turbo", "Auto", "1", "2", "3", "4", "5", "6"]
    speeds = ["turbo", "auto", "quiet", "low", "medium_low", "medium", "medium_high", "high"]
    assert [fan_speed(n, numbers) for n in numbers] == speeds
    assert [fan_speed(n, ["1", "2", "3"]) for n in ("1", "2", "3")] == ["low", "medium", "high"]
    assert fan_speed("1", ["1", "2"]) is None
    assert [fan_speed(n, []) for n in ("Medium High", "2 - Low", "silent", "breeze")] == ["medium_high", "low", "quiet", None]
