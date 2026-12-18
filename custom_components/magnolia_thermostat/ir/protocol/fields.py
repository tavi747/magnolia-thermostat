"""The building blocks of a message: fields of bits, and checksums that follow them."""

from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Any

from .codec import GAP_US, MIN_BITS, Segment

ORDERS = ("lsb", "msb")


class ProfileError(ValueError):
    """A profile is not valid, or can't send a temperature."""


def round_half_up(value: float) -> int:
    """Round like a remote does: 24.5 becomes 25."""
    return math.floor(value + 0.5)


def read_bits(bits: str, start: int, length: int, order: str) -> int:
    """Return the number in a field of bits."""
    part = bits[start : start + length]
    return int(part[::-1] if order == "lsb" else part, 2)


def write_bits(bits: str, start: int, length: int, order: str, value: int) -> str:
    """Return the bits with a number written in a field."""
    part = format(value, f"0{length}b")
    return bits[:start] + (part[::-1] if order == "lsb" else part) + bits[start + length :]


@dataclass(frozen=True, slots=True)
class TemperatureField:
    """Where the temperature is: value = round(temperature * scale) + offset."""

    start: int
    length: int
    order: str
    scale: float
    offset: int

    def value(self, temperature: float) -> int | None:
        """Return the field's value, or None when the temperature doesn't fit."""
        value = round_half_up(temperature * self.scale) + self.offset
        return value if 0 <= value < 1 << self.length else None


@dataclass(frozen=True, slots=True)
class CheckField:
    """A field that follows from the temperature field: a checksum or a copy."""

    start: int
    length: int
    order: str
    rule: str
    constant: int

    def value(self, temperature_value: int) -> int:
        """Return the field's value for a value of the temperature field."""
        return apply_rule(self.rule, temperature_value, self.constant, self.length)


# All other bits are fixed, so any sum or XOR checksum comes down to one of these.
_FACTORS = {"add": 1, "subtract": -1, "add2": 2, "subtract2": -2, "add16": 16, "subtract16": -16}
RULES = (*_FACTORS, "xor", "nibble_add", "nibble_subtract", "nibble_xor")


def apply_rule(rule: str, value: int, constant: int, length: int) -> int:
    """Return rule(value) combined with the constant, in a field of this length."""
    size = 1 << length
    nibbles = [(value >> shift) & 0xF for shift in (0, 4, 8)]
    if rule in _FACTORS:
        return (_FACTORS[rule] * value + constant) % size
    if rule == "xor":
        return (value ^ constant) % size
    if rule == "nibble_add":
        return (sum(nibbles) + constant) % size
    if rule == "nibble_subtract":
        return (constant - sum(nibbles)) % size
    if rule == "nibble_xor":
        return (nibbles[0] ^ nibbles[1] ^ nibbles[2] ^ constant) % size
    raise ProfileError(f"unknown rule {rule}")


# ------------------------------------------------- reading saved data


def whole(value: Any, low: int, high: int) -> int:
    if isinstance(value, bool) or int(value) != value or not low <= value <= high:
        raise ProfileError(f"{value!r} is not between {low} and {high}")
    return int(value)


def number(value: Any) -> float:
    if isinstance(value, bool) or not math.isfinite(value):
        raise ProfileError(f"{value!r} is not a number")
    return value


def bit_string(value: Any, length: int | None = None) -> str:
    if not isinstance(value, str) or not MIN_BITS <= len(value) <= 512 or set(value) - {"0", "1"}:
        raise ProfileError("not valid bits")
    if length is not None and len(value) != length:
        raise ProfileError("bits of different lengths")
    return value


def segment_as_dict(segment: Segment) -> dict[str, Any]:
    """Return a segment as JSON data."""
    return {
        "bits": segment.bits,
        "header": list(segment.header) if segment.header else None,
        "mark": segment.mark,
        "zero": segment.zero,
        "one": segment.one,
        "gap": segment.gap,
    }


def segment_from_dict(data: dict[str, Any]) -> Segment:
    """Read a saved segment."""
    header = data["header"]
    return Segment(
        bits=bit_string(data["bits"]),
        header=None if header is None else (whole(header[0], 1, 30000), whole(header[1], 1, 30000)),
        mark=whole(data["mark"], 50, 5000),
        zero=whole(data["zero"], 50, 5000),
        one=whole(data["one"], 50, 5000),
        gap=None if data.get("gap") is None else whole(data["gap"], GAP_US, 500000),
    )
