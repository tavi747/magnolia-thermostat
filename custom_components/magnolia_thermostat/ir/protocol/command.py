"""A remote's full command: what its bits mean, to read it and to build it.

An A/C remote has no code per button. Every press sends all its settings: the set
temperature, iFeel, the mode and the fan speed. Here the bits of all segments are
one row, each segment filled up to whole bytes, so that a checksum may cover any of
them.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass, replace
from itertools import product
from typing import Any

from .codec import Segment, encode
from .fields import (
    ORDERS,
    RULES,
    CheckField,
    ProfileError,
    TemperatureField,
    number,
    read_bits,
    segment_as_dict,
    segment_from_dict,
    whole,
    write_bits,
)

# What a remote may be able to set. The keys are saved, so they never change.
MODES = ("auto", "cool", "dry", "fan", "heat", "off")
FANS = ("auto", "quiet", "low", "medium_low", "medium", "medium_high", "high", "turbo")
# Set temperatures that are offered, when the bits have room for more.
MIN_SET = 16
MAX_SET = 32
MAX_ROOM = 50
_MAX_SEGMENTS = 32
_MAX_BITS = 2048


def row_of(segments: Iterable[Segment]) -> str:
    """Return the bits of the segments as one row of whole bytes."""
    return "".join(s.bits + "0" * (-len(s.bits) % 8) for s in segments)


@dataclass(frozen=True, slots=True)
class State:
    """What the remote's screen shows."""

    set: float | None
    ifeel: bool
    mode: str
    fan: str
    room: float | None = None

    def label(self, setting: str) -> str:
        """Return the value of a setting as text. Also of a few together: "mode+fan"."""
        return "+".join(_label(getattr(self, name)) for name in setting.split("+"))


@dataclass(frozen=True, slots=True)
class Choice:
    """Bits that were seen to follow one setting, or a few together."""

    positions: tuple[int, ...]
    by: tuple[str, ...]
    values: dict[tuple[str, ...], str]


@dataclass(frozen=True, slots=True)
class Checksum:
    """A field that follows from the set temperature's bits, and shifts with the other settings.

    The shifts are by setting, or by a few together ("mode+fan"), and then by their values.
    """

    field: CheckField
    shifts: dict[str, dict[str, int]]

    def value(self, set_value: int, state: State) -> int:
        """Return the field's value."""
        constant = self.field.constant
        for setting, shifts in self.shifts.items():
            constant = combine(self.field.rule, constant, shifts.get(state.label(setting), 0), self.field.length)
        return replace(self.field, constant=constant).value(set_value)


@dataclass(frozen=True, slots=True)
class Total:
    """A byte that is the sum of all bytes before it in its part, whatever those say."""

    start: int
    at: int
    order: str
    constant: int = 0

    def value(self, row: str) -> int:
        """Return the sum."""
        return (sum(read_bits(row, i, 8, self.order) for i in range(self.start, self.at, 8)) + self.constant) % 256


@dataclass(frozen=True, slots=True)
class RoomField:
    """The byte with the room temperature in whole °C, which is only filled in while iFeel is on."""

    start: int
    order: str
    off: str  # its bits while iFeel is off


def combine(rule: str, a: int, b: int, length: int) -> int:
    """Put two constants of a rule together."""
    return a ^ b if rule.endswith("xor") else (a + b) % (1 << length)


def difference(rule: str, a: int, b: int, length: int) -> int:
    """Return what to combine with b to get a."""
    return a ^ b if rule.endswith("xor") else (a - b) % (1 << length)


