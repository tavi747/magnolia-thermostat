"""Learn what a remote sends, from key presses with what its screen showed after each.

1. learn_command(): presses with different set temperatures show the temperature's
   bits and the checksums. Presses with iFeel on, and with other modes and fan
   speeds, show the bits of those.
2. learn_report(): what comes on top of the command while iFeel is on, and follows
   the room temperature. It must stay the same when the set temperature changes.
   That tells a separate report, which is safe to send on its own, from a full
   command that happens to contain the room temperature: sending that one would
   change the A/C's settings.
"""

from __future__ import annotations

from collections.abc import Iterable, Iterator, Sequence
from dataclasses import dataclass, replace
from enum import StrEnum
from itertools import combinations
from statistics import median

from .codec import CodecError, Segment, decode
from .command import MAX_SET, MIN_SET, Checksum, Choice, Command, RoomField, State, Total, difference, row_of
from .fields import (
    ORDERS,
    RULES,
    CheckField,
    ProfileError,
    TemperatureField,
    apply_rule,
    read_bits,
    round_half_up,
)
from .profile import MAX_TEMP, MAX_TIMINGS, MIN_TEMP, Profile, SegmentSpec

MIN_TEMPERATURES = 4
# What a remote may measure, when it doesn't show it (°C), and how many presses to try that with.
MIN_ROOM = 5
MAX_ROOM = 45
MAX_UNSEEN = 8
# What a byte in the command may say to be taken for the room temperature, when nobody entered it.
LIKELY_ROOM = (10, 40)
_SCALES = (1, 2, 10, 1.8, -1, -2)


@dataclass(frozen=True, slots=True)
class Press:
    """Every signal heard for a key press, and what the remote's screen showed after it."""

    signals: tuple[tuple[int, ...], ...]
    state: State


class Report(StrEnum):
    """What the presses say about the room temperature's report."""

    FOUND = "found"
    MORE = "more"  # another room temperature is needed
    SAME_SET = "same_set"  # found, but the set temperature was the same every time
    INSIDE = "inside"  # the room temperature is a part of the full command
    NOT_FOUND = "not_found"


def decode_all(signals: Sequence[Sequence[int]]) -> list[list[Segment]]:
    """Decode the signals that can be read, and skip noise."""
    decoded = []
    for signal in signals:
        try:
            decoded.append(decode(signal))
        except CodecError:
            continue
    return decoded


def learn(
    heard: dict[float, list[list[Segment]]], *, table: bool = False, minimum: int = MIN_TEMPERATURES
) -> list[Profile]:
    """Return the candidate profiles for the signals heard at each temperature.

    With `table`, only for the captured temperatures. With fewer of them than
    MIN_TEMPERATURES, only what leaves no doubt.
    """
    if len(heard) < minimum or not all(heard.values()):
        return []
    fit = _fit_table if table else _fit_rule if len(heard) >= MIN_TEMPERATURES else _fit_certain_rule
    candidates: list[Profile] = []

    # The whole signal, as in the shortest one heard: a report may have several parts.
    shortest = min((s for signals in heard.values() for s in signals), key=len)
    if len(shortest) > 1:
        rows = {t: _last_signal_like(signals, shortest) for t, signals in heard.items()}
        if all(rows.values()):
            specs = [
                _fixed({t: row[i] for t, row in rows.items()}) or fit({t: row[i] for t, row in rows.items()})
                for i in range(len(shortest))
            ]
            if None not in specs and any(s.temperature or s.table for s in specs):
                candidates += _profile(specs)

    # One segment on its own, wherever it is in the signals: the shortest first.
    shapes: list[Segment] = []
    for signal in next(iter(heard.values())):
        for segment in signal:
            if not any(segment.same_shape(shape) for shape in shapes):
                shapes.append(segment)
    for shape in sorted(shapes, key=lambda s: len(s.bits)):
        found = {t: _last_segment_like(signals, shape) for t, signals in heard.items()}
        if None in found.values():
            continue
        if (spec := fit(found)) is not None:
            candidates += _profile([spec])
    return candidates


def recognize(profiles: Sequence[Profile], signals: Sequence[Sequence[int]]) -> tuple[Profile, float] | None:
    """Return the known profile that the last of these signals fits, and the temperature it reports."""
    for signal in reversed(decode_all(signals)):
        for profile in profiles:
            for temperature in profile.sendable():
                if _contains(signal, profile.message(temperature)):
                    return profile, temperature
    return None


