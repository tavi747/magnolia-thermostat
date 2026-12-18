"""The codec, the Gree profile and the learning engine."""

import json
import random

import pytest

from custom_components.magnolia_thermostat.ir.protocol.codec import CodecError, Segment, decode, encode
from custom_components.magnolia_thermostat.ir.protocol.command import Command, State, row_of
from custom_components.magnolia_thermostat.ir.protocol.learn import (
    Press,
    Report,
    decode_all,
    learn,
    find_room_inside,
    learn_command,
    learn_report,
    read_signals,
    recognize,
)
from custom_components.magnolia_thermostat.ir.protocol.profile import GREE, Profile, ProfileError

# Received from the real Gree remote at 14:02 on 2026-12-18: 26 °C.
REAL_26 = [6050,-2930,670,-520,670,-1610,670,-520,670,-1610,670,-1620,660,-520,670,-520,660,-520,670,-1620,660,-520,670,-1620,660,-520,670,-520,670,-1610,670,-520,660,-1620,670]  # fmt: skip
# The command documented for 30 °C, which the real A/C accepted.
SENT_30 = [6050,-2930,670,-520,670,-1620,670,-1620,670,-1620,670,-1620,670,-520,670,-520,670,-520,670,-1620,670,-520,670,-1620,670,-520,670,-520,670,-1620,670,-520,670,-1620,670]  # fmt: skip


def lsb(*data):
    return "".join(format(b, "08b")[::-1] for b in data)


def msb(*data):
    return "".join(format(b, "08b") for b in data)


def seg(bits, header=(6000, 3000), mark=600, zero=500, one=1600, gap=None):
    return Segment(bits, header, mark, zero, one, gap)


def jitter(timings, seed=0):
    """Receivers are off by a few percent."""
    rng = random.Random(seed)
    return tuple(round(t * rng.uniform(0.95, 1.05)) for t in timings)


def samples(build, temperatures=(18, 21, 24, 27)):
    """One decoded signal per temperature."""
    return {t: decode_all([jitter(encode(build(t)), i)]) for i, t in enumerate(temperatures)}


# ------------------------------------------------------------------- Gree


def test_gree_matches_the_accepted_command():
    assert GREE.timings(30) == SENT_30


def test_gree_matches_a_real_capture():
    (segment,) = decode(REAL_26)
    assert segment.bits == GREE.message(26)[0].bits == lsb(0x1A, 0xA5)


def test_gree_every_temperature_round_trips():
    for t in range(1, 51):
        timings = GREE.timings(t)
        assert len(timings) == 35
        assert decode(timings)[0].bits == lsb(t, 0xA5)


def test_gree_rounds_and_refuses():
    assert GREE.normalize(24.5) == 25
    assert GREE.normalize(24.4) == 24
    for bad in (0, 51, float("nan"), float("inf")):
        with pytest.raises(ProfileError):
            GREE.timings(bad)


# ------------------------------------------------------------------ codec


def gree_full(setpoint, ifeel, report=None):
    """The remote's full command, as in the captures: three frames, then the report."""
    total = 10 + 0xC + (setpoint - 16) + 0 + 0
    first = [0x3C, setpoint - 16, 0x40, 0x50, 0, 0xC4 if ifeel else 0xC0, 0, 0]
    total = 10 + sum(b & 15 for b in first[:4]) + sum(b >> 4 for b in first[4:7])
    first[7] = (total & 15) << 4
    out = []
    for frame in (first, [0, 0, 0, 0xA0, 0, 0, 0, 0xA0]):
        out.append(Segment(lsb(*frame[:4]) + "010", (9030, 4450), 660, 530, 1630, 19960))
        out.append(Segment(lsb(*frame[4:]), None, 660, 530, 1630, 39950))
    if report is not None:
        out.append(Segment(lsb(report, 0xA5), (6050, 2930), 670, 520, 1620))
    return out


def test_decode_splits_a_full_command():
    sent = gree_full(26, True, 21)
    heard = decode(encode(sent))
    assert [s.bits for s in heard] == [s.bits for s in sent]
    assert [s.header is None for s in heard] == [False, True, False, True, False]
    assert first_byte(heard[1].bits[-8:]) == 0xC0  # the checksum of the real capture


def first_byte(bits):
    return int(bits[::-1], 2)


