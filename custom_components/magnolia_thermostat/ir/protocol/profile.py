"""A profile: how one kind of remote sends its room temperature.

A profile is a short message of one or more segments. Each segment is fixed, has
its temperature in a field of bits, or (when no rule was found) is known only for
the temperatures that were captured. A learned profile also knows the remote's full
command, with its set temperature, mode, fan and iFeel. It may also know only that: it
then has no segments, and can't report a room temperature.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
import math
from typing import Any

from .codec import Segment, encode
from .command import Command
from .fields import (
    ORDERS,
    RULES,
    CheckField,
    ProfileError,
    TemperatureField,
    bit_string,
    number,
    round_half_up,
    segment_as_dict,
    segment_from_dict,
    whole,
    write_bits,
)

FORMAT = 1
CARRIER_HZ = 38000
MIN_TEMP = 1
MAX_TEMP = 50
# The most timings a Shelly sends in one go.
MAX_TIMINGS = 1024


@dataclass(frozen=True, slots=True)
class SegmentSpec:
    """One segment of the message."""

    base: Segment
    temperature: TemperatureField | None = None
    checks: tuple[CheckField, ...] = ()
    table: dict[float, str] | None = None

    def bits(self, temperature: float) -> str | None:
        """Return the segment's bits for a temperature, or None when it can't be sent."""
        if self.table is not None:
            return self.table.get(temperature)
        if self.temperature is None:
            return self.base.bits
        field_ = self.temperature
        value = field_.value(temperature)
        if value is None:
            return None
        bits = write_bits(self.base.bits, field_.start, field_.length, field_.order, value)
        for check in self.checks:
            bits = write_bits(bits, check.start, check.length, check.order, check.value(value))
        return bits


@dataclass(frozen=True, slots=True)
class Profile:
    """A named message that carries a temperature."""

    name: str
    segments: tuple[SegmentSpec, ...]
    minimum: float = MIN_TEMP
    maximum: float = MAX_TEMP
    step: float = 1
    carrier: int = CARRIER_HZ
    command: Command | None = None
    notes: str = field(default="", compare=False)

    @property
    def reports(self) -> bool:
        """It can tell an A/C the room temperature."""
        return bool(self.segments)

    @property
    def needs_settings(self) -> bool:
        """It sends the room temperature only together with all the A/C's settings."""
        return not self.reports and self.command is not None and self.command.room is not None

    @property
    def usable(self) -> bool:
        """It can tell an A/C the room temperature, on its own or with the settings."""
        return self.reports or self.needs_settings

    @property
    def temperatures(self) -> list[float] | None:
        """The only temperatures this profile can send, or None when it has a rule."""
        tables = [set(s.table) for s in self.segments if s.table is not None]
        return sorted(set.intersection(*tables)) if tables else None

    def normalize(self, temperature: float) -> float:
        """Return the temperature that is really sent. Raise ProfileError when it can't be."""
        if not math.isfinite(temperature):
            raise ProfileError("not a temperature")
        if not self.minimum <= temperature <= self.maximum:
            raise ProfileError(f"{temperature:g} °C is outside {self.minimum:g} to {self.maximum:g} °C")
        value = round_half_up(temperature / self.step) * self.step
        if (known := self.temperatures) is not None and value not in known:
            raise ProfileError(f"{value:g} °C was not learned")
        return value

    def message(self, temperature: float) -> list[Segment]:
        """Return the segments that report a temperature."""
        if not self.reports:
            raise ProfileError("this remote was learned without the room temperature")
        value = self.normalize(temperature)
        message = []
        for spec in self.segments:
            if (bits := spec.bits(value)) is None:
                raise ProfileError(f"{value:g} °C can't be sent")
            message.append(replace(spec.base, bits=bits))
        return message

    def timings(self, temperature: float) -> list[int]:
        """Return the raw timings that report a temperature."""
        return encode(self.message(temperature))

    # ------------------------------------------------------------- as data

    def as_dict(self) -> dict[str, Any]:
        """Return the profile as JSON data, to save or share it."""
        data = {
            "format": FORMAT,
            "name": self.name,
            "carrier": self.carrier,
            "minimum": self.minimum,
            "maximum": self.maximum,
            "step": self.step,
            "segments": [_spec_as_dict(spec) for spec in self.segments],
        }
        if self.command is not None:
            data["command"] = self.command.as_dict()
        return data

    @classmethod
    def from_dict(cls, data: Any) -> Profile:
        """Read a saved or shared profile. Raise ProfileError when it isn't valid."""
        try:
            if data["format"] != FORMAT:
                raise ProfileError("unknown format")
            profile = cls(
                name=str(data["name"]).strip()[:100],
                carrier=whole(data["carrier"], 20000, 60000),
                minimum=number(data["minimum"]),
                maximum=number(data["maximum"]),
                step=number(data["step"]),
                segments=tuple(_spec_from_dict(spec) for spec in data["segments"]),
                command=None if data.get("command") is None else Command.from_dict(data["command"]),
            )
        except (KeyError, TypeError, ValueError, IndexError, AttributeError, OverflowError) as err:
            raise ProfileError(f"not a valid profile: {err}") from err
        if not profile.name:
            raise ProfileError("the profile has no name")
        if not MIN_TEMP <= profile.minimum < profile.maximum <= MAX_TEMP or profile.step not in (0.5, 1):
            raise ProfileError("not a valid temperature range")
        if (profile.segments or profile.command is None) and all(
            s.temperature is None and s.table is None for s in profile.segments
        ):
            raise ProfileError("the profile has no temperature")
        # Every temperature it offers must really be sendable.
        for temperature in profile.sendable():
            if len(profile.timings(temperature)) > MAX_TIMINGS:
                raise ProfileError("the message is too long")
        return profile

    def sendable(self) -> list[float]:
        """Return every temperature this profile can send."""
        return (self.temperatures or self._steps()) if self.reports else []

    def _steps(self) -> list[float]:
        first, last = round(self.minimum / self.step), round(self.maximum / self.step)
        return [i * self.step for i in range(first, last + 1)]