def _contains(signal: list[Segment], message: list[Segment]) -> bool:
    size = len(message)
    return any(
        all(a.same_shape(b) and a.bits == b.bits for a, b in zip(signal[i : i + size], message))
        for i in range(len(signal) - size + 1)
    )


def _last_signal_like(signals: list[list[Segment]], shape: list[Segment]) -> list[Segment] | None:
    for signal in reversed(signals):
        if len(signal) == len(shape) and all(a.same_shape(b) for a, b in zip(signal, shape)):
            return signal
    return None


def _last_segment_like(signals: list[list[Segment]], shape: Segment) -> Segment | None:
    for signal in reversed(signals):
        for segment in reversed(signal):
            if segment.same_shape(shape):
                return segment
    return None


def _fit_certain_rule(found: dict[float, Segment]) -> SegmentSpec | None:
    """Find a rule that a few temperatures are enough for: a whole byte that is the temperature."""
    spec = _fit_rule(found)
    if spec is None or spec.temperature is None:
        return None
    place = spec.temperature
    if not _plain(place) or place.start % 8 or place.length != 8:
        return None
    rows = [(t, s.bits) for t, s in found.items()]
    values = [v for t in range(MIN_TEMP, MAX_TEMP + 1) if (v := place.value(t)) is not None]
    for check in spec.checks:
        # Every checksum that fits must say the same for the temperatures not seen yet.
        fits = list(_check_options(rows, place, check.start, check.length))
        if len({tuple(_placed(c, v) for v in values) for c in fits}) != 1:
            return None
    return spec


def _placed(check: CheckField, value: int) -> str:
    bits = format(check.value(value), f"0{check.length}b")
    return bits[::-1] if check.order == "lsb" else bits


def _average(segments: Sequence[Segment]) -> Segment:
    """The first segment's bits with the middle timings of all of them."""

    def middle(values: list[int]) -> int:
        return round(median(values))

    headers = [s.header for s in segments if s.header is not None]
    gaps = [s.gap for s in segments if s.gap is not None]
    return replace(
        segments[0],
        header=(middle([h[0] for h in headers]), middle([h[1] for h in headers])) if headers else None,
        mark=middle([s.mark for s in segments]),
        zero=middle([s.zero for s in segments]),
        one=middle([s.one for s in segments]),
        gap=middle(gaps) if gaps else None,
    )


def _fixed(found: dict[float, Segment]) -> SegmentSpec | None:
    segments = list(found.values())
    return SegmentSpec(_average(segments)) if len({s.bits for s in segments}) == 1 else None


def _fit_table(found: dict[float, Segment]) -> SegmentSpec | None:
    """Remember the bits of each temperature. Each must have its own."""
    if len({s.bits for s in found.values()}) != len(found):
        return None
    return SegmentSpec(_average(list(found.values())), table={t: s.bits for t, s in found.items()})


def _fit_rule(found: dict[float, Segment], *, shrink: bool = True) -> SegmentSpec | None:
    """Find the temperature field, and checksums that explain every other changing bit."""
    rows = [(t, s.bits) for t, s in found.items()]
    size = len(rows[0][1])
    varying = {i for i in range(size) if len({bits[i] for _t, bits in rows}) > 1}
    if not varying:
        return None
    best: tuple[tuple[int, ...], SegmentSpec] | None = None
    base = _average(list(found.values()))
    for length in (8, 7, 6, 5, 4):
        for start in range(size - length + 1):
            if varying.isdisjoint(range(start, start + length)):
                continue
            for order in ORDERS:
                for rank, scale in enumerate(_SCALES):
                    place = _fit_temperature(rows, start, length, order, scale)
                    if place is None:
                        continue
                    checks = _fit_checks(rows, place, varying - set(range(start, start + length)))
                    if checks is None:
                        continue
                    # Prefer the plainest reading: a whole byte that is the temperature itself.
                    score = (
                        not _plain(place), start % 8 != 0 or length != 8, start % 4 != 0, rank, len(checks), -length, start,
                    )
                    if best is None or score < best[0]:
                        best = score, SegmentSpec(base, place, checks)
    if best is None:
        return None
    return _shrink(rows, best[1]) if shrink else best[1]