@pytest.mark.parametrize("timings", [[], [500], [-500, 500], [600, -500] * 20 + [600], [600, 600, -500], [600, 0, 600]])
def test_decode_refuses_noise(timings):
    with pytest.raises(CodecError):
        decode(timings)


# --------------------------------------------------------------- learning


def only(candidates):
    assert candidates
    return candidates[0]


def test_recognizes_a_known_remote():
    assert recognize([GREE], [encode(gree_full(26, False))]) is None
    assert recognize([GREE], [encode(gree_full(26, True, 23))]) == (GREE, 23)
    assert recognize([GREE], [jitter(GREE.timings(21))]) == (GREE, 21)
    assert recognize([], [GREE.timings(21)]) is None


FORMATS = {
    "checksum": lambda t: [seg(lsb(0x23, 0xCB, 0x26, 0x02, t, 0x80, (0x23 + 0xCB + 0x26 + 0x02 + t + 0x80) & 0xFF))],
    "msb xor": lambda t: [seg(msb(0xB2, t, 0xB2 ^ t))],
    "half degrees": lambda t: [seg(msb(0xB2, int(t * 2), (0xB2 + int(t * 2)) & 0xFF))],
    "complement": lambda t: [seg(msb(0xA4, 0x5B, t, t ^ 0xFF))],
    "nibble sum": lambda t: [seg(lsb(t, 0x5A, ((t & 15) + (t >> 4) + 15) & 15 | 0x70))],
    "fahrenheit": lambda t: [seg(msb(0xA4, int(t * 1.8 + 32.5), 0x5B))],
    "two parts": lambda t: [seg(msb(0xA4, t, 0x11), gap=5200), seg(msb(0x5B, t ^ 0xFF, 0xEE))],
    "preamble": lambda t: [seg(msb(0xA4, 0x11, 0x22), gap=9000), seg(msb(t, 0x5B))],
}


@pytest.mark.parametrize("name", FORMATS)
def test_learns_other_formats(name):
    build = FORMATS[name]
    profile = only(learn(samples(build)))
    assert len(profile.segments) == len(build(22))
    for t in range(16, 32):
        assert [s.bits for s in profile.message(t)] == [s.bits for s in build(t)], t


def test_offset_field_is_limited_to_what_was_seen():
    """16 °C is 0 in half a byte: the other half must not change when it runs over."""

    def build(t):
        return [seg(msb(0xB2, 0x50 | (t - 16), 0x11))]

    profile = only(learn(samples(build)))
    assert profile.minimum == 16
    assert profile.maximum == 31
    for t in range(16, 32):
        assert profile.message(t)[0].bits == build(t)[0].bits
    with pytest.raises(ProfileError):
        profile.timings(32)


def test_table_when_there_is_no_rule():
    codes = {18: 0x91, 21: 0x0E, 24: 0x67, 27: 0xF2}

    def build(t):
        return [seg(msb(0xB2, codes[t], 0x11))]

    heard = samples(build)
    assert learn(heard) == []
    profile = only(learn(heard, table=True))
    assert profile.temperatures == [18, 21, 24, 27]
    assert profile.message(21)[0].bits == build(21)[0].bits
    with pytest.raises(ProfileError):
        profile.timings(22)


def test_wrong_or_missing_samples_learn_nothing():
    right = samples(FORMATS["checksum"])
    three = {t: right[t] for t in (18, 21, 24)}
    assert learn(three) == []
    assert learn({**three, 26: right[27]}) == []  # 27 was read as 26
    assert learn({**three, 27: []}) == []


def test_two_temperatures_are_enough_only_without_doubt():
    assert only(learn(samples(FORMATS["preamble"], (21, 24)), minimum=2)).message(30)[-1].bits == msb(30, 0x5B)
    assert learn(samples(FORMATS["half degrees"], (21, 24)), minimum=2) == []
    # The checksum's bits didn't all move yet: it may be a sum or an XOR.
    assert learn(samples(FORMATS["checksum"], (20, 21)), minimum=2) == []


# ------------------------------------------------------- the full command

MODE_BITS = {"auto": 0, "cool": 1, "dry": 2, "fan": 3, "heat": 4, "off": 4}
FAN_BITS = {"auto": 0, "quiet": 1, "low": 2, "medium": 3, "medium_high": 4, "high": 5}