@dataclass(frozen=True, slots=True)
class Command:
    """The command, as it was captured first, and which bits follow which setting."""

    segments: tuple[Segment, ...]
    modes: tuple[str, ...]
    fans: tuple[str, ...]
    temperatures: tuple[float, ...]
    place: TemperatureField | None = None  # none: the temperature is in the choices
    checks: tuple[Checksum, ...] = ()
    choices: tuple[Choice, ...] = ()
    totals: tuple[Total, ...] = ()
    # The modes and fan speeds that were captured together. None in commands of an earlier version.
    heard: tuple[tuple[str, str], ...] | None = None
    # The room temperature, when it is a part of the command.
    room: RoomField | None = None

    def row(self, state: State, set_value: int | None = None) -> str | None:
        """Return the bits for a state, or None when it wasn't learned."""
        if state.mode not in self.modes or state.fan not in self.fans or not self._linked(state.mode, state.fan):
            return None
        row = row_of(self.segments)
        if self.place is not None:
            if set_value is None:
                set_value = None if state.set is None else self.place.value(state.set)
            if set_value is None:
                return None
            row = write_bits(row, self.place.start, self.place.length, self.place.order, set_value)
        bits = list(row)
        for choice in self.choices:
            values = choice.values.get(tuple(state.label(setting) for setting in choice.by))
            if values is None:
                return None
            for position, bit in zip(choice.positions, values):
                bits[position] = bit
        row = "".join(bits)
        if (room := self.room) is not None:
            if not state.ifeel:
                row = row[: room.start] + room.off + row[room.start + 8 :]
            elif state.room is None or not 0 <= round(state.room) <= MAX_ROOM:
                return None
            else:
                row = write_bits(row, room.start, 8, room.order, round(state.room))
        for check in self.checks:
            assert set_value is not None
            f = check.field
            row = write_bits(row, f.start, f.length, f.order, check.value(set_value, state))
        for total in self.totals:
            row = write_bits(row, total.at, 8, total.order, total.value(row))
        return row

    def _linked(self, mode: str, fan: str) -> bool:
        """Whether the presses tell which bits are the mode's and which the fan speed's.

        Heat with a high fan and cool with a low one don't: both change at once. It takes
        presses that lead from this mode to this fan speed, changing one at a time.
        """
        if self.heard is None or (mode, fan) in self.heard:
            return True
        modes, fans = {mode}, set[str]()
        while True:
            more_fans = {f for m, f in self.heard if m in modes}
            more_modes = modes | {m for m, f in self.heard if f in more_fans}
            if (more_modes, more_fans) == (modes, fans):
                return fan in fans
            modes, fans = more_modes, more_fans

    def check_positions(self) -> set[int]:
        """Return the bits of all checksums."""
        fields = [(c.field.start, c.field.length) for c in self.checks] + [(t.at, 8) for t in self.totals]
        return {i for start, length in fields for i in range(start, start + length)}

    def fans_in(self, mode: str) -> tuple[str, ...]:
        """Return the fan speeds that are known in this mode."""
        states = {fan: [State(self.temperatures[0], on, mode, fan) for on in (False, True)] for fan in self.fans}
        return tuple(fan for fan, tries in states.items() if any(self.row(s) is not None for s in tries))

    def tells_modes_apart(self) -> bool:
        """Whether some bits follow the mode alone, and differ for each mode."""
        codes = [c.values for c in self.choices if c.by == ("mode",)]
        seen = {tuple(values.get((mode,)) for values in codes) for mode in self.modes}
        return len(seen) == len(self.modes)

    def message(self, state: State) -> list[Segment]:
        """Return the segments that send a state. Raise ProfileError when it wasn't learned."""
        if self.room is not None and state.ifeel and state.room is None:
            raise ProfileError("with iFeel on it needs the room temperature")
        row = self.row(state) if state.set in self.temperatures else None
        if row is None:
            raise ProfileError("this combination was not learned")
        message, at = [], 0
        for segment in self.segments:
            size = len(segment.bits)
            message.append(replace(segment, bits=row[at : at + size]))
            at += size + -size % 8
        return message

    def timings(self, state: State) -> list[int]:
        """Return the raw timings that send a state."""
        return encode(self.message(state))

    def windows(self, signal: Sequence[Segment]) -> list[int]:
        """Return where in a signal segments of this command's shape start."""
        size = len(self.segments)
        return [
            i
            for i in range(len(signal) - size + 1)
            if all(a.same_shape(b) for a, b in zip(signal[i : i + size], self.segments))
        ]

    def set_value(self, row: str) -> int | None:
        """Return the number in the temperature's field."""
        place = self.place
        return None if place is None else read_bits(row, place.start, place.length, place.order)

    def read(self, row: str) -> State | None:
        """Return the state that has these bits, or None when something in it wasn't learned."""
        raw = self.set_value(row)
        if raw is not None:
            assert self.place is not None
            sets: list[float | None] = [t for t in self.temperatures if self.place.value(t) == raw][:1] or [None]
        else:
            sets = list(self.temperatures)
        options: dict[str, list[Any]] = {
            "set": sets, "ifeel": [False, True], "mode": list(self.modes), "fan": list(self.fans),
        }  # fmt: skip
        # First by the bits that follow one setting only: that leaves few to try.
        for choice in self.choices:
            if len(choice.by) == 1 and (setting := choice.by[0]) in options:
                seen = "".join(row[p] for p in choice.positions)
                options[setting] = [
                    v
                    for v in options[setting]
                    if choice.values.get((_label(v),)) == seen
                ]
        room = None if self.room is None else float(read_bits(row, self.room.start, 8, self.room.order))
        for values in product(*options.values()):
            state = State(**dict(zip(options, values)))
            if state.ifeel:
                state = replace(state, room=room)
            if self.row(state, raw) == row:
                return state
        return None

    def reads_ifeel(self, segments: Sequence[Segment]) -> bool | None:
        """Return whether iFeel is on, also for a mode or fan speed that isn't known yet."""
        row = row_of(segments)
        for choice in self.choices:
            if choice.by == ("ifeel",):
                seen = "".join(row[p] for p in choice.positions)
                if seen in choice.values.values():
                    return seen == choice.values.get(("on",))
        return None

    # ------------------------------------------------------- for people

    def describe(self) -> dict[str, Any]:
        """Return what is known of the command, in plain values."""
        fields: list[dict[str, str]] = []
        known: set[int] = set()

        def add(what: str, positions: Iterable[int]) -> None:
            spots = sorted(positions)
            known.update(spots)
            fields.append({"what": what, "where": self._where(spots)})

        if self.place is not None:
            add("set", range(self.place.start, self.place.start + self.place.length))
        if self.room is not None:
            add("room", range(self.room.start, self.room.start + 8))
        for choice in self.choices:
            add("+".join(choice.by), choice.positions)
        for check in self.checks:
            f = check.field
            copy = f.rule == "add" and not f.constant and not any(any(s.values()) for s in check.shifts.values())
            add("copy" if copy else "checksum", range(f.start, f.start + f.length))
        for total in self.totals:
            add("checksum", range(total.at, total.at + 8))
        bits = sum(len(s.bits) for s in self.segments)
        some = {mode: list(fans) for mode in self.modes if (fans := self.fans_in(mode)) != self.fans}
        return {
            "temperatures": list(self.temperatures),
            "modes": list(self.modes),
            "fans": list(self.fans),
            "ifeel": any("ifeel" in f["what"].split("+") for f in fields),
            "room": self.room is not None,
            "fields": fields,
            # Until some fan speeds are captured in another mode too, they can't be told from the mode.
            "linked": all(self._linked(mode, fan) for mode in self.modes for fan in self.fans),
            "some_fans": some,  # modes in which not all fan speeds are known, with those that are
            "parts": len(self.segments),
            "bits": bits,
            "unknown": max(0, bits - len(known)),
        }

    def _where(self, positions: list[int]) -> str:
        """Say where bits are: part by part, counted from 1."""
        spots: list[str] = []
        at = 0
        for number_, segment in enumerate(self.segments, 1):
            own = [p - at + 1 for p in positions if at <= p < at + len(segment.bits)]
            at += len(segment.bits) + -len(segment.bits) % 8
            runs: list[list[int]] = []
            for p in own:
                if runs and runs[-1][1] == p - 1:
                    runs[-1][1] = p
                else:
                    runs.append([p, p])
            if runs:
                text = ", ".join(f"{a}" if a == b else f"{a}–{b}" for a, b in runs)
                spots.append(f"part {number_}, bit{'s' if len(own) > 1 else ''} {text}")
        return "; ".join(spots)

    # ------------------------------------------------------------- as data

    def as_dict(self) -> dict[str, Any]:
        """Return the command as JSON data."""
        place = self.place
        return {
            "segments": [segment_as_dict(s) for s in self.segments],
            "modes": list(self.modes),
            "fans": list(self.fans),
            "temperatures": list(self.temperatures),
            "set": None
            if place is None
            else {
                "start": place.start, "length": place.length, "order": place.order,
                "scale": place.scale, "offset": place.offset,
            },
            "checks": [
                {
                    "start": c.field.start, "length": c.field.length, "order": c.field.order,
                    "rule": c.field.rule, "constant": c.field.constant, "shifts": c.shifts,
                }
                for c in self.checks
            ],
            "choices": [
                {
                    "positions": list(c.positions),
                    "by": list(c.by),
                    "values": [{"when": list(key), "bits": bits} for key, bits in c.values.items()],
                }
                for c in self.choices
            ],
            "totals": [{"start": t.start, "at": t.at, "order": t.order, "constant": t.constant} for t in self.totals],
            "room": None
            if self.room is None
            else {"start": self.room.start, "order": self.room.order, "off": self.room.off},
            "heard": None if self.heard is None else [list(pair) for pair in self.heard],
        }  # fmt: skip

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Command:
        """Read a saved command. Raises ValueError, KeyError or TypeError when it isn't valid."""
        segments = tuple(segment_from_dict(s) for s in data["segments"])
        size = len(row_of(segments))
        if not 0 < len(segments) <= _MAX_SEGMENTS or size > _MAX_BITS:
            raise ProfileError("the command has a wrong size")

        def place(item: dict[str, Any]) -> tuple[int, int, str]:
            start, length = whole(item["start"], 0, size - 1), whole(item["length"], 1, 12)
            if start + length > size or item["order"] not in ORDERS:
                raise ProfileError("a field is outside the command")
            return start, length, item["order"]

        def names(key: str, allowed: tuple[str, ...]) -> tuple[str, ...]:
            found = tuple(data[key])
            if not found or len(set(found)) != len(found) or not set(found) <= set(allowed):
                raise ProfileError(f"not valid {key}")
            return found

        temperatures = tuple(sorted({number(t) for t in data["temperatures"]}))
        if not temperatures or len(temperatures) > 100:
            raise ProfileError("the command has no temperatures")
        field = None
        if (t := data["set"]) is not None:
            field = TemperatureField(*place(t), scale=number(t["scale"]), offset=whole(t["offset"], -4096, 4096))
        checks = []
        for c in data["checks"]:
            if c["rule"] not in RULES or field is None:
                raise ProfileError("unknown rule")
            check = CheckField(*place(c), rule=c["rule"], constant=whole(c["constant"], 0, 4095))
            shifts = {
                _setting(setting): {str(k): whole(v, 0, 4095) for k, v in values.items()}
                for setting, values in c["shifts"].items()
            }
            checks.append(Checksum(check, shifts))
        choices = []
        for c in data["choices"]:
            positions = tuple(whole(p, 0, size - 1) for p in c["positions"])
            by = tuple(_setting(setting) for setting in c["by"])
            values = {tuple(str(k) for k in v["when"]): str(v["bits"]) for v in c["values"]}
            if (
                not positions
                or not by
                or any(len(k) != len(by) or len(v) != len(positions) or set(v) - {"0", "1"} for k, v in values.items())
            ):
                raise ProfileError("not a valid choice of bits")
            choices.append(Choice(positions, by, values))
        totals = []
        for t in data.get("totals", ()):  # not in commands that were saved by an earlier version
            total = Total(whole(t["start"], 0, size - 16), whole(t["at"], 8, size - 8), t["order"], whole(t["constant"], 0, 255))
            if total.start >= total.at or total.start % 8 or total.at % 8 or total.order not in ORDERS:
                raise ProfileError("a checksum is outside the command")
            totals.append(total)
        room = None
        if (r := data.get("room")) is not None:
            room = RoomField(whole(r["start"], 0, size - 8), r["order"], str(r["off"]))
            if room.order not in ORDERS or len(room.off) != 8 or set(room.off) - {"0", "1"}:
                raise ProfileError("the room temperature's byte is not valid")
        heard = None
        if (pairs := data.get("heard")) is not None:
            heard = tuple((str(mode), str(fan)) for mode, fan in pairs)
        return cls(
            segments, names("modes", MODES), names("fans", FANS), temperatures, field,
            tuple(checks), tuple(choices), tuple(totals), heard, room,
        )  # fmt: skip


def _label(value: Any) -> str:
    """Return the value of a setting as text."""
    if isinstance(value, bool):
        return "on" if value else "off"
    return "" if value is None else value if isinstance(value, str) else f"{value:g}"


def _setting(name: Any) -> str:
    if not set(str(name).split("+")) <= {"set", "ifeel", "mode", "fan"}:
        raise ProfileError("unknown setting")
    return name