def _plain(place: TemperatureField) -> bool:
    """The field is the temperature itself, in °C or °F."""
    return place.offset == (32 if place.scale == 1.8 else 0)


def _shrink(rows: list[tuple[float, str]], spec: SegmentSpec, others: Sequence[int] = ()) -> SegmentSpec:
    """Drop the field's high bits that never changed, unless it is plainly a whole byte.

    They may belong to something else, so a temperature that needs them is not offered.
    `others` are more values that the field had.
    """
    place = spec.temperature
    assert place is not None
    if _plain(place) and place.start % 8 == 0 and place.length == 8:
        return spec
    values = [read_bits(bits, place.start, place.length, place.order) for _t, bits in rows]
    changed = 0
    for value in (*values, *others):
        changed |= value ^ values[0]
    length = changed.bit_length()
    dropped = place.length - length
    smaller = replace(
        place,
        length=length,
        start=place.start if place.order == "lsb" else place.start + dropped,
        offset=place.offset - (values[0] >> length << length),
    )
    size = len(rows[0][1])
    left = {i for i in range(size) if len({bits[i] for _t, bits in rows}) > 1}
    checks = _fit_checks(rows, smaller, left - set(range(smaller.start, smaller.start + length)))
    return spec if checks is None else SegmentSpec(spec.base, smaller, checks)


def _fit_temperature(
    rows: list[tuple[float, str]], start: int, length: int, order: str, scale: float
) -> TemperatureField | None:
    zero = TemperatureField(start, length, order, scale, 0)
    offset = None
    for temperature, bits in rows:
        raw = read_bits(bits, start, length, order)
        own = raw - round_half_up(temperature * scale)
        if offset is None:
            offset = own
        elif own != offset:
            return None
    return replace(zero, offset=offset)


def _fit_checks(
    rows: list[tuple[float, str]], place: TemperatureField, left: set[int]
) -> tuple[CheckField, ...] | None:
    """Explain the remaining changing bits by checksum fields, on byte or half byte borders."""
    checks: list[CheckField] = []
    taken = set(range(place.start, place.start + place.length))
    size = len(rows[0][1])
    while left:
        check = None
        for length in (8, 4):
            start = min(left) // length * length
            span = set(range(start, start + length))
            if start + length > size or span & taken:
                continue
            if (check := _fit_check(rows, place, start, length)) is not None:
                break
        if check is None:
            return None
        checks.append(check)
        taken |= span
        left = left - span
    return tuple(checks)


def _fit_check(
    rows: list[tuple[float, str]], place: TemperatureField, start: int, length: int
) -> CheckField | None:
    return next(_check_options(rows, place, start, length), None)


def _check_options(
    rows: list[tuple[float, str]], place: TemperatureField, start: int, length: int
) -> Iterator[CheckField]:
    """Yield every checksum that fits this field, the likeliest first."""
    for order in (place.order, *(o for o in ORDERS if o != place.order)):
        pairs = [
            (read_bits(bits, place.start, place.length, place.order), read_bits(bits, start, length, order))
            for _t, bits in rows
        ]
        for rule in RULES:
            value, seen = pairs[0]
            constant = difference(rule, seen, apply_rule(rule, value, 0, length), length)
            if all(apply_rule(rule, v, constant, length) == w for v, w in pairs):
                yield CheckField(start, length, order, rule, constant)


def _profile(specs: Sequence[SegmentSpec]) -> list[Profile]:
    """Wrap the segments in a profile, for the temperatures that fit its fields."""
    tables = [set(s.table) for s in specs if s.table is not None]
    if tables:
        known = sorted(set.intersection(*tables))
        step = 1 if all(float(t).is_integer() for t in known) else 0.5
        profile = Profile("", tuple(specs), known[0], known[-1], step)
        return [profile] if len(profile.timings(known[0])) <= MAX_TIMINGS else []
    fields = [s.temperature for s in specs if s.temperature is not None]
    step = 0.5 if all(abs(f.scale) in (2, 10) for f in fields) else 1
    steps = [i * step for i in range(round(MIN_TEMP / step), round(MAX_TEMP / step) + 1)]
    usable = [t for t in steps if all(f.value(t) is not None for f in fields)]
    if len(usable) < 2:
        return []
    profile = Profile("", tuple(specs), usable[0], usable[-1], step)
    return [profile] if len(profile.timings(usable[0])) <= MAX_TIMINGS else []