def gree_remote(s):
    """The Gree remote, as in the captures: three frames, then the report."""

    def frame(*data):
        total = 10 + sum(b & 15 for b in data[:4]) + sum(b >> 4 for b in data[4:7])
        return [*data, (total & 15) << 4]

    first = (0 if s.mode == "off" else 8) | MODE_BITS[s.mode] | min(FAN_BITS[s.fan], 3) << 4
    target = int(s.set) - 16
    out = []
    for data in (
        frame(first, target, 0x40, 0x50, 0, 0xC4 if s.ifeel else 0xC0, 0),
        frame(first, target, 0x40, 0x70, 0, 0, FAN_BITS[s.fan] << 4),
        [0, 0, 0, 0xA0, 0, 0, 0, 0xA0],
    ):
        out.append(Segment(lsb(*data[:4]) + "010", (9030, 4450), 660, 530, 1630, 19960))
        out.append(Segment(lsb(*data[4:]), None, 660, 530, 1630, 39950))
    if s.ifeel:
        out.append(Segment(lsb(int(s.room), 0xA5), (6050, 2930), 670, 520, 1620))
    return out


def sum_remote(s):
    """A remote with a sum of all bytes, whose report looks just like its command."""
    data = [0x23, 0xCB, 0x26, 1, 0, (s.mode != "off") * 4 | s.ifeel * 0x80, MODE_BITS[s.mode] + 1, 31 - int(s.set), FAN_BITS[s.fan]]
    out = [seg(lsb(*data, 0, sum(data) & 0xFF), (3000, 1650), gap=10000)]
    if s.ifeel:
        report = [0x23, 0xCB, 0x26, 2, 0, 0, 0, 0, int(s.room), 0x80]
        out.append(seg(lsb(*report, sum(report) & 0xFF), (3000, 1650)))
    return out


def table_remote(s):
    """A remote whose set temperature follows no rule, with every byte sent inverted too."""
    codes = [0, 1, 3, 2, 6, 7, 5, 4, 12, 13, 9, 8, 10, 11]
    data = [0xB2, (FAN_BITS[s.fan] << 4) | s.ifeel << 1 | 1, codes[int(s.set) - 17] << 4 | MODE_BITS[s.mode]]
    out = [seg(msb(*(x for b in data for x in (b, b ^ 0xFF))))]
    if s.ifeel:
        out.append(seg(msb(0xB9, int(s.room), 0x5A)))
    return out


def inside_remote(s):
    """A remote that sends the room temperature only inside its command."""
    data = [0x23, 0xCB, 0x26, MODE_BITS[s.mode], FAN_BITS[s.fan], int(s.set) - 16, int(s.room or 0) if s.ifeel else 0, s.ifeel]
    return [seg(lsb(*data, sum(data) & 0xFF))]



TCL_MODES = {"heat": (1, 0x90, 0, 0x88), "dry": (2, 0, 0, 0x80), "cool": (3, 8, 0x38, 0x80), "fan": (7, 0, 0, 0x80), "auto": (8, 0, 0, 0x80)}
TCL_FANS = {"auto": (0xC0, 0x20, 0, 0), "quiet": (0xE0, 0x40, 2, 0), "low": (0xC0, 0x40, 2, 0), "medium": (0xC0, 0x80, 3, 0), "high": (0xC0, 0xC0, 5, 0), "turbo": (0xC0, 0xC0, 5, 0x40)}


def tcl_remote(s):
    """Three parts with a sum each. The room temperature is only inside the last, and dry has its own fan speed."""
    mode, extra, swing, last = TCL_MODES[s.mode]
    level, speed, fan, turbo = TCL_FANS["low" if s.mode == "dry" else s.fan]
    on = 0x80 if s.ifeel else 0
    second = [0x23, 0xCB, 0x26, 2, 0, level, speed, extra, 0x83, 0, 0, 0, 0]
    third = [0x23, 0xCB, 0x26, 1, on, 0x24, on | turbo | mode, 31 - int(s.set), swing | fan, 0, 0, int(s.room or 0) if s.ifeel else 0, last]
    parts = [bytes.fromhex("23CB26030007001000000000003D"), [*second, sum(second) + 15 & 0xFF], [*third, sum(third) & 0xFF]]
    return [seg(lsb(*part), (3070, 1630), gap=28700) for part in parts]


def state(set_to, room=None, mode="heat", fan="medium"):
    return State(set_to, room is not None, mode, fan, room)