def _spec_as_dict(spec: SegmentSpec) -> dict[str, Any]:
    data = segment_as_dict(spec.base)
    if spec.temperature is not None:
        t = spec.temperature
        data["temperature"] = {
            "start": t.start, "length": t.length, "order": t.order, "scale": t.scale, "offset": t.offset,
        }
        data["checks"] = [
            {"start": c.start, "length": c.length, "order": c.order, "rule": c.rule, "constant": c.constant}
            for c in spec.checks
        ]
    if spec.table is not None:
        data["table"] = {f"{temperature:g}": bits for temperature, bits in spec.table.items()}
    return data


def _spec_from_dict(data: dict[str, Any]) -> SegmentSpec:
    base = segment_from_dict(data)
    bits = base.bits

    def place(item: dict[str, Any]) -> tuple[int, int, str]:
        start, length = whole(item["start"], 0, len(bits) - 1), whole(item["length"], 1, 12)
        if start + length > len(bits) or item["order"] not in ORDERS:
            raise ProfileError("a field is outside the segment")
        return start, length, item["order"]

    temperature = None
    checks: tuple[CheckField, ...] = ()
    if (t := data.get("temperature")) is not None:
        temperature = TemperatureField(*place(t), scale=number(t["scale"]), offset=whole(t["offset"], -4096, 4096))
        checks = tuple(
            CheckField(*place(c), rule=c["rule"], constant=whole(c["constant"], 0, 4095))
            for c in data.get("checks", [])
        )
        if any(c.rule not in RULES for c in checks):
            raise ProfileError("unknown rule")
    table = None
    if data.get("table") is not None:
        table = {number(float(k)): bit_string(v, len(bits)) for k, v in data["table"].items()}
        if not table:
            raise ProfileError("empty table")
    return SegmentSpec(base, temperature, checks, table)


# Gree remotes of the YAA1FB8 kind: the whole degree, then 0xA5 as a marker, both
# least significant bit first. Checked on a Gree Fairy on 2026-12-18.
GREE = Profile(
    name="Gree",
    segments=(
        SegmentSpec(
            base=Segment(bits="0" * 8 + "10100101", header=(6050, 2930), mark=670, zero=520, one=1620),
            temperature=TemperatureField(start=0, length=8, order="lsb", scale=1, offset=0),
        ),
    ),
)
BUILT_IN: dict[str, Profile] = {"gree": GREE}