# ----------------------------------------------------------- the full command


@dataclass(frozen=True, slots=True)
class _Row:
    """The command's segments in one press, as a row of bits."""

    state: State
    segments: list[Segment]
    bits: str


def learn_command(
    presses: Sequence[Press], *, report: Profile | None = None, table: bool = False, room: RoomField | None = None
) -> Command | None:
    """Return the full command that explains all presses, or None.

    `room` is where find_room_inside() found the room temperature in it.

    The first presses have iFeel off and differ only in the set temperature. With
    `table`, only the set temperatures that were captured are known.
    """
    if not presses:
        return None
    first = presses[0].state
    heard = [(p.state, decode_all(p.signals)) for p in presses]
    start = [(s, signals) for s, signals in heard if replace(s, set=None) == replace(first, set=None)]
    if len({s.set for s, _signals in start}) < MIN_TEMPERATURES:
        return None
    for shape in sorted(start[0][1], key=lambda signal: -sum(len(s.bits) for s in signal)):
        rows = [_Row(s, found, row_of(found)) for s, signals in start if (found := _last_signal_like(signals, shape))]
        if len(rows) == len(start) and (command := _fit_command(rows, table, room)) is not None:
            break
    else:
        return None
    others: list[str] = []
    for state, signals in sorted(heard, key=lambda item: item[0].set is None):
        if any(state is s for s, _signals in start):
            continue
        if state.set is None and not others:
            if (command := _fit_command(rows, table, room)) is None:
                return None
            others = not_commands(command, [x for s, found in heard if s.set is not None for x in found])
        row = _pick(command, state, signals, report, others)
        if row is None:
            return None
        rows.append(row)
    return _fit_command(rows, table, room)


def not_commands(command: Command, signals: list[list[Segment]]) -> list[str]:
    """Return what has the command's shape but isn't one, such as a report that isn't known yet."""
    size = len(command.segments)
    rows = {row_of(signal[i : i + size]) for signal in signals for i in command.windows(signal)}
    return [row for row in rows if command.read(row) is None]


def _distance(a: str, b: str) -> int:
    return sum(x != y for x, y in zip(a, b))


def _is_other(command: Command, row: str, others: Sequence[str]) -> bool:
    """Return whether a row is more like what was no command than like any command that is known."""
    if not others:
        return False
    states = (State(t, on, command.modes[0], command.fans[0]) for t in command.temperatures for on in (False, True))
    checks = command.check_positions()
    known = [x for state in states if (x := command.row(state)) is not None]

    def nearest(rows: Sequence[str]) -> int:
        return min(_distance(plain(row), plain(x)) for x in rows)

    def plain(bits: str) -> str:
        # A checksum changes many bits at once, whatever the row is.
        return "".join("0" if i in checks else bit for i, bit in enumerate(bits))

    return nearest(others) < nearest(known or [row_of(command.segments)])


def last_command(
    command: Command, signals: list[list[Segment]], report: Profile | None, others: Sequence[str] = ()
) -> list[Segment] | None:
    """Return the last segments with the command's shape. A report may have that shape too.

    `others` are rows that were no command: what is more like those isn't one either.
    """
    size = len(command.segments)
    messages = [] if report is None else [report.message(t) for t in report.sendable()]
    for signal in reversed(signals):
        for i in reversed(command.windows(signal)):
            found = signal[i : i + size]
            if any(_contains(found, message) for message in messages):
                continue
            if _is_other(command, row_of(found), others):
                continue
            return found
    return None


def read_set(command: Command, signals: list[list[Segment]]) -> float | None:
    """Return the set temperature in a command, also when iFeel is on and not known yet."""
    if command.place is None:
        return None
    size = len(command.segments)
    best: tuple[int, int] | None = None
    for signal in reversed(signals):
        for i in reversed(command.windows(signal)):
            bits = row_of(signal[i : i + size])
            value = command.set_value(bits)
            assert value is not None
            # A report may have the same shape: the command is what is most like the known one.
            base = command.row(State(None, False, command.modes[0], command.fans[0]), value) or ""
            distance = _distance(bits, base)
            if best is None or distance < best[0]:
                best = distance, value
    if best is None:
        return None
    return next((t for t in command.temperatures if command.place.value(t) == best[1]), None)