def press(build, sent, shown=None, seed=0):
    """A press that sent one state, while the screen showed (or was read as) another."""
    return Press((jitter(encode(build(sent)), seed),), shown or sent)


def set_presses(build, temperatures=range(22, 27)):
    return [press(build, state(t), seed=t) for t in temperatures]


def option_presses(build, modes=("cool", "dry", "fan", "auto", "off"), fans=("auto", "quiet", "low", "medium_high", "high")):
    """Modes, then fan speeds in another mode. Only the mode and fan are entered."""
    sent = [state(24, 21, m) for m in modes] + [state(24, 21, "cool", f) for f in fans]
    return [press(build, s, State(None, True, s.mode, s.fan, 21), seed=i) for i, s in enumerate(sent)]


def bits(segments):
    return [s.bits for s in segments]


@pytest.mark.parametrize("build", [gree_remote, sum_remote])
def test_a_few_presses_give_every_command(build):
    presses = set_presses(build)
    command = learn_command(presses)
    assert (command.temperatures[0], command.temperatures[-1]) == (16, 31)
    presses += [press(build, state(t, 21), seed=t) for t in (26, 27, 28)]
    assert learn_report(presses, learn_command(presses))[0] is Report.MORE
    presses += [press(build, state(t, room), seed=t) for t, room in ((27, 23), (26, 25), (25, 28))]
    result, report = learn_report(presses, learn_command(presses))
    assert result is Report.FOUND
    assert report.message(30)[0].bits == build(state(20, 30))[-1].bits

    command = learn_command(presses[:8] + option_presses(build), report=report)
    command = Command.from_dict(json.loads(json.dumps(command.as_dict())))
    assert set(command.modes) == set(MODE_BITS)
    assert set(command.fans) == set(FAN_BITS)
    # All of them, though only a few were ever captured.
    for mode in command.modes:
        for fan in command.fans:
            for t in range(16, 31):
                for room in (None, 20):
                    s = state(t, room, mode, fan)
                    sent = build(s)
                    assert bits(command.message(s)) == bits(sent)[: len(command.segments)], s
                    assert read_signals([jitter(encode(sent), t)], command, [report]) == s


@pytest.mark.parametrize("build", [gree_remote, sum_remote])
@pytest.mark.parametrize("room", [20, 21, 23])
def test_options_are_found_next_to_an_unknown_report(build, room):
    """The room temperature was skipped: the report isn't known, and may look just like the command."""
    presses = set_presses(build) + [press(build, state(t, 21), seed=t) for t in (26, 27, 28)]
    for mode in MODE_BITS:
        for fan in FAN_BITS:
            sent = press(build, state(24, room, mode, fan), State(None, True, mode, fan))
            command = learn_command([*presses, sent])
            if command is None:
                assert mode != "heat" and fan != "medium"  # two new settings at once may be refused
                continue
            s = state(24, 21, mode, fan)
            assert bits(command.message(s)) == bits(build(s))[: len(command.segments)], s


def test_matches_the_real_gree_captures():
    """Both commands that were captured from the real remote on 2026-12-18."""
    real = {
        state(26, 21): ("3C0A4050", "00C400C0", "3C0A4070", "00003030"),
        state(27): ("3C0B4050", "00C000D0", "3C0B4070", "00003040"),
    }
    presses = set_presses(gree_remote) + [press(gree_remote, state(t, 21)) for t in (22, 23, 24)]
    command = learn_command(presses)
    for shown, frames in real.items():
        sent = [s.bits[:32] for s in command.message(shown)[:4]]
        assert sent == [lsb(*bytes.fromhex(f)) for f in frames]


def test_a_known_report_needs_one_room_temperature():
    presses = set_presses(gree_remote) + [press(gree_remote, state(t, 21)) for t in (26, 27, 28)]
    command = learn_command(presses)
    result, report = learn_report(presses, command, [GREE])
    assert (result, report.segments, report.command) == (Report.FOUND, GREE.segments, None)
    # Not when the remote showed something else than what was sent.
    wrong = [press(gree_remote, state(t, 21), state(t, 22)) for t in (26, 27, 28)]
    assert learn_report(wrong, command, [GREE])[0] is Report.MORE