def _pick(
    command: Command, state: State, signals: list[list[Segment]], report: Profile | None, others: Sequence[str]
) -> _Row | None:
    """Find the command among everything heard for a press."""
    if state.set is None:
        # Another mode or fan speed. The last one counts: earlier ones were on the way to it.
        if (last := last_command(command, signals, report, others)) is None:
            return None
        bits = row_of(last)
        if command.place is None:  # no field: the temperature whose bits these are, if any
            state = replace(state, set=_shown_set(command, bits))
        return _Row(state, last, bits)
    size = len(command.segments)
    found = [signal[i : i + size] for signal in signals for i in command.windows(signal)]
    # A report may look just like a command, so take what is most like the expected one.
    base = command.row(State(state.set, False, command.modes[0], command.fans[0])) or row_of(command.segments)
    best = min(reversed(found), key=lambda f: _distance(row_of(f), base), default=None)
    return None if best is None else _Row(state, best, row_of(best))


def _shown_set(command: Command, bits: str) -> float | None:
    for choice in command.choices:
        if choice.by == ("set",):
            seen = "".join(bits[p] for p in choice.positions)
            return next((float(key[0]) for key, value in choice.values.items() if value == seen), None)
    return None


def _fit_command(rows: Sequence[_Row], table: bool, room: RoomField | None) -> Command | None:
    """Explain every bit that changes between the rows."""
    first = rows[0].state
    same = [r for r in rows if replace(r.state, set=None) == replace(first, set=None)]
    found = {r.state.set: r.bits for r in same if r.state.set is not None}
    size = len(rows[0].bits)
    segments = tuple(_average([r.segments[i] for r in rows]) for i in range(len(rows[0].segments)))
    modes = tuple(dict.fromkeys(r.state.mode for r in rows))
    fans = tuple(dict.fromkeys(r.state.fan for r in rows))
    heard = tuple(dict.fromkeys((r.state.mode, r.state.fan) for r in rows))
    totals = _fit_totals(rows)
    summed = {i for total in totals for i in range(total.at, total.at + 8)}
    if room is not None and any(
        not r.state.ifeel and r.bits[room.start : room.start + 8] != room.off for r in rows
    ):
        return None
    if table:
        if room is not None:
            return None
        if len(set(found.values())) != len(found):
            return None
        choices = _fit_choices(
            rows, [p for p in range(size) if p not in summed], ("set", "ifeel", "mode", "fan", "room")
        )
        if choices is None:
            return None
        return Command(segments, modes, fans, tuple(sorted(found)), choices=choices, totals=totals, heard=heard)

    spec = _fit_rule({t: Segment(bits, None, 0, 0, 0) for t, bits in found.items()}, shrink=False)
    if spec is None or spec.temperature is None:
        return None
    base_rows = list(found.items())
    place = spec.temperature
    others = [
        value
        for r in rows
        if r.state.set is not None
        and (value := read_bits(r.bits, place.start, place.length, place.order)) == place.value(r.state.set)
    ]
    spec = _shrink(base_rows, spec, others)
    place = spec.temperature
    assert place is not None
    # The temperature on the screen must be the one that was sent.
    if any(
        r.state.set is not None
        and place.value(r.state.set) not in (None, read_bits(r.bits, place.start, place.length, place.order))
        for r in rows
    ):
        return None
    taken = summed | set(range(place.start, place.start + place.length))
    checked = [c for c in spec.checks if not summed.issuperset(range(c.start, c.start + c.length))]
    if room is not None:
        if checked:
            return None  # how the room temperature changes these isn't known
        taken |= set(range(room.start, room.start + 8))
    for check in checked:
        taken |= set(range(check.start, check.start + check.length))
    choices = _fit_choices(rows, [p for p in range(size) if p not in taken], ("ifeel", "mode", "fan", "room"))
    if choices is None:
        return None
    # Every group of bits shifts a checksum on its own.
    settings = list(dict.fromkeys(["ifeel", "mode", "fan", *("+".join(c.by) for c in choices)]))
    checks = []
    for check in checked:
        options = _check_options(base_rows, place, check.start, check.length)
        fitted = next((c for o in options if (c := _fit_shifts(rows, place, o, settings)) is not None), None)
        if fitted is None:
            return None
        checks.append(fitted)
    return Command(segments, modes, fans, _set_range(place, found), place, tuple(checks), choices, totals, heard, room)