@pytest.mark.parametrize("build", [gree_remote, sum_remote])
def test_a_remote_that_does_not_show_the_room_temperature(build):
    def unseen(t, room):
        return press(build, state(t, room), State(t, True, "heat", "medium"), seed=t)

    presses = set_presses(build) + [unseen(t, 21) for t in (26, 27, 28)]
    command = learn_command(presses)
    assert learn_report(presses, command)[0] is Report.MORE
    for t, room in ((27, 24), (26, 26), (25, 29)):
        presses.append(unseen(t, room))
        result, report = learn_report(presses, command)
        if result is Report.FOUND:
            break
    assert result is Report.FOUND
    for room in range(10, 41):
        assert report.message(room)[0].bits == build(state(20, room))[-1].bits


def test_unseen_room_temperature_inside_the_command_is_refused():
    rooms = (21, 21, 21, 22, 24, 27, 28, 25)
    presses = set_presses(inside_remote) + [
        press(inside_remote, state(t, room), State(t, True, "heat", "medium"))
        for t, room in zip((26, 27, 28, 27, 26, 25, 24, 23), rooms)
    ]
    command = learn_command(presses[:8])
    for c in (command, None):
        assert learn_report(presses, c) == (Report.NOT_FOUND if c is None else Report.INSIDE, None)


def test_matches_the_real_tcl_captures():
    """Captured from a real TCL remote on 2026-12-18, at heat and high fan. It showed 27 °C in the room."""
    real = {
        state(23, None, "heat", "high"): "23CB2601002401080500000088CF",
        state(27, None, "heat", "high"): "23CB2601002401040500000088CB",
        state(28, 27, "heat", "high"): "23CB2601802481030500001B88E5",
        state(30, 27, "heat", "high"): "23CB2601802481010500001B88E3",
        state(22, 27, "heat", "high"): "23CB2601802481090500001B88EB",
    }
    for shown, part in real.items():
        assert tcl_remote(shown)[-1].bits == lsb(*bytes.fromhex(part))
    real = {
        state(26, None, "auto", "auto"): ("23CB260200C02000830000000088", "23CB2601002408050000000080C6"),
        state(23, None, "cool", "auto"): ("23CB260200C02008830000000090", "23CB2601002403083800000080FC"),
        state(26, None, "dry", "auto"): ("23CB260200C040008300000000A8", "23CB2601002402050200000080C2"),
        state(17, None, "fan", "auto"): ("23CB260200C02000830000000088", "23CB26010024070E0000000080CE"),
        state(17, None, "fan", "quiet"): ("23CB260200E040008300000000C8", "23CB26010024070E0200000080D0"),
        state(26, None, "heat", "turbo"): ("23CB260200C0C0908300000000B8", "23CB26010024410505000000880C"),
    }
    for shown, parts in real.items():
        assert [s.bits for s in tcl_remote(shown)[1:]] == [lsb(*bytes.fromhex(part)) for part in parts]


def tcl_presses(*options):
    """Set temperatures at heat and turbo, then these modes and fan speeds, as with the real remote."""
    presses = [press(tcl_remote, state(t, None, "heat", "turbo"), seed=t) for t in range(23, 28)]
    return presses + [
        press(tcl_remote, state(22, None, mode, fan), State(None, False, mode, fan), seed=i)
        for i, (mode, fan) in enumerate(options)
    ]


def test_a_mode_with_its_own_fan_speed():
    options = [("auto", "auto"), ("cool", "auto"), ("heat", "high"), ("dry", "auto"), ("fan", "auto"), ("fan", "quiet")]
    command = learn_command(tcl_presses(*options))
    # High and turbo were only captured in heat, so it can't be told yet which bits are the fan's.
    known = command.describe()
    assert known["linked"] is False
    assert known["some_fans"]["heat"] == ["turbo", "high"]
    assert command.row(state(22, None, "heat", "auto")) is None
    s = state(19, None, "cool", "quiet")
    assert bits(command.message(s)) == bits(tcl_remote(s))

    command = learn_command(tcl_presses(*options, *(("fan", f) for f in ("low", "medium", "high", "turbo"))))
    command = Command.from_dict(json.loads(json.dumps(command.as_dict())))
    known = command.describe()
    assert (known["linked"], known["some_fans"]) == (True, {"dry": ["auto"]})
    for mode in ("heat", "cool", "auto", "fan"):
        for fan in TCL_FANS:
            for t in range(16, 32):
                s = state(t, None, mode, fan)
                assert bits(command.message(s)) == bits(tcl_remote(s)), s
                assert command.read(row_of(tcl_remote(s))) == s
    with pytest.raises(ProfileError):
        command.message(state(22, None, "dry", "quiet"))


def test_a_command_of_an_earlier_version_can_be_read():
    command = learn_command(set_presses(gree_remote))
    data = command.as_dict()
    del data["totals"], data["heard"]
    s = state(25)
    assert bits(Command.from_dict(data).message(s)) == bits(gree_remote(s))[: len(command.segments)]


@pytest.mark.parametrize("build", [tcl_remote, inside_remote])
@pytest.mark.parametrize("room", [27, None])
def test_a_room_temperature_inside_the_command_is_found_at_once(build, room):
    presses = [press(build, state(t, None, "heat", "high"), seed=t) for t in range(23, 28)]
    presses += [
        press(build, state(t, 27, "heat", "high"), State(t, True, "heat", "high", room), seed=t) for t in (28, 29, 30)
    ]
    command = learn_command(presses)
    assert learn_report(presses, command) == (Report.INSIDE, None)
    assert find_room_inside(presses, command).room == 27
    # Also when the remote got warmer.
    warmer = press(build, state(22, 30, "heat", "high"), State(22, True, "heat", "high", room and 30))
    assert find_room_inside([*presses, warmer], command).room == 30


def test_a_room_temperature_inside_the_command_can_be_sent():
    presses = tcl_presses(("heat", "auto"), ("cool", "auto"), ("cool", "quiet"))
    ifeel = [
        press(tcl_remote, state(t, room, "heat", "turbo"), State(t, True, "heat", "turbo"))
        for t, room in ((28, 27), (29, 27), (30, 26))
    ]
    found = find_room_inside(ifeel, learn_command([*presses[:5], ifeel[0]]))
    assert found.room == 26
    command = learn_command([*presses, *ifeel], room=found.field)
    command = Command.from_dict(json.loads(json.dumps(command.as_dict())))
    assert (command.describe()["ifeel"], command.describe()["room"]) == (True, True)
    for mode in command.modes:
        for fan in command.fans:
            for room in (None, 5, 19, 33):
                s = state(21, room, mode, fan)
                assert bits(command.message(s)) == bits(tcl_remote(s)), s
                assert read_signals([encode(tcl_remote(s))], command) == s
    with pytest.raises(ProfileError):
        command.message(State(21, True, "cool", "auto"))


@pytest.mark.parametrize("build", [gree_remote, sum_remote, table_remote])
def test_a_separate_report_is_not_taken_for_one_inside(build):
    presses = set_presses(build) + [press(build, state(t, 21), State(t, True, "heat", "medium")) for t in (27, 28, 29)]
    command = learn_command(presses)
    assert find_room_inside(presses, command) is None


def test_the_report_must_stay_while_the_set_temperature_changes():
    presses = [press(gree_remote, state(26, room)) for room in (21, 23)]
    command = learn_command(set_presses(gree_remote) + presses)
    assert learn_report(presses, command)[0] is Report.SAME_SET
    assert learn_report([*presses, press(gree_remote, state(27, 23))], command)[0] is Report.FOUND


@pytest.mark.parametrize("skipped", [False, True])
def test_room_temperature_inside_the_command_is_refused(skipped):
    presses = set_presses(inside_remote) + [
        press(inside_remote, state(t, room)) for t, room in ((26, 21), (27, 21), (28, 21), (27, 22), (26, 24), (25, 27))
    ]
    command = None if skipped else learn_command(presses)
    result, report = learn_report(presses, command)
    assert (result, report) == (Report.NOT_FOUND if skipped else Report.INSIDE, None)


def test_a_wrong_set_temperature_is_found():
    presses = set_presses(gree_remote, (22, 23, 24, 25)) + [press(gree_remote, state(27), state(26))]
    assert learn_command(presses) is None
    without = [learn_command(presses[:i] + presses[i + 1 :]) is not None for i in range(5)]
    assert without == [False, False, False, False, True]