def _fit_totals(rows: Sequence[_Row]) -> tuple[Total, ...]:
    """Find the parts that end with the sum of their own bytes in every press."""
    totals, start = [], 0
    for segment in rows[0].segments:
        size = len(segment.bits)
        if size >= 24 and not size % 8 and "1" in segment.bits:
            at = start + size - 8
            different = len({r.bits[start:at] for r in rows})
            for order in ORDERS:
                plain = Total(start, at, order)
                off = {(read_bits(r.bits, at, 8, order) - plain.value(r.bits)) % 256 for r in rows}
                # With a constant it takes a few different ones to be sure.
                if len(off) == 1 and (off == {0} or different > 2):
                    totals.append(replace(plain, constant=off.pop()))
                    break
        start += size + -size % 8
    return tuple(totals)


def _set_range(place: TemperatureField, found: Iterable[float]) -> tuple[float, ...]:
    """Return the set temperatures the field has room for, in what an A/C may offer."""
    step = 0.5 if abs(place.scale) in (2, 10) or any(t % 1 for t in found) else 1
    low, high = min(MIN_SET, *found), max(MAX_SET, *found)
    steps = [i * step for i in range(round(low / step), round(high / step) + 1)]
    return tuple(float(t) for t in steps if place.value(t) is not None)


def _fit_choices(
    rows: Sequence[_Row], positions: Iterable[int], settings: tuple[str, ...]
) -> tuple[Choice, ...] | None:
    """Give every changing bit to the one setting it follows, or else to the fewest together."""
    groups = [by for size in range(1, len(settings) + 1) for by in combinations(settings, size)]
    labels = {by: [tuple(r.state.label(setting) for setting in by) for r in rows] for by in groups}
    found: dict[tuple[str, ...], list[int]] = {}
    for position in positions:
        bits = [r.bits[position] for r in rows]
        if len(set(bits)) == 1:
            continue
        for by in groups:
            seen: dict[tuple[str, ...], str] = {}
            if all(seen.setdefault(label, bit) == bit for label, bit in zip(labels[by], bits)):
                found.setdefault(by, []).append(position)
                break
        else:
            return None
    choices = []
    for by, spots in found.items():
        values = {label: "".join(r.bits[p] for p in spots) for label, r in zip(labels[by], rows)}
        choices.append(Choice(tuple(spots), by, _fill_fans(values) if by == ("mode", "fan") else values))
    return tuple(choices)