def test_set_temperatures_without_a_rule():
    presses = set_presses(table_remote) + [press(table_remote, state(t, 21)) for t in (24, 25, 26)]
    assert learn_command(presses) is None
    presses += option_presses(table_remote, ("cool",), ("low",))
    command = Command.from_dict(learn_command(presses, table=True).as_dict())
    assert command.temperatures == (22, 23, 24, 25, 26)
    for s in (state(22), state(25, 21), state(26, 21, "cool"), state(23, None, "heat", "low")):
        assert bits(command.message(s)) == bits(table_remote(s))[:1]
        assert read_signals([encode(table_remote(s))], command).mode == s.mode
    with pytest.raises(ProfileError):
        command.message(state(27))


def test_a_mode_that_was_not_learned_is_refused_and_not_read():
    command = learn_command(set_presses(gree_remote))
    with pytest.raises(ProfileError):
        command.message(state(24, None, "cool"))
    assert read_signals([encode(gree_remote(state(24, None, "cool")))], command) is None
    assert read_signals([[500, 500]], command) is None


def test_another_button_before_the_mode_does_not_count():
    """Cycling to a mode sends those on the way too: the last one is what the screen shows."""
    way = tuple(tuple(encode(gree_remote(state(24, 21, m)))) for m in ("cool", "dry"))
    presses = set_presses(gree_remote) + [press(gree_remote, state(t, 21)) for t in (26, 27, 28)]
    command = learn_command([*presses, Press(way, State(None, True, "dry", "medium", 21))])
    assert bits(command.message(state(20, None, "dry"))) == bits(gree_remote(state(20, None, "dry")))


# -------------------------------------------------------------- as data


@pytest.mark.parametrize("name", FORMATS)
def test_profile_survives_json(name):
    profile = only(learn(samples(FORMATS[name])))
    data = {**profile.as_dict(), "name": "Bedroom"}
    again = Profile.from_dict(json.loads(json.dumps(data)))
    assert again.timings(23) == profile.timings(23)


def test_bad_profiles_are_refused():
    good = GREE.as_dict()
    assert Profile.from_dict(good) == GREE
    segment = good["segments"][0]
    field = segment["temperature"]
    for change in (
        {"format": 2}, {"name": " "}, {"carrier": 5}, {"minimum": 60}, {"step": 0}, {"segments": []}, {"segments": None},
        {"maximum": float("nan")},
        {"segments": [{**segment, "bits": "01x"}]},
        {"segments": [{**segment, "mark": -5}]},
        {"segments": [{**segment, "temperature": None}]},
        {"segments": [{**segment, "temperature": {**field, "start": 12}}]},
        {"segments": [{**segment, "temperature": {**field, "length": 3}}]},
        {"segments": [{**segment, "checks": [{"start": 8, "length": 8, "order": "lsb", "rule": "eval", "constant": 0}]}]},
        {"segments": [{**segment, "gap": 10000}] * 40},
    ):  # fmt: skip
        with pytest.raises(ProfileError):
            Profile.from_dict({**good, **change})
    for junk in (None, [], "x", 5, {}):
        with pytest.raises(ProfileError):
            Profile.from_dict(junk)


def test_the_command_is_saved_with_the_profile():
    presses = set_presses(gree_remote) + [press(gree_remote, state(t, 21)) for t in (26, 27, 28)]
    command = learn_command(presses)
    data = {**GREE.as_dict(), "command": command.as_dict()}
    profile = Profile.from_dict(json.loads(json.dumps(data)))
    assert profile.command == command
    assert profile.timings(21) == GREE.timings(21)
    assert profile.as_dict() == data
    assert "command" not in GREE.as_dict()
    good = command.as_dict()
    for change in (
        {"segments": []}, {"segments": good["segments"] * 9}, {"modes": ["heat", "swim"]}, {"fans": []}, {"temperatures": []},
        {"set": None}, {"set": {**good["set"], "start": 5000}}, {"checks": [{**good["checks"][0], "rule": "eval"}]},
        {"checks": [{**good["checks"][0], "shifts": {"room": {}}}]}, {"choices": [{"positions": [1], "by": ["room"], "values": []}]},
        {"choices": [{"positions": [9999], "by": ["mode"], "values": []}]},
        {"choices": [{"positions": [1], "by": ["mode"], "values": [{"when": ["heat"], "bits": "01"}]}]},
    ):  # fmt: skip
        with pytest.raises(ProfileError):
            Profile.from_dict({**data, "command": {**good, **change}})
    with pytest.raises(ProfileError):
        Profile.from_dict({**data, "command": "x"})