def _fill_fans(values: dict[tuple[str, ...], str]) -> dict[tuple[str, ...], str]:
    """Add the fan speeds that weren't captured in every mode.

    Some modes set their own fan speed, whatever the screen says: dry often does. In all
    others the same speed has the same bits.
    """
    modes = list(dict.fromkeys(mode for mode, _fan in values))

    def by_fan(own: tuple[str, ...]) -> dict[str, str] | None:
        seen: dict[str, str] = {}
        rest = [(fan, bits) for (mode, fan), bits in values.items() if mode not in own]
        return seen if all(seen.setdefault(fan, bits) == bits for fan, bits in rest) else None

    for count in range(1, (len(modes) + 1) // 2):  # the modes with their own speed must be the fewer
        fits = [(own, seen) for own in combinations(modes, count) if (seen := by_fan(own)) is not None]
        # The fan speed must have made a difference where it is said to.
        fits = [
            (own, seen)
            for own, seen in fits
            if any(len({b for (m, _f), b in values.items() if m == mode}) > 1 for mode in modes if mode not in own)
        ]
        if len(fits) == 1:
            own, seen = fits[0]
            return {(m, f): bits for m in modes if m not in own for f, bits in seen.items()} | values
        if fits:
            break  # it can't be told which
    return values


def _fit_shifts(
    rows: Sequence[_Row], place: TemperatureField, check: CheckField, settings: Sequence[str]
) -> Checksum | None:
    """Find how much each setting shifts a checksum. The first row's settings shift it by nothing.

    The settings have their own bits, so in any sum or XOR their shifts just add up.
    """
    shifts: dict[str, dict[str, int]] = {s: {rows[0].state.label(s): 0} for s in settings}
    waiting = []
    for row in rows:
        value = read_bits(row.bits, place.start, place.length, place.order)
        seen = read_bits(row.bits, check.start, check.length, check.order)
        plain = apply_rule(check.rule, value, check.constant, check.length)
        waiting.append((row.state, difference(check.rule, seen, plain, check.length)))
    while waiting:
        later = []
        for state, shift in waiting:
            unknown = [s for s in settings if state.label(s) not in shifts[s]]
            rest = shift
            for setting in settings:
                rest = difference(check.rule, rest, shifts[setting].get(state.label(setting), 0), check.length)
            if not unknown:
                if rest:
                    return None
            elif len(unknown) == 1:
                shifts[unknown[0]][state.label(unknown[0])] = rest
            else:
                later.append((state, shift))
        if len(later) == len(waiting):
            # Two changed at once, so which one shifted it can't be told: take the last one as none.
            state = later[0][0]
            setting = next(s for s in reversed(settings) if state.label(s) not in shifts[s])
            shifts[setting][state.label(setting)] = 0
        waiting = later
    return Checksum(check, {s: v for s, v in shifts.items() if any(v.values())})


# ------------------------------------------------- the room temperature's report


def learn_report(
    presses: Sequence[Press], command: Command | None, known: Sequence[Profile] = (), *, table: bool = False
) -> tuple[Report, Profile | None]:
    """Find the separate message with the room temperature in the presses with iFeel on.

    Not every remote shows its room temperature. Presses without it are tried with what
    each byte says, as far as that can be a room temperature.
    """
    if find_room_inside(presses, command) is not None:
        return Report.INSIDE, None
    if any(p.state.ifeel and p.state.room is None for p in presses):
        return _learn_unseen_report(presses, command, known)
    heard = [
        (p.state, p.state.room, without_command(decode_all(p.signals), command))
        for p in presses
        if p.state.ifeel and p.state.room is not None
    ]
    sent = [(state, room, signals) for state, room, signals in heard if signals]

    def in_signals(profile: Profile, room: float, signals: list[list[Segment]]) -> bool:
        try:
            message = profile.message(room)
        except ProfileError:
            return False
        return any(_contains(signal, message) for signal in signals)

    for profile in known:
        if sent and all(in_signals(profile, room, signals) for _s, room, signals in sent):
            return Report.FOUND, replace(profile, name="", command=None)

    by_room: dict[float, list[list[Segment]]] = {}
    for _state, room, signals in sent:
        by_room.setdefault(room, []).extend(signals)
    same_set = False
    for candidate in learn(by_room, table=table, minimum=2):
        shapes = [spec.base for spec in candidate.segments]
        matching = {state.set for state, room, signals in sent if in_signals(candidate, room, signals)}
        # A message of this shape with other bits: something else than the room is in it.
        if any(
            not in_signals(candidate, room, signals)
            and any(_last_segment_like([signal], shape) for signal in signals for shape in shapes)
            for _state, room, signals in sent
        ):
            continue
        if len(matching) > 1:
            return Report.FOUND, candidate
        same_set = True
    if same_set:
        return Report.SAME_SET, None
    if command is not None and any("room" in choice.by for choice in command.choices):
        return Report.INSIDE, None
    rooms = {room for _state, room, _signals in heard}
    return (Report.MORE if len(rooms) < MIN_TEMPERATURES else Report.NOT_FOUND), None


def _learn_unseen_report(
    presses: Sequence[Press], command: Command | None, known: Sequence[Profile]
) -> tuple[Report, Profile | None]:
    """Find the report when the remote doesn't show the room temperature."""
    heard = [(p, without_command(decode_all(p.signals), command)) for p in presses if p.state.ifeel]
    sent = [(p, signals) for p, signals in heard if signals]
    if len(heard) > 3 and not any(signals for _press, signals in heard[:3]):
        return Report.NOT_FOUND, None  # with iFeel on nothing more was sent than the command
    found: dict[tuple[str, ...], Profile] = {}
    same_set = False
    shapes: list[Segment] = []
    for _press, signals in sent:
        for segment in (s for signal in signals for s in signal):
            if not any(segment.same_shape(shape) for shape in shapes):
                shapes.append(segment)
    for shape in shapes:
        segments = [(p, s) for p, signals in sent if (s := _last_segment_like(signals, shape)) is not None]
        for start in range(0, len(shape.bits) - 7, 8):
            for order in ORDERS:
                read = [(p, float(read_bits(s.bits, start, 8, order))) for p, s in segments]
                if any(
                    not MIN_ROOM <= value <= MAX_ROOM or p.state.room not in (None, value) for p, value in read
                ):
                    continue
                filled = [Press(p.signals, replace(p.state, room=value)) for p, value in read]
                result, profile = learn_report(filled, command, known)
                same_set |= result is Report.SAME_SET
                if profile is not None:
                    key = tuple(s.bits for t in range(MIN_ROOM, MAX_ROOM + 1) for s in profile.message(t))
                    found.setdefault(key, profile)
    if len(found) == 1:
        return Report.FOUND, next(iter(found.values()))
    if same_set and not found:
        return Report.SAME_SET, None
    return (Report.MORE if len(heard) < MAX_UNSEEN else Report.NOT_FOUND), None


@dataclass(frozen=True, slots=True)
class RoomInside:
    """The byte of the command with the room temperature, and what it said last."""

    field: RoomField
    room: float


def find_room_inside(presses: Sequence[Press], command: Command | None) -> RoomInside | None:
    """Find the room temperature in the command, when nothing else was sent with iFeel on."""
    if command is None:
        return None
    size = len(command.segments)
    mode, fan = command.modes[0], command.fans[0]
    heard: list[tuple[float | None, str, str, str]] = []  # room, what was sent, the same learned with iFeel on and off
    for press in (p for p in presses if p.state.ifeel):
        for signal in decode_all(press.signals):
            if len(signal) % size:
                return None
            for i in range(0, len(signal), size):
                if not command.windows(signal[i : i + size]):
                    return None
                row = row_of(signal[i : i + size])
                value = command.set_value(row)
                rows = [command.row(State(press.state.set, on, mode, fan), value) for on in (True, False)]
                if rows[0] is None or rows[1] is None:
                    return None
                heard.append((press.state.room, row, rows[0], rows[1]))
    if not heard:
        return None
    checks = command.check_positions()
    place = command.place
    taken = checks if place is None else checks.union(range(place.start, place.start + place.length))
    for start in range(0, len(heard[0][1]) - 7, 8):
        byte = range(start, start + 8)
        if taken.intersection(byte):
            continue
        # Apart from this byte and the checksums it must be the command, or it is something else.
        if any(a != b for _, row, on, _ in heard for i, (a, b) in enumerate(zip(row, on)) if i not in byte and i not in checks):
            continue
        for order in ORDERS:
            read = [float(read_bits(row, start, 8, order)) for _, row, _, _ in heard]
            if any(room not in (None, value) for (room, *_), value in zip(heard, read)):
                continue
            if all(LIKELY_ROOM[0] <= value <= LIKELY_ROOM[1] for value in read) and any(
                # One bit is rather a flag for iFeel itself.
                _distance(row[start : start + 8], off[start : start + 8]) > 1
                for _, row, _, off in heard
            ):
                return RoomInside(RoomField(start, order, heard[0][3][start : start + 8]), read[-1])
    return None


def without_command(signals: list[list[Segment]], command: Command | None) -> list[list[Segment]]:
    """Return what was heard on top of the full command."""
    if command is None:
        return signals
    size = len(command.segments)
    left = []
    for signal in signals:
        rest, i = [], 0
        while i < len(signal):
            window = signal[i : i + size]
            if len(window) == size and command.windows(window) and command.read(row_of(window)) is not None:
                i += size
            else:
                rest.append(signal[i])
                i += 1
        if rest:
            left.append(rest)
    return left


def read_signals(
    signals: Sequence[Sequence[int]], command: Command | None, reports: Sequence[Profile] = ()
) -> State | None:
    """Return what the last command in the signals says, with the room temperature if it was sent too."""
    if command is None:
        return None
    size = len(command.segments)
    for signal in reversed(signals):
        (segments,) = decode_all([signal]) or ([],)
        for i in reversed(command.windows(segments)):
            if (state := command.read(row_of(segments[i : i + size]))) is not None:
                known = recognize(reports, [signal])
                return replace(state, room=known[1] if known else state.room)
    return None
